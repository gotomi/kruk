import { expect, describe, test, vi } from "vitest";

import { defaultMetrics, experimentalMetrics } from "../src/crux-convert.js";
import { getReports, buildQueryParams, runQuery } from "../src/crux.js";

describe("crux module structure", () => {
  test("getReports function exists", () => {
    expect(typeof getReports).toBe("function");
  });
});

describe("buildQueryParams", () => {
  test("builds a default record query", () => {
    const params = buildQueryParams(
      { formFactor: "PHONE", origin: false, history: false },
      "https://example.com",
    );

    expect(params).toEqual({
      formFactor: "PHONE",
      url: "https://example.com",
      metrics: defaultMetrics,
    });
  });

  test("omits formFactor for ALL_FORM_FACTORS", () => {
    const params = buildQueryParams(
      { formFactor: "ALL_FORM_FACTORS", origin: false, history: false },
      "https://example.com",
    );

    expect(params).not.toHaveProperty("formFactor");
  });

  test("uses origin instead of url for origin queries", () => {
    const params = buildQueryParams(
      { formFactor: "PHONE", origin: true, history: false },
      "https://example.com",
    );

    expect(params.origin).toBe("https://example.com");
    expect(params).not.toHaveProperty("url");
  });

  test("passes selected metrics through", () => {
    const params = buildQueryParams(
      {
        formFactor: "PHONE",
        origin: false,
        history: false,
        metrics: ["cumulative_layout_shift", "navigation_types"],
      },
      "https://example.com",
    );

    expect(params.metrics).toEqual([
      "cumulative_layout_shift",
      "navigation_types",
    ]);
  });

  test("falls back to default metrics for empty selection", () => {
    const params = buildQueryParams(
      { formFactor: "PHONE", origin: false, history: false, metrics: [] },
      "https://example.com",
    );

    expect(params.metrics).toEqual(defaultMetrics);
  });

  test("appends experimental metrics on top of defaults", () => {
    const params = buildQueryParams(
      {
        formFactor: "PHONE",
        origin: false,
        history: false,
        experimental: true,
      },
      "https://example.com",
    );

    expect(params.metrics).toEqual([...defaultMetrics, ...experimentalMetrics]);
  });

  test("appends experimental metrics on top of an explicit selection", () => {
    const params = buildQueryParams(
      {
        formFactor: "PHONE",
        origin: false,
        history: false,
        experimental: true,
        metrics: ["largest_contentful_paint"],
      },
      "https://example.com",
    );

    expect(params.metrics).toEqual([
      "largest_contentful_paint",
      ...experimentalMetrics,
    ]);
  });

  test("deduplicates experimental metrics already selected", () => {
    const params = buildQueryParams(
      {
        formFactor: "PHONE",
        origin: false,
        history: false,
        experimental: true,
        metrics: ["experimental_largest_contentful_paint_with_softnavs"],
      },
      "https://example.com",
    );

    // the explicit selection keeps its position, the rest of the set follows
    expect(params.metrics).toEqual([
      "experimental_largest_contentful_paint_with_softnavs",
      "experimental_cumulative_layout_shift_with_softnavs",
      "experimental_first_contentful_paint_with_softnavs",
      "experimental_interaction_to_next_paint_with_softnavs",
      "experimental_navigation_types_with_softnavs",
    ]);
  });

  test("adds collectionPeriodCount only for history queries", () => {
    const base = {
      formFactor: "PHONE" as const,
      origin: false,
      metrics: [],
      periods: 12,
    };

    expect(
      buildQueryParams({ ...base, history: true }, "https://example.com")
        .collectionPeriodCount,
    ).toBe(12);
    expect(
      buildQueryParams({ ...base, history: false }, "https://example.com"),
    ).not.toHaveProperty("collectionPeriodCount");
  });
});

describe("runQuery", () => {
  test("posts the query to the record endpoint and returns the body", async () => {
    const body = { record: { key: { url: "https://example.com" } } };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const queryParams = {
      formFactor: "PHONE",
      url: "https://example.com",
      metrics: ["cumulative_layout_shift"],
    };
    const result = await runQuery("KEY", queryParams);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=KEY",
    );
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify(queryParams));
    expect(result).toEqual(body);

    vi.unstubAllGlobals();
  });

  test("throws an Error carrying API message, params and errors on failure", async () => {
    const apiError = {
      error: {
        message: "API key not valid",
        errors: [{ reason: "keyInvalid" }],
      },
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify(apiError), { status: 400 }),
        ),
    );

    const queryParams = { url: "https://example.com", metrics: ["cls"] };
    const error = await runQuery("BAD KEY/;", queryParams).catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("API key not valid");
    expect(error.params).toEqual(queryParams);
    expect(error.errors).toEqual([{ reason: "keyInvalid" }]);

    vi.unstubAllGlobals();
  });

  test("url-encodes the API key in the request URL", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ record: {} }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await runQuery("SECRET&KEY=1", {});

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain("key=SECRET%26KEY%3D1");
    expect(url).not.toContain("SECRET&KEY=1");

    vi.unstubAllGlobals();
  });
});
