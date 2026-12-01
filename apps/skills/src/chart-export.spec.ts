import { afterEach, expect, test, vi } from "vitest";
import { chartPng, downloadPng, PNG_NAME, standaloneSvg } from "./chart-export";
import { must } from "./must";

// jsdom neither decodes images nor draws on a canvas, so these stand in for
// the browser's own; apps/skills/e2e/chart-interactions.spec.ts downloads the
// real PNG in a real browser.

function chart() {
  document.body.innerHTML = `<svg viewBox="0 0 500 500"><path d="M0 0" fill="#267bb5"/><path data-export="skip" d="M1 1"/><text fill="#fff">Python</text></svg>`;
  return must(document.querySelector("svg"), "the chart");
}

/** A stand-in Image that loads, or fails to, as soon as it is given a source. */
function images(outcome: "load" | "error") {
  const sources: string[] = [];
  class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      sources.push(value);
      queueMicrotask(() =>
        (outcome === "load" ? this.onload : this.onerror)?.(),
      );
    }
  }
  vi.stubGlobal("Image", FakeImage);
  return sources;
}

/** A stand-in 2D canvas, recording what is drawn, that encodes to `blob`. */
function canvas(blob: Blob | null, context = true) {
  const drawn: string[] = [];
  const original = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation(
    (name: string, options?: ElementCreationOptions) => {
      const element = original(name, options);
      if (name === "canvas") {
        Object.assign(element, {
          getContext: () =>
            context
              ? {
                  fillRect: () => drawn.push("ground"),
                  drawImage: () => drawn.push("chart"),
                }
              : null,
          toBlob: (done: (value: Blob | null) => void) => done(blob),
        });
      }
      return element;
    },
  );
  return drawn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("serialises the chart as a standalone document, without the focus ring", () => {
  const svg = chart();
  const source = standaloneSvg(svg);

  expect(source).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(source).toContain('width="1000"');
  expect(source).toContain(">Python</text>");
  expect(source).not.toContain("data-export");
  // The page's own chart is untouched.
  expect(svg.querySelector("[data-export]")).not.toBeNull();
});

test("draws the chart on a white ground and encodes it as a PNG", async () => {
  const sources = images("load");
  const png = new Blob(["png"], { type: "image/png" });
  const drawn = canvas(png);

  await expect(chartPng(chart())).resolves.toBe(png);
  expect(sources[0]).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  expect(drawn).toEqual(["ground", "chart"]);
});

test("refuses when the chart cannot be decoded, drawn or encoded", async () => {
  images("error");
  await expect(chartPng(chart())).rejects.toThrow("could not be drawn");

  images("load");
  canvas(null, false);
  await expect(chartPng(chart())).rejects.toThrow("could not be drawn");

  vi.restoreAllMocks();
  canvas(null);
  await expect(chartPng(chart())).rejects.toThrow("could not be drawn");
});

test("saves the PNG through a download named for the chart", async () => {
  vi.useFakeTimers();
  images("load");
  canvas(new Blob(["png"], { type: "image/png" }));
  const created = vi.fn(() => "blob:chart");
  const revoked = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: created, revokeObjectURL: revoked });
  const clicks: HTMLAnchorElement[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicks.push(this);
  });

  await downloadPng(chart());

  expect(clicks[0]?.download).toBe(PNG_NAME);
  expect(clicks[0]?.getAttribute("href")).toBe("blob:chart");
  vi.runAllTimers();
  expect(revoked).toHaveBeenCalledWith("blob:chart");
  vi.useRealTimers();
});
