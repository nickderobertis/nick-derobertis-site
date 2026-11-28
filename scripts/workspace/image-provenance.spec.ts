import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
  declaredImages,
  liveSiteLedgerProblems,
  provenanceProblems,
  sha256,
  undeclaredImages,
} from "./image-provenance";

const liveSite = "scripts/workspace/live-site-images.json";
const codegen = "libs/data-access-core/vendor/codegen";
const scratch = mkdtempSync(join(tmpdir(), "image-provenance-"));

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function write(root: string, path: string, content: string | Buffer) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function fixtureRoot(label: string) {
  const root = join(scratch, label);
  mkdirSync(root, { recursive: true });
  return root;
}

function declare(
  root: string,
  owner: string,
  images: ReadonlyArray<{ name: string; file: string; source: string }>,
) {
  write(
    root,
    `${owner}/src/assets/images.json`,
    JSON.stringify({
      images: images.map(({ name, file, source }) => ({
        name,
        original: `originals/${file}`,
        widths: file.endsWith(".svg") ? [] : [100],
        source,
      })),
    }),
  );
}

// llmlint: ignore-block[tests_mirror_real_usage] These tests prove image
// provenance over the committed tree: that every image is a declared original
// or a pipeline derivative, and that every declared original is one the live
// site showed, byte for byte. No user-facing interface exposes either, so the
// spec reads the tree and the vendored CV data the way the workspace gate
// does, through the module's exported checks, over the real tree and fixtures.
describe("committed images", () => {
  test("every image under apps/ and libs/ outside captures is a declared original or a pipeline derivative", () => {
    // llmlint: ignore[boundary_inputs_validated] git ls-files prints only workspace-relative tracked paths under the two directories named, and undeclaredImages filters them to image files under apps/ and libs/.
    const tracked = execFileSync("git", ["ls-files", "apps", "libs"], {
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
    expect(undeclaredImages(".", tracked)).toEqual([]);
    // The tree holds every declared original and its recorded derivatives.
    expect(declaredImages(".").length).toBeGreaterThan(0);
  });

  test("refuses a placeholder, a derivative whose bytes changed and an undeclared module's output, and ignores captures", () => {
    const root = fixtureRoot("inventory");
    declare(root, "apps/research", [
      { name: "banner", file: "banner.jpg", source: "git:fixture" },
    ]);
    write(root, "apps/research/src/assets/originals/banner.jpg", "original");
    write(root, "apps/research/src/assets/optimized/banner-100.avif", "avif");
    write(
      root,
      "apps/research/src/assets/optimized/banner.ts",
      `// derivative banner-100.avif sha256 ${sha256("avif")}\n`,
    );
    write(root, "apps/research/src/assets/optimized/stale-100.webp", "webp");
    write(root, "apps/bio/src/assets/placeholder.png", "mock");
    write(root, "apps/bio/visual/baseline/home.png", "capture");
    const files = [
      "apps/research/src/assets/originals/banner.jpg",
      "apps/research/src/assets/optimized/banner-100.avif",
      "apps/research/src/assets/optimized/banner.ts",
      "apps/research/src/assets/optimized/stale-100.webp",
      "apps/bio/src/assets/placeholder.png",
      "apps/bio/visual/baseline/home.png",
    ];
    expect(undeclaredImages(root, files)).toEqual([
      "apps/research/src/assets/optimized/stale-100.webp is neither an original an images.json declares nor a derivative just optimize-images generated",
      "apps/bio/src/assets/placeholder.png is neither an original an images.json declares nor a derivative just optimize-images generated",
    ]);

    write(root, "apps/research/src/assets/optimized/banner-100.avif", "edited");
    expect(undeclaredImages(root, files)).toContain(
      "apps/research/src/assets/optimized/banner-100.avif differs from the derivative its module records; rerun just optimize-images",
    );
  });

  test("refuses a declaration by the pipeline's own rules, naming the entry", () => {
    const refused = (
      label: string,
      entry: { original: string; widths: number[] },
    ) => {
      const root = fixtureRoot(`manifest-${label}`);
      write(
        root,
        "apps/research/src/assets/images.json",
        JSON.stringify({
          images: [{ name: "banner", source: "git:fixture", ...entry }],
        }),
      );
      return () => declaredImages(root);
    };
    expect(
      refused("not-an-image", { original: "originals/notes.txt", widths: [] }),
    ).toThrow(
      "apps/research/src/assets/images.json images[0] (banner) original must be originals/<file>.jpg, .jpeg, .png or .svg",
    );
    expect(
      refused("svg-widths", { original: "originals/logo.svg", widths: [100] }),
    ).toThrow(
      "apps/research/src/assets/images.json images[0] (banner) widths must be [] for an SVG",
    );
    expect(
      refused("raster-no-widths", {
        original: "originals/banner.jpg",
        widths: [],
      }),
    ).toThrow(
      "apps/research/src/assets/images.json images[0] (banner) widths must be ascending positive integers",
    );
  });
});

describe("declared originals", () => {
  test("are each an image the live site showed, with the bytes it showed", () => {
    expect(provenanceProblems({ root: ".", liveSite, codegen })).toEqual([]);
  });

  test("vouch for no hash the committed originals and history do not reproduce", () => {
    expect(liveSiteLedgerProblems({ root: ".", liveSite })).toEqual([]);
  });

  test("refuse a ledger row whose hash differs from its original or its blob, or that nothing declares", () => {
    const root = fixtureRoot("ledger");
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    git("init", "-q");
    write(root, "old/banner.jpg", "banner");
    git("add", "old/banner.jpg");
    git(
      "-c",
      "user.name=fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-qm",
      "old site",
    );
    const revision = git("rev-parse", "HEAD");
    const row = (source: string, hash: string) => ({
      source,
      sha256: hash,
      displayedBy: "old:banner.html",
    });
    const ledger = (rows: object[]) => {
      write(root, "live-site.json", JSON.stringify({ images: rows }));
      return liveSiteLedgerProblems({
        root,
        liveSite: join(root, "live-site.json"),
      });
    };
    const source = `git:${revision}:old/banner.jpg`;
    declare(root, "apps/research", [
      { name: "banner", file: "banner.jpg", source },
    ]);
    write(root, "apps/research/src/assets/originals/banner.jpg", "banner");
    expect(ledger([row(source, sha256("banner"))])).toEqual([]);

    expect(ledger([row(source, sha256("forged"))])).toEqual([
      `live-site row ${source}: the committed apps/research/src/assets/originals/banner.jpg has sha256 ${sha256("banner")}, not the recorded ${sha256("forged")}`,
      `live-site row ${source}: the blob in history has sha256 ${sha256("banner")}, not the recorded ${sha256("forged")}`,
    ]);

    write(root, "apps/research/src/assets/originals/banner.jpg", "forged");
    expect(ledger([row(source, sha256("forged"))])).toEqual([
      `live-site row ${source}: the blob in history has sha256 ${sha256("banner")}, not the recorded ${sha256("forged")}`,
    ]);

    const absent = `git:${revision}:old/gone.jpg`;
    expect(ledger([row(absent, sha256("x"))])).toEqual([
      `live-site row ${absent}: no images.json entry declares an original from it`,
      `live-site row ${absent}: the repository's history holds no such blob`,
    ]);
  });

  test("admit CV logos by the bytes the CV data holds and refuse every other source", () => {
    const root = fixtureRoot("provenance");
    const ufLogo = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const optionsMark =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>';
    const fixtureCv = join(root, "codegen");
    write(
      fixtureCv,
      "cv.json",
      JSON.stringify({
        universities: [
          { id: "uf", logo_base64: ufLogo.toString("base64") },
          { id: "vcu", logo_base64: Buffer.from("vcu").toString("base64") },
        ],
        research: {
          categories: [{ id: "options", logo_svg_text: optionsMark }],
        },
        software_projects: [
          { name: "data-code", logo_url: "https://logos.example/datacode.svg" },
        ],
      }),
    );
    write(
      root,
      "live-site.json",
      JSON.stringify({
        images: [
          {
            source: "git:old:banner.jpg",
            sha256: sha256("banner"),
            displayedBy: "old:banner.html",
          },
        ],
      }),
    );
    declare(root, "apps/courses", [
      { name: "uf", file: "uf.png", source: "cv:uf:logo_base64" },
      { name: "vcu", file: "vcu.png", source: "cv:vcu:logo_base64" },
      { name: "missing", file: "x.png", source: "cv:fsu:logo_base64" },
    ]);
    declare(root, "apps/research", [
      {
        name: "options",
        file: "options.svg",
        source: "cv:options:logo_svg_text",
      },
      { name: "banner", file: "banner.jpg", source: "git:old:banner.jpg" },
      {
        name: "unlisted",
        file: "unlisted.jpg",
        source: "git:old:unlisted.jpg",
      },
    ]);
    declare(root, "apps/software", [
      {
        name: "data-code",
        file: "datacode.svg",
        source: "https://logos.example/datacode.svg",
      },
      {
        name: "stock",
        file: "stock.jpg",
        source: "https://stock.example/photo.jpg",
      },
    ]);
    write(root, "apps/courses/src/assets/originals/uf.png", ufLogo);
    write(root, "apps/courses/src/assets/originals/vcu.png", "not vcu's logo");
    write(root, "apps/courses/src/assets/originals/x.png", "x");
    write(root, "apps/research/src/assets/originals/options.svg", optionsMark);
    write(root, "apps/research/src/assets/originals/banner.jpg", "banner");
    write(root, "apps/research/src/assets/originals/unlisted.jpg", "unlisted");
    write(root, "apps/software/src/assets/originals/datacode.svg", "<svg/>");
    write(root, "apps/software/src/assets/originals/stock.jpg", "stock");

    const problems = provenanceProblems({
      root,
      liveSite: join(root, "live-site.json"),
      codegen: fixtureCv,
    });
    expect(problems).toEqual([
      "apps/courses vcu (cv:vcu:logo_base64): apps/courses/src/assets/originals/vcu.png differs from the logo the CV data holds",
      "apps/courses missing (cv:fsu:logo_base64): the vendored CV data names no logo_base64 logo for an entity fsu",
      "apps/research unlisted (git:old:unlisted.jpg): the source is neither an image the live site showed nor a logo the vendored CV data names",
      "apps/software stock (https://stock.example/photo.jpg): the source is neither an image the live site showed nor a logo the vendored CV data names",
    ]);

    // A listed original whose bytes were replaced is refused by its hash.
    write(root, "apps/research/src/assets/originals/banner.jpg", "regenerated");
    expect(
      provenanceProblems({
        root,
        liveSite: join(root, "live-site.json"),
        codegen: fixtureCv,
      }),
    ).toContain(
      `apps/research banner (git:old:banner.jpg): apps/research/src/assets/originals/banner.jpg has sha256 ${sha256("regenerated")}, not the live site's ${sha256("banner")}`,
    );
  });

  test("refuse vendored CV data whose logo_base64 is not base64 or whose logo_url is not an http(s) URL", () => {
    const root = fixtureRoot("malformed-cv");
    const options = (cv: object) => {
      write(root, "codegen/cv.json", JSON.stringify(cv));
      write(root, "live-site.json", JSON.stringify({ images: [] }));
      return {
        root,
        liveSite: join(root, "live-site.json"),
        codegen: join(root, "codegen"),
      };
    };
    expect(() =>
      provenanceProblems(
        options({ universities: [{ id: "uf", logo_base64: "not base64!" }] }),
      ),
    ).toThrow("the vendored CV data's uf:logo_base64 is not base64");
    expect(() =>
      provenanceProblems(
        options({
          software_projects: [
            { name: "data-code", logo_url: "javascript:alert(1)" },
          ],
        }),
      ),
    ).toThrow("the vendored CV data's data-code:logo_url");
    expect(
      provenanceProblems(
        options({
          universities: [
            { id: "uf", logo_base64: "data:image/png;base64,iVBORw==" },
          ],
          software_projects: [
            { name: "data-code", logo_url: "https://logos.example/d.svg" },
          ],
        }),
      ),
    ).toEqual([]);
  });
});
// llmlint: ignore-end[tests_mirror_real_usage]
