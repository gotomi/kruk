// public and internal types shared across the library

export type FormFactor = "ALL_FORM_FACTORS" | "DESKTOP" | "TABLET" | "PHONE";

export type OutputFormat = "distribution" | "json" | "csv" | "table";

// raw CLI arguments as handed over by commander; values that look numeric
// still arrive as strings, hence `periods: string | number`
export type CliArgs = {
  urls?: string[];
  key?: string;
  formFactor?: FormFactor;
  checkOrigin?: boolean;
  history?: boolean;
  experimental?: boolean;
  metrics?: string[];
  periods?: string | number;
  output?: OutputFormat;
};

// options accepted by getReports (see README "Programmatic Usage")
export interface ReportParams {
  formFactor?: FormFactor;
  origin?: boolean;
  history?: boolean;
  experimental?: boolean;
  metrics?: string[];
  periods?: number;
}

// body sent to the CrUX API
export interface QueryParams {
  formFactor?: string;
  url?: string;
  origin?: string;
  metrics?: string[];
  collectionPeriodCount?: number;
}

// CrUX API response shapes
export interface CruxDate {
  year: number;
  month: number;
  day: number;
}

export interface CollectionPeriod {
  firstDate: CruxDate;
  lastDate: CruxDate;
}

export interface CruxKey {
  url?: string;
  origin?: string;
  formFactor?: string;
}

export interface HistogramBin {
  start: string | number;
  end?: string | number;
  density: number;
}

export interface HistogramMetric {
  histogram?: HistogramBin[];
  percentiles: { p75: string | number };
}

export interface FractionMetric {
  fractions: Record<string, number>;
}

export type CruxMetric = HistogramMetric | FractionMetric;

export interface UrlNormalizationDetails {
  originalUrl: string;
  normalizedUrl: string;
}

export interface ApiErrorDetail {
  message: string;
  errors?: unknown;
}

export interface CruxRecord {
  key: CruxKey;
  collectionPeriod: CollectionPeriod;
  metrics: Record<string, CruxMetric>;
}

export interface QueryResponse {
  record?: CruxRecord;
  urlNormalizationDetails?: UrlNormalizationDetails;
  error?: ApiErrorDetail;
}

// converted shapes printed by the CLI / consumed by library users
export type Rank = "good" | "average" | "poor";

export interface MetricMeta {
  /** good/average/poor thresholds; absent for fractions-only metrics */
  range?: [number, number];
  abbr: string;
  type?: "fractions";
  /** false → the metric has no published thresholds, rank renders as "-" */
  rank?: false;
}

export interface MetricValue {
  fractions?: Record<string, number>;
  histogram?: number[];
  p75: string | number | null;
  rank: Rank | "-";
}

export type MetricFieldValue = string | number | MetricValue;

// flat row: dynamic keys are metric abbreviations (CLS, FCP-SN, NAV_TYPES…);
// minimalGood is appended after the metric loop
export interface MetricRow {
  url: string;
  minimalGood?: number;
  [metric: string]: MetricFieldValue | undefined;
}

export interface GroupedRow extends MetricValue {
  url: string;
}

export type GroupedMetrics = Record<string, GroupedRow[]>;

// params echoed back to the CLI heading after the JSON round-trip
export interface ConvertParams {
  url?: boolean;
  origin?: boolean;
  formFactor?: string;
  collectionPeriod?: CollectionPeriod;
  date: string;
}

export type ConvertResult =
  | { error: string }
  | {
      params: ConvertParams;
      metrics: MetricRow[] | GroupedMetrics;
    };
