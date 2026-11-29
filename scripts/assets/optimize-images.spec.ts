import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { discoverOwners, parseManifest } from "./optimize-images.mjs";

type Entry = {
  name: string;
  original: string;
  widths: number[];
  source: string;
};

let scratch: string;
let fixture: string;

const photo: Entry = {
  name: "photo",
  original: "originals/photo.jpg",
  widths: [100, 300],
  source: "git:fixture:photo.jpg",
};
const badge: Entry = {
  name: "badge",
  original: "originals/badge.png",
  widths: [120, 240],
  source: "git:fixture:badge.png",
};
const mark: Entry = {
  name: "mark",
  original: "originals/mark.svg",
  widths: [],
  source: "git:fixture:mark.svg",
};
const fixtureEntries = [photo, badge, mark];

/** A noisy raster, so the encoders have real content to compress. */
async function raster(width: number, height: number, seed: number) {
  const pixels = Buffer.alloc(width * height * 3);
  for (let i = 0; i < pixels.length; i += 1)
    pixels[i] = (i * seed + (i >> 7) * 31) % 256;
  return sharp(pixels, { raw: { width, height, channels: 3 } });
}

async function writeManifest(owner: string, entries: Entry[]) {
  await writeFile(
    join(owner, "src/assets/images.json"),
    `${JSON.stringify({ images: entries }, null, 2)}\n`,
  );
}

async function createOwner(directory: string) {
  const originals = join(directory, "src/assets/originals");
  await mkdir(originals, { recursive: true });
  await (await raster(300, 200, 7)).jpeg().toFile(join(originals, "photo.jpg"));
  await (await raster(240, 161, 13)).png().toFile(join(originals, "badge.png"));
  await writeFile(
    join(originals, "mark.svg"),
    '<?xml version="1.0"?>\n<!-- editor comment svgo removes -->\n<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32" viewBox="0 0 48 32">  <rect x="0" y="0" width="48" height="32" fill="#123456"/>\n</svg>\n',
  );
  await writeManifest(directory, fixtureEntries);
  return directory;
}

function optimizeImages(...args: string[]) {
  const result = spawnSync("just", ["optimize-images", ...args], {
    encoding: "utf8",
  });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

/** A fresh, already-optimized copy of the fixture owner to break one way. */
async function copyOfFixture(label: string) {
  const copy = join(scratch, label);
  await cp(fixture, copy, { recursive: true });
  return copy;
}

/** The `width`/`height` a generated module declares, read from its source. */
async function moduleDimensions(modulePath: string) {
  const source = await readFile(modulePath, "utf8");
  const width = /^ {2}width: (\d+),$/m.exec(source)?.[1];
  const height = /^ {2}height: (\d+),$/m.exec(source)?.[1];
  if (!width || !height) throw new Error(`${modulePath} declares no size`);
  return { width: Number(width), height: Number(height), source };
}

/** Holds one module's metadata to its largest derivative and its original. */
async function expectLayoutReserved(
  assets: string,
  entry: Entry,
  largestDerivative: string,
) {
  const declared = await moduleDimensions(
    join(assets, "optimized", `${entry.name}.ts`),
  );
  const derivative = await sharp(
    join(assets, "optimized", largestDerivative),
  ).metadata();
  expect({ width: declared.width, height: declared.height }).toEqual({
    width: derivative.width,
    height: derivative.height,
  });
  const original = await sharp(join(assets, entry.original)).metadata();
  // The height the original's aspect ratio implies at the declared width,
  // within the one pixel resizing rounds to.
  const implied = (declared.width * original.height) / original.width;
  expect(Math.abs(declared.height - implied)).toBeLessThanOrEqual(1);
}

beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), "optimize-images-"));
  fixture = await createOwner(join(scratch, "fixture-owner"));
  const written = optimizeImages(fixture);
  expect(written.output).toContain("optimize-images: wrote 3 image(s)");
  expect(written.status).toBe(0);
});

afterAll(async () => {
  await rm(scratch, { recursive: true, force: true });
});

describe("just optimize-images", () => {
  test("writes AVIF and WebP at every declared width, one fallback in the original's format, and a module", async () => {
    const optimized = join(fixture, "src/assets/optimized");
    const raster = fixtureEntries.filter(({ widths }) => widths.length);
    for (const entry of raster)
      for (const width of entry.widths) {
        const avif = await sharp(
          join(optimized, `${entry.name}-${width}.avif`),
        ).metadata();
        const webp = await sharp(
          join(optimized, `${entry.name}-${width}.webp`),
        ).metadata();
        expect([avif.format, avif.compression, avif.width]).toEqual([
          "heif",
          "av1",
          width,
        ]);
        expect([webp.format, webp.width]).toEqual(["webp", width]);
      }
    expect(
      (await sharp(join(optimized, "photo-300.jpg")).metadata()).format,
    ).toBe("jpeg");
    expect(
      (await sharp(join(optimized, "badge-240.png")).metadata()).format,
    ).toBe("png");
    expect((await readdir(optimized)).sort()).toEqual(
      [
        "badge-120.avif",
        "badge-120.webp",
        "badge-240.avif",
        "badge-240.png",
        "badge-240.webp",
        "badge.ts",
        "mark.svg",
        "mark.ts",
        "photo-100.avif",
        "photo-100.webp",
        "photo-300.avif",
        "photo-300.jpg",
        "photo-300.webp",
        "photo.ts",
      ].sort(),
    );
    const module = await readFile(join(optimized, "photo.ts"), "utf8");
    // AVIF before WebP, each listing every width, and the fallback as `src`.
    expect(module.indexOf('type: "image/avif"')).toBeLessThan(
      module.indexOf('type: "image/webp"'),
    );
    expect(module).toMatch(
      /srcSet: `\$\{photo100_avif\} 100w, \$\{photo300_avif\} 300w`/,
    );
    expect(module).toContain("src: photo300_jpg,");
    expect(module).toMatch(
      /^\/\/ original originals\/photo\.jpg sha256 [0-9a-f]{64}$/m,
    );
    expect(module).toMatch(/^\/\/ pipeline \d+$/m);
    expect(module).toContain(`// entry ${JSON.stringify(photo)}`);
  });

  test("optimizes an SVG into one SVG and a module with no sources", async () => {
    const optimized = join(fixture, "src/assets/optimized");
    const svg = await readFile(join(optimized, "mark.svg"), "utf8");
    expect(svg).toMatch(/^<svg /);
    expect(svg).not.toContain("editor comment");
    const generated = await moduleDimensions(join(optimized, "mark.ts"));
    expect([generated.width, generated.height]).toEqual([48, 32]);
    expect(generated.source).toContain("sources: [],");
    expect(generated.source).toContain('import mark_svg from "./mark.svg";');
  });

  test("declares an SVG's size as its derivative's when svgo rewrites a root size in millimetres", async () => {
    const owner = await copyOfFixture("millimetre-svg");
    // svgo rewrites a root length in mm as pixels at 96dpi wherever that is
    // shorter to write, as the CV's portfolio-analysis mark is: sharp reads
    // the original's `20.12345mm` at 72dpi, and the derivative's pixels at 96.
    await writeFile(
      join(owner, "src/assets/originals/mark.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="20.12345mm" height="10.06172mm" viewBox="0 0 20.12345 10.06172"><rect width="20.12345" height="10.06172" fill="#123456"/></svg>\n',
    );
    const run = optimizeImages(owner);
    expect(run.status, run.output).toBe(0);
    const assets = join(owner, "src/assets");
    const original = await sharp(join(assets, "originals/mark.svg")).metadata();
    const derivative = await sharp(
      join(assets, "optimized/mark.svg"),
    ).metadata();
    // The two really are read at different sizes, so the case is live.
    expect(derivative.width).not.toBe(original.width);
    await expectLayoutReserved(assets, mark, "mark.svg");
    // And the check holds what it wrote to be current.
    const checked = optimizeImages("--check", owner);
    expect(checked.output).toContain("optimize-images: derivatives current");
    expect(checked.status).toBe(0);
  });

  test("declares each module's size as its largest derivative's, in the original's aspect ratio", async () => {
    const assets = join(fixture, "src/assets");
    await expectLayoutReserved(assets, photo, "photo-300.jpg");
    await expectLayoutReserved(assets, badge, "badge-240.png");
  });

  test("refuses a width wider than the original, naming the entry, and leaves the derivatives as they were", async () => {
    const owner = await copyOfFixture("too-wide");
    const before = await readdir(join(owner, "src/assets/optimized"));
    await writeManifest(owner, [photo, { ...badge, widths: [120, 480] }, mark]);
    const refused = optimizeImages(owner);
    expect(refused.status).not.toBe(0);
    expect(refused.output).toContain(
      "badge: widths 480 are wider than its 240px original",
    );
    expect(await readdir(join(owner, "src/assets/optimized"))).toEqual(before);
  });

  test("refuses an original with no pixel dimensions, naming the entry, and leaves the derivatives as they were", async () => {
    const owner = await copyOfFixture("no-dimensions");
    const before = await readdir(join(owner, "src/assets/optimized"));
    await writeFile(
      join(owner, "src/assets/originals/mark.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"/>\n',
    );
    const refused = optimizeImages(owner);
    expect(refused.status).not.toBe(0);
    expect(refused.output).toContain(
      "mark: original originals/mark.svg: cannot be read",
    );
    expect(await readdir(join(owner, "src/assets/optimized"))).toEqual(before);
  });
});

describe("just optimize-images --check", () => {
  test("exits zero when every derivative is current", () => {
    const checked = optimizeImages("--check", fixture);
    expect(checked.output).toContain(
      "optimize-images: derivatives current for 1 owner(s)",
    );
    expect(checked.status).toBe(0);
  });

  test("names the image whose original changed", async () => {
    const owner = await copyOfFixture("changed-original");
    await (await raster(300, 200, 11))
      .jpeg()
      .toFile(join(owner, "src/assets/originals/photo.jpg"));
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain("photo: stale module optimized/photo.ts");
    expect(checked.output).not.toContain("badge:");
  });

  test("names the image whose entry was edited", async () => {
    const owner = await copyOfFixture("edited-entry");
    await writeManifest(owner, [photo, { ...badge, widths: [240] }, mark]);
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain("badge: stale module optimized/badge.ts");
    expect(checked.output).not.toContain("photo:");
  });

  test("names the image whose module body was edited", async () => {
    const owner = await copyOfFixture("edited-body");
    const modulePath = join(owner, "src/assets/optimized/badge.ts");
    const module = await readFile(modulePath, "utf8");
    const edited = module.replace(/^ {2}height: \d+,$/m, "  height: 1,");
    expect(edited).not.toBe(module);
    await writeFile(modulePath, edited);
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain(
      "badge: stale module optimized/badge.ts (its body differs",
    );
    expect(checked.output).not.toContain("photo:");
  });

  test("names the image whose module records a derivative outside its own files", async () => {
    const owner = await copyOfFixture("foreign-record");
    const modulePath = join(owner, "src/assets/optimized/photo.ts");
    const module = await readFile(modulePath, "utf8");
    await writeFile(
      modulePath,
      module.replace(
        /^\/\/ derivative photo-100\.avif /m,
        "// derivative ../../escape.avif ",
      ),
    );
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain(
      "photo: stale module optimized/photo.ts (a derivative record is not",
    );
  });

  test("names a missing derivative", async () => {
    const owner = await copyOfFixture("missing-derivative");
    await rm(join(owner, "src/assets/optimized/photo-100.webp"));
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain(
      "photo: missing derivative optimized/photo-100.webp",
    );
  });

  test("names a derivative whose bytes were replaced", async () => {
    const owner = await copyOfFixture("replaced-derivative");
    await (await raster(100, 67, 3))
      .avif()
      .toFile(join(owner, "src/assets/optimized/photo-100.avif"));
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain(
      "photo: stale derivative optimized/photo-100.avif",
    );
  });

  test("names an orphaned derivative", async () => {
    const owner = await copyOfFixture("orphaned-derivative");
    await cp(
      join(owner, "src/assets/optimized/photo-100.avif"),
      join(owner, "src/assets/optimized/placeholder-100.avif"),
    );
    const checked = optimizeImages("--check", owner);
    expect(checked.status).not.toBe(0);
    expect(checked.output).toContain(
      "orphaned derivative optimized/placeholder-100.avif",
    );
  });
});

describe("the committed tree", () => {
  test("every owner's committed derivatives are current with its images.json", () => {
    const checked = optimizeImages("--check");
    expect(checked.output).toContain("optimize-images: derivatives current");
    expect(checked.status).toBe(0);
  });

  test("every committed module reserves its largest derivative's size in its original's aspect ratio", async () => {
    const owners = await discoverOwners();
    expect(owners.length).toBeGreaterThan(0);
    for (const owner of owners) {
      const assets = join(owner, "src/assets");
      const images: Entry[] = parseManifest(
        await readFile(join(assets, "images.json"), "utf8"),
        join(assets, "images.json"),
      );
      for (const entry of images) {
        const largest = entry.widths.at(-1);
        const extension = entry.original.split(".").at(-1);
        const derivative =
          largest === undefined
            ? `${entry.name}.svg`
            : `${entry.name}-${largest}.${extension === "jpeg" ? "jpg" : extension}`;
        expect(existsSync(join(assets, "optimized", derivative))).toBe(true);
        await expectLayoutReserved(assets, entry, derivative);
      }
    }
  });
});
