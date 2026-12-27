import { resolveMetrics } from "./crux-convert.js";
import type { CliArgs, ReportParams } from "./types.js";

export function prepareParams(argv: CliArgs): ReportParams {
  const params: ReportParams = {
    formFactor: argv.formFactor,
    origin: argv.checkOrigin || false,
    history: argv.history || false,
    experimental: argv.experimental || false,
  };

  if (argv.metrics) {
    params.metrics = resolveMetrics(argv.metrics);
  }

  if (argv.periods) {
    const periods = Number(argv.periods);

    if (!Number.isInteger(periods) || periods < 1 || periods > 40) {
      throw new Error("--periods must be an integer between 1 and 40");
    }

    params.periods = periods;
  }

  return params;
}
