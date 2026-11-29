// Writes the research slice the research page reads, from the vendored
// CV domains. Run as `just generate-research-slice`; with `--output <path>`
// it writes there instead, which is how its specs drive it over the real data.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateCvDomain } from "@site/data-access-core/validators";
import { deriveResearchSlice } from "../src/derive-research-slice.ts";

function fail(reason: string): never {
  console.error(`generate-research-slice: ${reason}`);
  process.exit(2);
}

const domains = join(
  import.meta.dirname,
  "../../data-access-core/vendor/codegen/domains",
);
const outputFlag = process.argv.indexOf("--output");
const output =
  outputFlag === -1
    ? join(import.meta.dirname, "../src/research-slice.json")
    : process.argv[outputFlag + 1];
if (!output)
  fail(
    "--output needs a path; pass one, or omit it to write libs/data-access-research/src/research-slice.json",
  );
// The slice is JSON, and an argument that reads as another flag or carries a
// NUL is a mistyped command line rather than somewhere to write it.
if (!/\.json$/.test(output) || output.startsWith("-") || output.includes("\0"))
  fail(
    `--output must name a .json file, not ${JSON.stringify(output)}; pass one, then rerun`,
  );

/** One vendored domain, read and held to the CV schema before it is used. */
function domain<Name extends "research">(name: Name) {
  const path = join(domains, `${name}.json`);
  try {
    return validateCvDomain(name, JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    return fail(
      `${path} could not be read as the CV's ${name} domain (${error instanceof Error ? error.message : String(error)}); restore the vendored CV data, then rerun`,
    );
  }
}

const slice = deriveResearchSlice(domain("research"));
try {
  writeFileSync(output, `${JSON.stringify(slice, null, 2)}\n`);
} catch (error) {
  fail(
    `could not write ${output} (${error instanceof Error ? error.message : String(error)}); choose a writable --output path, then rerun`,
  );
}
