import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, relative } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  checkRendered,
  collectRendered,
  type PaneRoots,
  recordImageResponses,
} from "./checker";

// llmlint: ignore-file[browser_journeys_run_against_the_built_app] This
// workspace keeps each app's browser journeys on that app's own Nx e2e target
// by design (CLAUDE.md, Journeys): `shell:e2e` depends on `shell:prerender`,
// which composes the production artifact, and scripts/serve/serve-e2e.mjs
// serves those built bytes, so this spec drives what a visitor receives
// rather than a dev server.
// llmlint: ignore-file[code_lands_in_the_domain_that_owns_it] Image
// provenance is a property of the composed page, judged where the shell
// composes every route and pane: the home-cards card-hero and home-contact
// glow exemptions are scoped to those panes' rendered roots inside the host's
// Home, which only the host-composed document has, and the pane identities
// come from @site/e2e-harness's remote contract rather than from either pane.
// Moving an exemption into its pane would split one site-wide refusal policy
// across owners that cannot see the composed page it is judged on.
// llmlint: ignore-file[expensive_tests_stay_behind_their_own_edge] These
// fixture cases prove the checker the shell's image-provenance journey runs,
// in the same browser, so they belong beside that journey: they run only when
// shell:e2e is selected, which every change to the checker selects, and they
// add about fifteen seconds of local fixture pages with no build. A separate
// Nx project for them would add a project edge to the workspace graph that
// nothing else needs.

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
    const file = join(directory, path);
    // A fixture server only ever serves the fixture directory it was given.
    if (relative(directory, file).startsWith("..")) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("content-type", types[extname(path)] ?? "text/plain");
    createReadStream(file)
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

// llmlint: ignore-block[tests_mirror_real_usage] The subject of these tests
// is the image-provenance checker, held to each kind it must refuse or admit:
// which file an image came from and whether its bytes trace to a committed
// derivative, which no user-facing assertion can observe. Each case calls the
// checker exactly as its one caller, the provenance journey, does, over a
// fixture page a real browser loads from real local servers.
const icon = (attributes: string, size: number) =>
  `<svg ${attributes} width="${size}" height="${size}" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>`;
const glow = (at: string) =>
  `radial-gradient(circle at ${at}, rgb(40 120 168 / 50%), transparent 40%)`;

/** Serves one fixture page and returns the checker's verdict on it. */
async function inspect(
  page: Page,
  body: string,
  options: {
    roots?: Partial<Record<keyof PaneRoots, string>>;
    homeRoute?: boolean;
    /** How many times the page is collected, as Home is once per slide. */
    passes?: number;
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
  // llmlint: ignore-block[e2e_uses_accessible_selectors] The subject here is
  // the checker, not a page a visitor reads: each case hands it one element of
  // a fixture page this spec wrote, as the pane root it should scope an
  // exemption to, and an id in that fixture markup is the only exact way to
  // name which element. The site journey finds the real roots through roles.
  const panes: ReadonlyArray<keyof PaneRoots> = ["home-cards", "home-contact"];
  for (const remote of panes) {
    const selector = options.roots?.[remote];
    const handle = selector && (await page.locator(selector).elementHandle());
    if (handle) roots[remote] = handle;
  }
  // llmlint: ignore-end[e2e_uses_accessible_selectors]
  const rendered = [];
  for (let pass = 0; pass < (options.passes ?? 1); pass += 1)
    rendered.push(...(await collectRendered(page, { roots })));
  const failures = await checkRendered({
    page,
    route: "/fixture",
    rendered,
    responses,
    derivatives,
    homeRoute: options.homeRoute ?? false,
  });
  return { rendered, failures };
}

/** The checker's verdict on one fixture page. */
async function verdict(page: Page, ...args: InspectArguments) {
  return (await inspect(page, ...args)).failures;
}
type InspectArguments =
  Parameters<typeof inspect> extends [Page, ...infer Rest] ? Rest : never;

/** The `content` URLs the collector found, as `<via> <url>`. */
function contentUrls(
  rendered: Awaited<ReturnType<typeof inspect>>["rendered"],
) {
  return rendered.flatMap((item) =>
    item.kind === "url" && item.via.endsWith("content")
      ? [`${item.via} ${item.url}`]
      : [],
  );
}

const dataSvg =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/%3E";

test.describe("computed content images", () => {
  test("are collected from an ordinary element and refused as a data: URL", async ({
    page,
  }) => {
    const { rendered, failures } = await inspect(
      page,
      `<span class="badge" style="display:inline-block;content:url(&quot;${dataSvg}&quot;)"></span>`,
    );
    expect(contentUrls(rendered)).toEqual([`content ${dataSvg}`]);
    expect(failures).toEqual([
      `/fixture: body > span.badge: content is a data: URL ${dataSvg.slice(0, 80)}`,
    ]);
  });

  test("are each collected from a list with alternative text, and an undeclared one refused", async ({
    page,
  }) => {
    const { rendered, failures } = await inspect(
      page,
      `<div class="hero" style='content:url("/mock.jpg") url("/derivative-640.avif") / "a caption naming url(/not-an-image.png)"'></div>`,
    );
    expect(contentUrls(rendered)).toEqual([
      `content ${origin}/mock.jpg`,
      `content ${origin}/derivative-640.avif`,
    ]);
    expect(failures).toEqual([
      `/fixture: body > div.hero: content ${origin}/mock.jpg serves bytes that are not a committed derivative of a declared original`,
      `/fixture: image response: ${origin}/mock.jpg serves bytes that are not a committed derivative of a declared original`,
    ]);
  });

  test("are collected from ::before and ::after lists, and a data: one refused", async ({
    page,
  }) => {
    const { rendered, failures } = await inspect(
      page,
      `<style>.mark::before{content:url("/derivative-640.avif") url("${dataSvg}") / "mark"}.mark::after{content:"text " url("/mock.jpg")}</style><p class="mark">Mark</p>`,
    );
    expect(contentUrls(rendered)).toEqual([
      `::before content ${origin}/derivative-640.avif`,
      `::before content ${dataSvg}`,
      `::after content ${origin}/mock.jpg`,
    ]);
    expect(failures).toEqual([
      `/fixture: body > p.mark: ::before content is a data: URL ${dataSvg.slice(0, 80)}`,
      `/fixture: body > p.mark: ::after content ${origin}/mock.jpg serves bytes that are not a committed derivative of a declared original`,
      `/fixture: image response: ${origin}/mock.jpg serves bytes that are not a committed derivative of a declared original`,
    ]);
  });

  test("are admitted when every one serves derivative bytes, on an element and its pseudo-elements", async ({
    page,
  }) => {
    const { rendered, failures } = await inspect(
      page,
      `<style>.banner::after{content:url("/derivative-640.avif") / ""}</style><div class="banner" style='content:url("/derivative-640.avif") url("/derivative-640.avif") / "Research banner"'></div>`,
    );
    expect(contentUrls(rendered)).toEqual([
      `content ${origin}/derivative-640.avif`,
      `content ${origin}/derivative-640.avif`,
      `::after content ${origin}/derivative-640.avif`,
    ]);
    expect(failures).toEqual([]);
  });
});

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

  test("admit the same three collected over several passes, as Home is once per slide", async ({
    page,
  }) => {
    expect(
      await verdict(page, cards(marked(80).repeat(3)), {
        ...options,
        passes: 5,
      }),
    ).toEqual([]);
  });

  test("still refuse a fourth distinct one collected over several passes", async ({
    page,
  }) => {
    expect([
      ...new Set(
        await verdict(page, cards(marked(80).repeat(4)), {
          ...options,
          passes: 5,
        }),
      ),
    ]).toEqual([
      "/fixture: body > section#cards > svg: is a card-hero icon beyond the three Home admits, or off Home",
    ]);
  });

  test("refuse a fourth marked icon", async ({ page }) => {
    expect(await verdict(page, cards(marked(80).repeat(4)), options)).toEqual([
      "/fixture: body > section#cards > svg: is a card-hero icon beyond the three Home admits, or off Home",
    ]);
  });
});

test.describe("the home-contact pane's glows and fades", () => {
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

  test("admit the same two layers collected over several passes, as Home is once per carousel slide", async ({
    page,
  }) => {
    expect(
      await verdict(page, contact(twoGlows), {
        roots,
        homeRoute: true,
        passes: 5,
      }),
    ).toEqual([]);
  });

  test("refuse three distinct layers however many passes collect them", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      contact(
        `background: ${glow("20% 30%")}, ${glow("80% 70%")}, ${glow("50% 50%")}, #102030;`,
      ),
      { roots, homeRoute: true, passes: 5 },
    );
    expect(new Set(failures).size).toBe(3);
  });

  const fade = (direction = "", middle = "#a59cad") =>
    `linear-gradient(${direction}#f1e9e9 0%, ${middle} 50%, #102030 100%) top / 100% 80px no-repeat`;
  const band = (...layers: string[]) =>
    `background: ${layers.join(", ")}; background-color: #102030;`;

  test("admit two opaque vertical fades that end on the root's own colour beside the two glows", async ({
    page,
  }) => {
    expect(
      await verdict(
        page,
        contact(
          band(fade(), fade("to top, "), glow("20% 30%"), glow("80% 70%")),
        ),
        { roots, homeRoute: true, passes: 3 },
      ),
    ).toEqual([]);
  });

  for (const { name, layer } of [
    {
      name: "a linear-gradient() that does not end on the root's colour",
      layer: "linear-gradient(red, blue)",
    },
    {
      name: "a see-through fade",
      layer: "linear-gradient(rgb(241 233 233 / 50%), #102030)",
    },
    {
      name: "a sideways fade",
      layer: "linear-gradient(to right, #f1e9e9, #102030)",
    },
    {
      name: "a diagonal fade",
      layer: "linear-gradient(45deg, #f1e9e9, #102030)",
    },
    {
      name: "a fade with a transparent stop",
      layer: "linear-gradient(transparent, #102030)",
    },
    { name: "a conic-gradient()", layer: "conic-gradient(#f1e9e9, #102030)" },
  ])
    test(`refuse ${name} on that root`, async ({ page }) => {
      const failures = await verdict(
        page,
        contact(band(glow("20% 30%"), layer)),
        { roots, homeRoute: true },
      );
      expect(failures).toHaveLength(2);
    });

  test("refuse a third fade on that root", async ({ page }) => {
    const failures = await verdict(
      page,
      contact(band(fade(), fade("to top, "), fade("", "#8d879b"))),
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(3);
  });

  test("refuse the fades on a descendant of that root", async ({ page }) => {
    const failures = await verdict(
      page,
      contact(
        "",
        `<div style="width:300px;height:100px;${band(fade(), fade("to top, "))}"></div>`,
      ),
      { roots, homeRoute: true },
    );
    expect(failures).toHaveLength(2);
  });

  test("refuse the fades on the home-contact root off Home", async ({
    page,
  }) => {
    const failures = await verdict(
      page,
      contact(band(fade(), fade("to top, "))),
      { roots, homeRoute: false },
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
// llmlint: ignore-end[tests_mirror_real_usage]
