#!/usr/bin/env node
import { readFile } from "fs/promises";

import { Command, Option } from "commander";

import {
  printTable,
  printDistribution,
  printCSV,
  printHeading,
} from "./crux-output.js";
import { getReports } from "./crux.js";
import { prepareParams } from "./prepareParams.js";
import type { CliArgs, MetricRow } from "./types.js";

const info = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };
const program = new Command();

function commaSeparatedList(value: string): string[] {
  return value.split(",");
}

program
  .name("kruk")
  .version(info.version)
  .requiredOption(
    "--urls <url>",
    "one or more comma seperated urls",
    commaSeparatedList,
  )
  .addOption(
    new Option(
      "--key <string>",
      "get API key from https://developers.google.com/web/tools/chrome-user-experience-report/api/guides/getting-started#APIKey",
    ).makeOptionMandatory(),
  )
  .addOption(
    new Option(
      "--formFactor <string>",
      "form factor (ALL_FORM_FACTORS returns the aggregated record)",
    )
      .choices(["ALL_FORM_FACTORS", "DESKTOP", "TABLET", "PHONE"])
      .default("PHONE"),
  )
  .addOption(new Option("--checkOrigin", "get data for origin"))
  .addOption(new Option("--history", "use CrUX history API"))
  .addOption(
    new Option(
      "--experimental",
      "include experimental metrics with soft navigations (CLS-SN, FCP-SN, LCP-SN, INP-SN, NAV_TYPES-SN) alongside stable metrics",
    ),
  )
  .addOption(
    new Option(
      "--metrics <metrics>",
      "comma separated metrics to request, e.g. CLS,LCP,NAV_TYPES,LCP-TTFB (default: CLS,FCP,LCP,TTFB,INP,RTT)",
    ).argParser(commaSeparatedList),
  )
  .addOption(
    new Option(
      "--periods <count>",
      "number of collection periods for history queries (1-40, default 25)",
    ),
  )
  .addOption(
    new Option("--output <string>", "output format")
      .choices(["distribution", "json", "csv", "table"])
      .default("table"),
  ).description(`Usage:
  kruk --key [YOUR_API_KEY] --urls www.google.com,www.bing.com
  kruk --key [YOUR_API_KEY] --urls www.google.com
  kruk --key [YOUR_API_KEY] --urls www.google.com --checkOrigin
  kruk --key [YOUR_API_KEY] --urls www.google.com,www.bing.com --formFactor DESKTOP
  kruk --key [YOUR_API_KEY] --urls www.google.com,www.bing.com --formFactor TABLET
  kruk --key [YOUR_API_KEY] --urls www.google.com --metrics CLS,LCP,NAV_TYPES,LCP-TTFB
  kruk --key [YOUR_API_KEY] --urls www.google.com --experimental`);

program.parse();

const argv = program.opts<CliArgs>();

let params;
try {
  params = prepareParams(argv);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const data = await getReports(
  argv.urls as string[],
  argv.key as string,
  params,
);

if (!Array.isArray(data) && "error" in data) {
  console.log(data);
  process.exit();
}

if (Array.isArray(data) || argv.output === "json") {
  //todo - other view for history data
  console.log(JSON.stringify(data));
} else if (argv.output === "csv") {
  printHeading(data.params);
  printCSV(data.metrics as MetricRow[]);
} else if (argv.output === "distribution") {
  printHeading(data.params);
  printDistribution(data.metrics as MetricRow[]);
} else {
  printHeading(data.params);
  printTable(data.metrics as MetricRow[]);
}
