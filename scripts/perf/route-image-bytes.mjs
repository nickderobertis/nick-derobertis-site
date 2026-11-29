import { readFileSync } from "node:fs";
import process from "node:process";
import { report } from "@onebudgetspec/sdk";
import { z } from "zod";

// llmlint: ignore-file[changed_behavior_has_e2e] This Node CLI has no browser interface: it reads the telemetry tooling-perf's real-browser audit writes and reports one figure to onebudgetspec. route-image-bytes.spec.ts drives it, and the registered budget that runs it, as real subprocesses over telemetry files.

/**
 * The `route-image-transfer-bytes` budget's measurement: the image bytes the
 * heaviest of the five host-composed routes loads, read from the telemetry
 * performance-audit.browser.spec.ts writes. Every route's bytes, request
 * count and image URLs, and the route that set the maximum, are the detail.
 */

const telemetrySchema = z.object({
  schemaVersion: z.literal(1),
  routes: z
    .record(
      z.string(),
      z.object({
        transferBytes: z.number().int().nonnegative(),
        requestCount: z.number().int().nonnegative(),
        urls: z.array(z.string().url()),
      }),
    )
    .refine((routes) => Object.keys(routes).length > 0, {
      message: "must record at least one route",
    }),
});

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1)
    throw new Error("expected exactly one argument, the telemetry file");
  const [file] = args;
  let telemetry;
  try {
    telemetry = telemetrySchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    throw new Error(`${file} is missing or invalid: ${error.message}`);
  }
  const [heaviestRoute, heaviest] = Object.entries(telemetry.routes).reduce(
    (max, entry) =>
      entry[1].transferBytes > max[1].transferBytes ? entry : max,
  );
  const detail = JSON.stringify({ heaviestRoute, routes: telemetry.routes });
  // Outside an onebudgetspec check there is no result file to write, so the
  // figure is printed instead, on the one line a person reads.
  if (!report(heaviest.transferBytes, detail))
    process.stdout.write(
      `${heaviest.transferBytes} image bytes on ${heaviestRoute}, the heaviest route\n`,
    );
}

try {
  main();
} catch (error) {
  process.stderr.write(
    `route image bytes failed: ${error.message}; run just e2e-project tooling-perf to write the telemetry, then rerun just budgets\n`,
  );
  process.exitCode = 1;
}
