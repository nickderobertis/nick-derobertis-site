import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  checkRendered,
  collectRendered,
  type PaneRoots,
  type PendingEntry,
  recordImageResponses,
} from "./checker";

// The checker the image-provenance journey runs, held to every kind it must
// refuse and every kind it must admit, over fixture pages a real browser loads
// from real local servers: one for the page's own origin, one for another.

const derivativeBytes = readFileSync(
  "apps/research/src/assets/optimized/research-banner-640.avif",
);
// An image that renders but that no pipeline generated.
const mockBytes = readFileSync(
  "apps/research/src/assets/originals/research-banner.jpg",
);
const derivatives = new Set([
  createHash("sha256").update(derivativeBytes).digest("hex"),
]);

const types: Record<string, string> = {
  ".html": "text/html",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
};

let root: string;
let site: Server;
let elsewhere: Server;
let origin: string;
let otherOrigin: string;

function serve(directory: string) {
  const server = createServer((request, response) => {
    const path = normalize(new URL(request.url ?? "/", "http://x").pathname);
    response.setHeader("content-type", types[extname(path)] ?? "text/plain");
    createReadStream(join(directory, path))
      .on("error", () => response.writeHead(404).end())
      .pipe(response);
  });
  return new Promise<[Server, string]>((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string")
        throw new Error("a fixture server did not report a listening port");
      resolve([server, `http://127.0.0.1:${address.port}`]);
    }),
  );
}

test.beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "provenance-fixtures-"));
  await writeFile(join(root, "derivative-640.avif"), derivativeBytes);
  await writeFile(join(root, "mock.jpg"), mockBytes);
  [site, origin] = await serve(root);
  [elsewhere, otherOrigin] = await serve(root);
});

test.afterAll(async () => {
  for (const server of [site, elsewhere]) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await rm(root, { recursive: true, force: true });
});

const icon = (attributes: string, size: number) =>
  `<svg ${attributes} width="${size}" height="${size}" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>`;
const glow = (at: string) =>
  `radial-gradient(circle at ${at}, rgb(40 120 168 / 50%), transparent 40%)`;

/** Serves one fixture page and returns the checker's verdict on it. */
async function verdict(
  page: Page,
  body: string,
  options: {
    pending?: PendingEntry[];
    roots?: Partial<Record<keyof PaneRoots, string>>;
    homeRoute?: boolean;
  } = {},
) {
  const file = `page-${createHash("sha256").update(body).digest("hex").slice(0, 12)}.html`;
  await writeFile(
    join(root, file),
    `<!doctype html><html><head><title>fixture</title></head><body>${body}</body></html>`,
  );
  const responses = recordImageResponses(page);
  await page.goto(`${origin}/${file}`);
  await page.waitForLoadState("networkidle");
  const roots: PaneRoots = {};
  for (const remote of ["home-cards", "home-contact"] as const) {
    const selector = options.roots?.[remote];
    const handle = selector && (await page.locator(selector).elementHandle());
    if (handle) roots[remote] = handle;
  }
  const pending = options.pending ?? [];
  return checkRendered({
    page,
    route: "/fixture",
    rendered: await collectRendered(page, { pending, roots }),
    responses,
    derivatives,
    pending,
    homeRoute: options.homeRoute ?? false,
  });
}

test.describe("the image-provenance checker refuses", () => {
  test("an image from another origin, naming it", async ({ page }) => {
    const failures = await verdict(
      page,
      `<img alt="x" src="${otherOrigin}/derivative-640.avif">`,
    );
    expect(failures).toContain(
      `/fixture: body > img: img comes from another origin: ${otherOrigin}/derivative-640.avif`,
    );
    expect(failures).toContain(
      `/fixture: image response: ${otherOrigin}/derivative-640.avif comes from another origin`,
    );
  });

  test("a data: image", async ({ page }) => {
    const failures = await verdict(
      page,
      `<img alt="x" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E">`,
    );
    expect(failures.join("\n")).toContain("img is a data: URL");
  });

  test("a same-origin image whose bytes are not a derivative", async ({
    page,
  }) => {
    const failures = await verdict(page, `<img alt="x" src="/mock.jpg">`);
    expect(failures).toContain(
      `/fixture: body > img: img ${origin}/mock.jpg serves bytes that are not a committed derivative of a declared original`,
    );
  });

  test("a <canvas>", async ({ page }) => {
    expect(
      await verdict(page, `<canvas width="40" height="40"></canvas>`),
    ).toEqual(["/fixture: body > canvas: renders a <canvas>"]);
  });

  test("an inline <svg> illustration over 32 px", async ({ page }) => {
    expect(await verdict(page, icon('class="emblem"', 48))).toEqual([
      "/fixture: body > svg.emblem: renders an inline <svg> illustration (48x48 CSS px)",
    ]);
  });

  test("an unadmitted gradient background", async ({ page }) => {
    const failures = await verdict(
      page,
      `<div class="hero" style="width:300px;height:120px;background:linear-gradient(red, blue)"></div>`,
    );
    expect(failures).toEqual([
      "/fixture: body > div.hero: background has a gradient layer linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))",
    ]);
  });

  test("a pending entry that matches nothing", async ({ page }) => {
    const failures = await verdict(page, `<p>No stand-ins here.</p>`, {
      pending: [
        { selector: ".retired-hero", kind: "gradient", resolution: "banner" },
      ],
    });
    expect(failures).toEqual([
      "/fixture: pending gradient entry .retired-hero matches no stand-in; delete it from the route's pending list",
    ]);
  });

  test("a stand-in its pending entry names under another kind", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      `<div class="hero" style="width:300px;height:120px;background:linear-gradient(red, blue)"></div>`,
      {
        pending: [{ selector: ".hero", kind: "inline-svg", resolution: "x" }],
      },
    );
    expect(failures).toHaveLength(2);
  });
});

test.describe("the image-provenance checker admits", () => {
  test("only admitted kinds: a derivative, a picture source, a scrim, an icon, a chart and a Skeleton", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      [
        `<img alt="Banner" src="/derivative-640.avif" width="640" height="427">`,
        `<picture><source type="image/avif" srcset="/derivative-640.avif 640w" sizes="100vw"><img alt="Banner" src="/derivative-640.avif"></picture>`,
        `<div class="scrim" style="width:300px;height:120px;background:linear-gradient(rgb(0 0 0 / 50%), rgb(0 0 0 / 50%)), url(/derivative-640.avif) center / cover"></div>`,
        icon('class="icon" aria-hidden="true"', 24),
        `<svg data-graphic="chart" role="img" aria-label="Skills sunburst chart" width="300" height="300"><circle r="100"/></svg>`,
        `<section class="remote-skeleton" role="status" aria-label="Loading"><i style="display:block;width:300px;height:40px;background:linear-gradient(90deg, #eee, #ddd)"></i></section>`,
        `<hr style="height:2px;border:0;background:linear-gradient(90deg, red, blue)">`,
      ].join(""),
    );
    expect(failures).toEqual([]);
  });

  test("a stand-in its route's pending list names", async ({ page }) => {
    expect(
      await verdict(
        page,
        `<div class="hero" style="width:300px;height:120px;background:linear-gradient(red, blue)"></div>`,
        {
          pending: [
            { selector: ".hero", kind: "gradient", resolution: "banner" },
          ],
        },
      ),
    ).toEqual([]);
  });
});

test.describe("Home's feature-card hero icons", () => {
  const cards = (inside: string, outside = "") =>
    `<section id="cards">${inside}</section>${outside}`;
  const marked = (size: number) =>
    icon('data-icon-role="card-hero" aria-hidden="true"', size);
  const options = { roots: { "home-cards": "#cards" }, homeRoute: true };

  test("admit an 80 px marked icon inside the home-cards root", async ({
    page,
  }) => {
    expect(await verdict(page, cards(marked(80).repeat(3)), options)).toEqual(
      [],
    );
  });

  test("refuse an 81 px one there", async ({ page }) => {
    expect(await verdict(page, cards(marked(81)), options)).toHaveLength(1);
  });

  test("refuse an 80 px icon without the mark", async ({ page }) => {
    expect(
      await verdict(page, cards(icon('aria-hidden="true"', 80)), options),
    ).toHaveLength(1);
  });

  test("refuse the marked icon outside that root", async ({ page }) => {
    expect(await verdict(page, cards("", marked(80)), options)).toHaveLength(1);
  });

  test("refuse a fourth marked icon", async ({ page }) => {
    expect(await verdict(page, cards(marked(80).repeat(4)), options)).toEqual([
      "/fixture: body > section#cards > svg: is a card-hero icon beyond the three Home admits, or off Home",
    ]);
  });
});

test.describe("the home-contact pane's glows", () => {
  const contact = (style: string, child = "") =>
    `<section id="contact" style="width:600px;height:300px;${style}">${child}</section><section id="cards" style="width:600px;height:300px"></section>`;
  const roots = { "home-contact": "#contact", "home-cards": "#cards" };
  const twoGlows = `background: ${glow("20% 30%")}, ${glow("80% 70%")}, #102030;`;

  test("admit two radial-gradient() layers over a solid colour on the root itself", async ({
    page,
  }) => {
    expect(
      await verdict(page, contact(twoGlows), { roots, homeRoute: true }),
    ).toEqual([]);
  });

  test("refuse a linear-gradient() on that root", async ({ page }) => {
    const failures = await verdict(
      page,
      contact(`background: ${glow("20% 30%")}, linear-gradient(red, blue);`),
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(2);
  });

  test("refuse a third gradient layer on that root", async ({ page }) => {
    const failures = await verdict(
      page,
      contact(
        `background: ${glow("20% 30%")}, ${glow("80% 70%")}, ${glow("50% 50%")}, #102030;`,
      ),
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(3);
  });

  test("refuse the same two layers on a descendant of that root", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      contact("", `<div style="width:300px;height:100px;${twoGlows}"></div>`),
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(2);
  });

  test("refuse the same two layers on another pane's root", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      `<section id="contact"></section><section id="cards" style="width:600px;height:300px;${twoGlows}"></section>`,
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(2);
  });

  test("refuse them on the home-contact root off Home", async ({ page }) => {
    const failures = await verdict(page, contact(twoGlows), {
      roots,
      homeRoute: false,
    });
    expect(failures).toHaveLength(2);
  });
});
