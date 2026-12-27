import type {
  CruxMetric,
  CruxRecord,
  ConvertParams,
  ConvertResult,
  GroupedMetrics,
  MetricMeta,
  MetricRow,
  MetricValue,
  Rank,
} from "./types.js";

// metrics metadata
const metricsMeta: Record<string, MetricMeta> = {
  cumulative_layout_shift: { range: [0.1, 0.25], abbr: "CLS" },
  first_contentful_paint: { range: [1800, 3000], abbr: "FCP" },
  largest_contentful_paint: { range: [2500, 4000], abbr: "LCP" },
  experimental_time_to_first_byte: { range: [800, 1800], abbr: "TTFB" },
  interaction_to_next_paint: { range: [200, 500], abbr: "INP" },
  round_trip_time: { range: [75, 275], abbr: "RTT" },
  navigation_types: { abbr: "NAV_TYPES", type: "fractions" },
  form_factors: { abbr: "FORM_FACTORS", type: "fractions" },
  largest_contentful_paint_resource_type: {
    abbr: "LCP-RES",
    type: "fractions",
  },
  largest_contentful_paint_image_time_to_first_byte: {
    abbr: "LCP-TTFB",
    rank: false,
  },
  largest_contentful_paint_image_resource_load_delay: {
    abbr: "LCP-LD",
    rank: false,
  },
  largest_contentful_paint_image_resource_load_duration: {
    abbr: "LCP-LDur",
    rank: false,
  },
  largest_contentful_paint_image_element_render_delay: {
    abbr: "LCP-RD",
    rank: false,
  },
  // experimental metric variants that include soft navigations;
  // same thresholds as their stable counterparts
  experimental_cumulative_layout_shift_with_softnavs: {
    range: [0.1, 0.25],
    abbr: "CLS-SN",
  },
  experimental_first_contentful_paint_with_softnavs: {
    range: [1800, 3000],
    abbr: "FCP-SN",
  },
  experimental_largest_contentful_paint_with_softnavs: {
    range: [2500, 4000],
    abbr: "LCP-SN",
  },
  experimental_interaction_to_next_paint_with_softnavs: {
    range: [200, 500],
    abbr: "INP-SN",
  },
  experimental_navigation_types_with_softnavs: {
    abbr: "NAV_TYPES-SN",
    type: "fractions",
  },
  // experimental ad metrics, p75 only, no published thresholds
  experimental_ad_count: { abbr: "AD-COUNT", rank: false },
  experimental_ad_density: { abbr: "AD-DENSITY", rank: false },
  experimental_ad_cpu: { abbr: "AD-CPU", rank: false },
  experimental_ad_kilobytes: { abbr: "AD-KB", rank: false },
};

// metrics requested and shown by default; the rest are opt-in via --metrics
const defaultMetrics = [
  "cumulative_layout_shift",
  "first_contentful_paint",
  "largest_contentful_paint",
  "experimental_time_to_first_byte",
  "interaction_to_next_paint",
  "round_trip_time",
];

const CoreWebVitals = [
  "cumulative_layout_shift",
  "largest_contentful_paint",
  "interaction_to_next_paint",
];

// experimental soft-navigation CWV variants added to the request by
// --experimental / params.experimental; ad metrics stay opt-in via --metrics
const experimentalMetrics = [
  "experimental_cumulative_layout_shift_with_softnavs",
  "experimental_first_contentful_paint_with_softnavs",
  "experimental_largest_contentful_paint_with_softnavs",
  "experimental_interaction_to_next_paint_with_softnavs",
  "experimental_navigation_types_with_softnavs",
];

function abbr(metric: string): string {
  return metricsMeta[metric] ? metricsMeta[metric].abbr : metric;
}

export function resolveMetrics(selection: string[] = []): string[] {
  const byAbbr = Object.fromEntries(
    Object.entries(metricsMeta).map(([name, meta]) => [meta.abbr, name]),
  );

  const resolved = selection.map((metric) => {
    const name = metricsMeta[metric] ? metric : byAbbr[metric];

    if (!name) {
      throw new Error(
        `unknown metric "${metric}", valid metrics: ${Object.values(metricsMeta)
          .map((meta) => meta.abbr)
          .join(", ")}`,
      );
    }

    return name;
  });

  return [...new Set(resolved)];
}

function metricRank(value: string | number, range: [number, number]): Rank {
  const v = Number(value);

  if (v > range[1]) {
    return `poor`;
  } else if (v > range[0]) {
    return "average";
  } else {
    return `good`;
  }
}

function toPercent(value: number): number {
  return Math.round(value * 10000) / 100;
}

function convertMetric(metric: string, record: CruxMetric): MetricValue {
  if ("fractions" in record) {
    return {
      fractions: Object.fromEntries(
        Object.entries(record.fractions).map(([label, fraction]) => [
          label,
          toPercent(fraction),
        ]),
      ),
      p75: null,
      rank: "-",
    };
  }

  const histogram = (record.histogram || []).map((bin) =>
    bin.density ? toPercent(bin.density) : 0,
  );
  const p75value = record.percentiles.p75;
  const meta = metricsMeta[metric];

  return {
    histogram,
    p75: p75value,
    rank:
      meta.rank === false
        ? "-"
        : meta.range
          ? metricRank(p75value, meta.range)
          : "-",
  };
}

function groupByMetricAndSort(
  data: MetricRow[],
  sortBy: string = "histogram",
): GroupedMetrics {
  const keys = new Set<string>(defaultMetrics.map(abbr));
  data.forEach((site) => {
    Object.keys(site).forEach((key) => {
      if (key !== "url" && key !== "minimalGood") keys.add(key);
    });
  });

  const byMetric: GroupedMetrics = {};
  keys.forEach((metric) => {
    byMetric[metric] = [];
  });

  data.forEach((site) => {
    keys.forEach((metric) => {
      byMetric[metric].push({
        url: site.url,
        ...(site[metric] as MetricValue),
      });
    });
  });

  for (const metric in byMetric) {
    byMetric[metric].sort((a, b) => {
      if (!a.histogram || !b.histogram) return 0;

      const aValue =
        sortBy === "histogram"
          ? parseFloat(String(a.histogram[0]))
          : parseFloat(String(a.p75));
      const bValue =
        sortBy === "histogram"
          ? parseFloat(String(b.histogram[0]))
          : parseFloat(String(b.p75));

      return bValue - aValue;
    });
  }

  return byMetric;
}

export function convertData(
  data: CruxRecord[],
  groupByMetric = false,
): ConvertResult {
  if (!data.length)
    return {
      error: "data not found",
    };

  const params = JSON.parse(JSON.stringify(data[0].key)) as ConvertParams;

  params.collectionPeriod = data[0].collectionPeriod;

  Object.keys(params).forEach((item) => {
    if (item === "url" || item === "origin") params[item] = true;
  });

  params.date = new Intl.DateTimeFormat("pl-PL", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).format(new Date());

  const metrics: MetricRow[] = data
    .map((el) => {
      const item: MetricRow = {
        url: (el.key.url || el.key.origin)!
          .replaceAll("https://", "")
          .replaceAll("http://", ""),
      };

      let minimalGood = 100;
      // defaults first, then experimental soft-nav variants, then the rest,
      // so the -SN columns line up next to the stable ones
      const returned = Object.keys(el.metrics).filter(
        (metric) => metric in metricsMeta && !defaultMetrics.includes(metric),
      );
      const metricNames = [
        ...defaultMetrics,
        ...experimentalMetrics.filter((metric) => returned.includes(metric)),
        ...returned.filter((metric) => !experimentalMetrics.includes(metric)),
      ];

      metricNames.forEach((metric) => {
        const m = abbr(metric);

        if (typeof el.metrics[metric] === "undefined") {
          item[m] = {
            histogram: [],
            p75: "-",
            rank: "-",
          };
          return;
        }

        const value = convertMetric(metric, el.metrics[metric]);
        item[m] = value;

        if (
          CoreWebVitals.includes(metric) &&
          value.histogram &&
          value.histogram.length
        ) {
          minimalGood = Math.min(minimalGood, value.histogram[0]);
        }
      });
      item.minimalGood = minimalGood;

      return item;
    })
    .sort(function compareByMinimal(a, b) {
      const y = Number(a.minimalGood);
      const x = Number(b.minimalGood);

      if (y > x) return -1;

      if (x < y) return 1;

      return 0;
    });

  return {
    params,
    metrics: groupByMetric ? groupByMetricAndSort(metrics) : metrics,
  };
}

export { metricsMeta, defaultMetrics, experimentalMetrics };
