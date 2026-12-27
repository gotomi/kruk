import prependHttp from "prepend-http";

import {
  convertData,
  defaultMetrics,
  experimentalMetrics,
} from "./crux-convert.js";
import type {
  ConvertResult,
  CruxRecord,
  QueryParams,
  QueryResponse,
  ReportParams,
} from "./types.js";

const CRUX_API_URL = "https://chromeuxreport.googleapis.com/v1";

export async function runQuery(
  API_KEY: string,
  cruxQueryParams: QueryParams,
  history = false,
): Promise<QueryResponse> {
  const endpoint = history
    ? "records:queryHistoryRecord"
    : "records:queryRecord";
  const url = `${CRUX_API_URL}/${endpoint}?key=${encodeURIComponent(API_KEY)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cruxQueryParams),
  });
  // trust boundary: the CrUX API JSON response
  const data = (await response.json()) as QueryResponse;

  if (!response.ok) {
    throw Object.assign(
      new Error(
        data?.error?.message ?? `CrUX API request failed (${response.status})`,
      ),
      { params: cruxQueryParams, errors: data?.error?.errors },
    );
  }

  return data;
}

export function buildQueryParams(
  params: ReportParams,
  url: string,
): QueryParams {
  const { formFactor, history, origin, metrics, periods, experimental } =
    params;
  const queryParams: QueryParams = {};

  // the API rejects ALL_FORM_FACTORS as a request value, the aggregated
  // record is returned when formFactor is omitted
  if (formFactor && formFactor !== "ALL_FORM_FACTORS") {
    queryParams.formFactor = formFactor;
  }

  if (origin) {
    queryParams.origin = url;
  } else {
    queryParams.url = url;
  }

  const selected = metrics && metrics.length ? metrics : [...defaultMetrics];
  queryParams.metrics = experimental
    ? [...new Set([...selected, ...experimentalMetrics])]
    : selected;

  if (history && periods) {
    queryParams.collectionPeriodCount = periods;
  }

  return queryParams;
}

function handleErrors(error: unknown) {
  // the API key travels in the URL only and never in error.params
  const err = error as Error & { params?: QueryParams; errors?: unknown };
  console.log({ params: err.params, errors: err.errors ?? err.message });
}

export async function getReports(
  urls: string[],
  API_KEY: string,
  params: ReportParams,
  groupByMetric = false,
): Promise<ConvertResult | CruxRecord[]> {
  const { history } = params;
  const tasks = urls
    .map((url) => prependHttp(url))
    .map((url) =>
      runQuery(API_KEY, buildQueryParams(params, url), history).catch(
        handleErrors,
      ),
    );
  const responses = await Promise.all(tasks);

  responses.forEach((response) => {
    const details = response && response.urlNormalizationDetails;

    if (details && details.normalizedUrl !== details.originalUrl) {
      console.warn(
        `URL normalized: ${details.originalUrl} -> ${details.normalizedUrl}`,
      );
    }
  });

  const data = responses
    .filter((response) => !!response)
    .map((response) => response.record as CruxRecord);

  return !history ? convertData(data, groupByMetric) : data;
}

export type {
  CliArgs,
  ConvertResult,
  CruxRecord,
  FormFactor,
  GroupedMetrics,
  MetricRow,
  MetricValue,
  QueryParams,
  ReportParams,
} from "./types.js";
