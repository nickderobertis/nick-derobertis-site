import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  closeOnSignals,
  createSiteServer,
  type SiteServerOptions,
} from "./site-server.ts";

// The server every browser journey and every visual capture is served through,
// driven here over real HTTP against a real artifact tree on disk.

const base = "/nick-derobertis-site";
const lazyAssetLatencyMs = 250;
const holdRemoteCodeMs = 700;
const servers: Server[] = [];
const roots: string[] = [];

async function artifact() {
  const root = await mkdtemp(join(tmpdir(), "site-server-"));
  roots.push(root);
  await mkdir(join(root, "bio"), { recursive: true });
  await mkdir(join(root, "remotes/bio"), { recursive: true });
  await mkdir(join(root, "remotes/awards"), { recursive: true });
  await mkdir(join(root, "cv-data/domains"), { recursive: true });
  await Promise.all([
    writeFile(join(root, "remotes/awards/pane.ghi789.js"), "//lazy\n"),
    writeFile(join(root, "index.html"), "<h1>home document</h1>"),
    writeFile(join(root, "404.html"), "<h1>recovery document</h1>"),
    writeFile(join(root, "bio/index.html"), "<h1>bio route</h1>"),
    writeFile(join(root, "remotes/bio/index.html"), "<h1>bio remote</h1>"),
    writeFile(join(root, "remotes/bio/main.abc123.js"), "//eager\n"),
    writeFile(join(root, "remotes/bio/pane.def456.js"), "//lazy\n"),
    writeFile(
      join(root, "cv-data/domains/research.json"),
      JSON.stringify({ projects: [{ title: "published research" }] }),
    ),
    writeFile(join(root, "cv-data/domains/awards.json"), JSON.stringify([1])),
  ]);
  return root;
}

async function serve(options: Omit<SiteServerOptions, "base">) {
  const server = createSiteServer({ base, ...options });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("the site server did not report a listening port");
  return `http://127.0.0.1:${address.port}`;
}

/**
 * Fetches a path to completion and records when it settled relative to the
 * others in `order`, so a test tells a delayed response from an undelayed one
 * by which arrived first rather than by how long either took.
 */
async function settle(order: string[], label: string, url: string) {
  const response = await fetch(url);
  await response.text();
  order.push(label);
  return response;
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
          server.closeAllConnections();
        }),
    ),
  );
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { force: true, recursive: true })),
  );
});

describe("the Pages-base site server", () => {
  it("serves a route document and its directory index beneath the base path", async () => {
    const root = await artifact();
    const origin = await serve({ root, notFound: { file: "404.html" } });

    const home = await fetch(`${origin}${base}/`);
    const route = await fetch(`${origin}${base}/bio`);

    expect(home.headers.get("content-type")).toBe("text/html");
    expect(await home.text()).toContain("home document");
    expect(await route.text()).toContain("bio route");
  });

  it("answers an unknown path with the recovery document", async () => {
    const root = await artifact();
    const origin = await serve({ root, notFound: { file: "404.html" } });

    const missing = await fetch(`${origin}${base}/no-such-route`);

    expect(missing.headers.get("content-type")).toBe("text/html");
    expect(await missing.text()).toContain("recovery document");
  });

  it("refuses a path that climbs out of the served root", async () => {
    const root = await artifact();
    const origin = await serve({
      root,
      route: () => ({ root: join(root, "remotes/bio"), relative: "../../.." }),
    });

    const escaped = await fetch(`${origin}${base}/remotes/bio/anything`);

    expect(escaped.status).toBe(404);
    expect(await escaped.text()).toBe("Not found");
  });

  it("holds a remote's lazy chunk without delaying its eager entry", async () => {
    const root = await artifact();
    const origin = await serve({ root, lazyAssetLatencyMs });

    const order: string[] = [];
    const [lazy] = await Promise.all([
      settle(order, "lazy", `${origin}${base}/remotes/bio/pane.def456.js`),
      settle(order, "eager", `${origin}${base}/remotes/bio/main.abc123.js`),
    ]);

    expect(lazy.headers.get("content-type")).toBe("text/javascript");
    expect(order).toEqual(["eager", "lazy"]);
  });

  it("holds the page code of the remote a document named, and no other", async () => {
    const root = await artifact();
    const origin = await serve({ root, holdRemoteCodeMs, lazyAssetLatencyMs });

    await fetch(`${origin}${base}/bio?hold-remote-code=awards`);
    const order: string[] = [];
    const [held, other] = await Promise.all([
      settle(order, "held", `${origin}${base}/remotes/awards/pane.ghi789.js`),
      settle(order, "other", `${origin}${base}/remotes/bio/pane.def456.js`),
    ]);

    expect(held.headers.get("x-e2e-held-remote-code")).toBe("awards");
    expect(other.headers.get("x-e2e-held-remote-code")).toBeNull();
    expect(order).toEqual(["other", "held"]);
  });

  it("ends a page-code hold at the next document and refuses an unnamed one", async () => {
    const root = await artifact();
    const origin = await serve({ root, holdRemoteCodeMs });

    await fetch(`${origin}${base}/bio?hold-remote-code=awards`);
    await fetch(`${origin}${base}/`);
    const released = await fetch(
      `${origin}${base}/remotes/awards/pane.ghi789.js`,
    );
    const unusable = await fetch(`${origin}${base}/bio?hold-remote-code=../..`);

    // The server picks a response's hold from the same decision that names it
    // in this header, so its absence is the observable proof the hold ended.
    expect(released.headers.get("x-e2e-held-remote-code")).toBeNull();
    expect(unusable.status).toBe(400);
    expect(await unusable.text()).toBe("Unsupported e2e remote-code hold");
  });

  it("routes each remote to its own document root and refuses an unknown one", async () => {
    const root = await artifact();
    const remotes = new Map([["bio", join(root, "remotes/bio")]]);
    const origin = await serve({
      root,
      route: (url) => {
        const match = new RegExp(`^${base}/remotes/([a-z-]+)/(.*)$`).exec(
          url.pathname,
        );
        if (!match) return undefined;
        const [, name = "", relative = ""] = match;
        const remoteRoot = remotes.get(name);
        return remoteRoot
          ? { root: remoteRoot, relative: relative || "index.html" }
          : { status: 400, body: "Unknown visual project" };
      },
    });

    const known = await fetch(`${origin}${base}/remotes/bio/`);
    const unknown = await fetch(`${origin}${base}/remotes/absent/`);

    expect(await known.text()).toContain("bio remote");
    expect(unknown.status).toBe(400);
    expect(await unknown.text()).toBe("Unknown visual project");
  });

  it("steers the CV-data domains through every journey scenario", async () => {
    const root = await artifact();
    const origin = await serve({ root, dataLoadingMs: 120 });
    const domain = `${origin}${base}/cv-data/domains/research.json`;

    const happy = await fetch(domain);
    const empty = await fetch(`${domain}?scenario=empty`);
    const failed = await fetch(`${domain}?scenario=error`);
    const unsupported = await fetch(`${domain}?scenario=nonsense`);
    const started = process.hrtime.bigint();
    const loading = await fetch(`${domain}?scenario=loading`);
    const loadingMs = Number(process.hrtime.bigint() - started) / 1e6;

    expect(await happy.json()).toEqual({
      projects: [{ title: "published research" }],
    });
    expect(await empty.json()).toEqual({ projects: [] });
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ error: "research unavailable" });
    expect(unsupported.status).toBe(400);
    expect(loadingMs).toBeGreaterThanOrEqual(120);
    expect(await loading.json()).toEqual({
      projects: [{ title: "published research" }],
    });
  });

  it("serves a path outside the base and one whose type it does not know", async () => {
    const root = await artifact();
    await writeFile(join(root, "manifest.webmanifest"), "{}");
    const origin = await serve({ root });

    // Screenshot capture and the visual host both request assets above the
    // Pages base, which are resolved against the served root as they are.
    const outside = await fetch(`${origin}/index.html`);
    const unknownType = await fetch(`${origin}${base}/manifest.webmanifest`);

    expect(await outside.text()).toContain("home document");
    expect(unknownType.headers.get("content-type")).toBe(
      "application/octet-stream",
    );
  });

  it("serves every image type the optimization pipeline writes as that image type", async () => {
    const root = await artifact();
    const images = {
      "banner-640.avif": "image/avif",
      "banner-640.webp": "image/webp",
      "banner-1920.jpg": "image/jpeg",
      "portrait.jpeg": "image/jpeg",
      "cover-1920.png": "image/png",
      "logo.svg": "image/svg+xml",
    };
    await Promise.all(
      Object.keys(images).map((file) =>
        writeFile(join(root, "remotes/bio", file), "bytes"),
      ),
    );
    const origin = await serve({ root });

    const served = await Promise.all(
      Object.keys(images).map(async (file) => [
        file,
        (await fetch(`${origin}${base}/remotes/bio/${file}`)).headers.get(
          "content-type",
        ),
      ]),
    );
    expect(Object.fromEntries(served)).toEqual(images);
  });

  it("empties a list domain as a list rather than as research's envelope", async () => {
    const root = await artifact();
    const origin = await serve({ root });

    const empty = await fetch(
      `${origin}${base}/cv-data/domains/awards.json?scenario=empty`,
    );

    expect(await empty.json()).toEqual([]);
  });

  it("answers the schema-invalid scenario with a 200 the CV schema rejects", async () => {
    const root = await artifact();
    const origin = await serve({ root });

    const awards = await fetch(
      `${origin}${base}/cv-data/domains/awards.json?scenario=schema-invalid`,
    );
    const research = await fetch(
      `${origin}${base}/cv-data/domains/research.json?scenario=schema-invalid`,
    );

    expect(awards.status).toBe(200);
    expect(await awards.json()).toEqual([{ id: 42 }]);
    expect(research.status).toBe(200);
    expect(await research.json()).toEqual({ projects: [{ id: 42 }] });
  });

  it("reports a domain whose fixture the artifact does not carry", async () => {
    const root = await artifact();
    await rm(join(root, "cv-data/domains/awards.json"));
    const origin = await serve({ root });

    const missing = await fetch(`${origin}${base}/cv-data/domains/awards.json`);

    expect(missing.status).toBe(500);
    expect(await missing.json()).toEqual({
      error: "awards fixture unavailable",
    });
  });
});

describe("returning the port to a supervising runner", () => {
  // A runner that sends SIGTERM and immediately starts the next capture gets
  // EADDRINUSE if the server outlives the signal, so each case sends a real
  // signal to this process rather than calling close or synthesizing the event.
  // SIGUSR2 stands in for SIGTERM because the test process has to survive it.
  const signal: NodeJS.Signals = "SIGUSR2";

  /** Takes the server just started out of the shared teardown's hands. */
  function ownedServer() {
    const server = servers.pop();
    if (!server) throw new Error("no site server was started");
    return server;
  }

  afterEach(() => {
    process.removeAllListeners(signal);
  });

  it("stops serving on the signal and stays quiet when it arrives twice", async () => {
    const root = await artifact();
    const origin = await serve({ root });
    const server = ownedServer();
    const closeErrors: Error[] = [];
    closeOnSignals(server, [signal], (error) => closeErrors.push(error));

    expect((await fetch(`${origin}${base}/`)).ok).toBe(true);
    process.kill(process.pid, signal);
    process.kill(process.pid, signal);
    await new Promise((resolve) => setTimeout(resolve, 100));

    await expect(fetch(`${origin}${base}/`)).rejects.toThrow();
    expect(closeErrors).toEqual([]);
  });

  it("reports a close the caller has to act on", async () => {
    const root = await artifact();
    await serve({ root });
    const server = ownedServer();
    const closeErrors: Error[] = [];
    closeOnSignals(server, [signal], (error) => closeErrors.push(error));
    await new Promise<void>((resolve) => server.close(() => resolve()));

    process.kill(process.pid, signal);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(closeErrors.map((error) => error.message)).toEqual([
      "Server is not running.",
    ]);
  });
});
