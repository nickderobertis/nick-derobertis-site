// Writes the related-software slice the courses pane reads, from the vendored
// CV domains. Run as `just generate-related-software`; with `--output <path>`
// it writes there instead, which is how its spec drives it over the real data.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deriveRelatedSoftware } from "../src/derive-related-software.ts";

const domains = join(
  import.meta.dirname,
  "../../data-access-core/vendor/codegen/domains",
);
const read = (name: string) =>
  JSON.parse(readFileSync(join(domains, `${name}.json`), "utf8"));
const outputFlag = process.argv.indexOf("--output");
const output =
  outputFlag === -1
    ? join(import.meta.dirname, "../src/related-software.json")
    : process.argv[outputFlag + 1];
if (!output) {
  console.error(
    "generate-related-software: --output needs a path; pass one, or omit it to write libs/data-access-courses/src/related-software.json",
  );
  process.exit(2);
}
// The domains are validated against the CV schema where the site imports
// them; the related-software spec validates both before comparing this output.
const slice = deriveRelatedSoftware(read("courses"), read("software_projects"));
writeFileSync(output, `${JSON.stringify(slice, null, 2)}\n`);
