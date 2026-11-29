import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coursesArtifact } from "@site/data-access-core/domains/courses";
import { softwareProjectsArtifact } from "@site/data-access-core/domains/software_projects";
import { validateCvDomain } from "@site/data-access-core/validators";
import { describe, expect, test } from "vitest";
import { deriveRelatedSoftware } from "./derive-related-software";
import { relatedSoftware, relatedSoftwareFor } from "./related-software";

const generator = join(
  import.meta.dirname,
  "../scripts/generate-related-software.ts",
);

describe("the committed related-software slice", () => {
  test("is what the generator writes from the vendored CV domains", () => {
    const directory = mkdtempSync(join(tmpdir(), "related-software-"));
    try {
      const output = join(directory, "related-software.json");
      const run = spawnSync(
        process.execPath,
        [
          "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
          generator,
          "--output",
          output,
        ],
        { encoding: "utf8" },
      );
      expect(run.status, run.stderr).toBe(0);
      expect(
        readFileSync(
          join(import.meta.dirname, "related-software.json"),
          "utf8",
        ),
        "libs/data-access-courses/src/related-software.json no longer matches the vendored CV data; run just generate-related-software and commit the result",
      ).toBe(readFileSync(output, "utf8"));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("matches the schema-validated CV domains it derives from", () => {
    expect(relatedSoftware).toEqual(
      deriveRelatedSoftware(
        validateCvDomain("courses", coursesArtifact),
        validateCvDomain("software_projects", softwareProjectsArtifact),
      ),
    );
  });

  test("refuses an --output flag with no path", () => {
    const run = spawnSync(
      process.execPath,
      ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", generator, "--output"],
      { encoding: "utf8" },
    );
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("--output needs a path");
  });
});

test.each(["slice.txt", "--help"])(
  "refuses an --output of %s, which names no JSON file",
  (output) => {
    const run = spawnSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        generator,
        "--output",
        output,
      ],
      { encoding: "utf8" },
    );
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("--output must name a .json file");
  },
);

describe("a course's related software", () => {
  test("lists the projects the course names, in its order", () => {
    expect(
      relatedSoftwareFor({
        software_project_ids: ["sensitivity", "fin-model-course"],
      }).map(({ id }) => id),
    ).toEqual(["sensitivity", "fin-model-course"]);
  });

  test("skips a name the slice does not hold, and is empty with none", () => {
    expect(
      relatedSoftwareFor({ software_project_ids: ["no-such-project"] }),
    ).toEqual([]);
    expect(relatedSoftwareFor({})).toEqual([]);
  });
});

describe("deriving the slice", () => {
  test("keeps only the shown fields of each named project, once, in first-named order", () => {
    expect(
      deriveRelatedSoftware(
        [
          { software_project_ids: ["b", "a"] },
          { software_project_ids: ["a", "missing"] },
          {},
        ],
        [
          { id: "a", name: "a", docs_url: "https://a.example", loc: 9 },
          {
            id: "b",
            name: "b",
            display_name: "B",
            description: "",
            logo_url: "https://b.example/logo.svg",
          },
        ],
      ),
    ).toEqual([
      { id: "b", name: "b", display_name: "B" },
      { id: "a", name: "a", docs_url: "https://a.example" },
    ]);
  });
});
