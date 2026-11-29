// Writes the related-software slice the courses pane reads, from the vendored
// CV domains. Run as `just generate-related-software`; with `--output <path>`
// it writes there instead, which is how its specs drive it over the real data.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateCvDomain } from "@site/data-access-core/validators";
import { deriveRelatedSoftware } from "../src/derive-related-software.ts";

function fail(reason: string): never {
  console.error(`generate-related-software: ${reason}`);
  process.exit(2);
}

const domains = join(
  import.meta.dirname,
  "../../data-access-core/vendor/codegen/domains",
);
const outputFlag = process.argv.indexOf("--output");
const output =
  outputFlag === -1
    ? join(import.meta.dirname, "../src/related-software.json")
    : process.argv[outputFlag + 1];
if (!output)
  fail(
    "--output needs a path; pass one, or omit it to write libs/data-access-courses/src/related-software.json",
  );
// The slice is JSON, and an argument that reads as another flag or carries a
// NUL is a mistyped command line rather than somewhere to write it.
if (!/\.json$/.test(output) || output.startsWith("-") || output.includes("\0"))
  fail(
    `--output must name a .json file, not ${JSON.stringify(output)}; pass one, then rerun`,
  );

/** One vendored domain, read and held to the CV schema before it is used. */
function domain<Name extends "courses" | "software_projects">(name: Name) {
  const path = join(domains, `${name}.json`);
  try {
    return validateCvDomain(name, JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    return fail(
      `${path} could not be read as the CV's ${name} domain (${error instanceof Error ? error.message : String(error)}); restore the vendored CV data, then rerun`,
    );
  }
}

const slice = deriveRelatedSoftware(
  domain("courses"),
  domain("software_projects"),
);
try {
  writeFileSync(output, `${JSON.stringify(slice, null, 2)}\n`);
} catch (error) {
  fail(
    `could not write ${output} (${error instanceof Error ? error.message : String(error)}); choose a writable --output path, then rerun`,
  );
}
