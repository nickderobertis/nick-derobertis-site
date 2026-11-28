import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSiteServer } from "@site/e2e-fixtures";
import { afterAll, beforeAll, expect, test } from "vitest";
import { captureContentTypes } from "./content-types.ts";

// The capture host serves through the shared site server with these types, so
// they are driven here over real HTTP against files on disk, as a capture is.
const base = "/nick-derobertis-site";
let root: string;
let origin: string;
let server: Server;

const files = {
  "banner-1920.jpg": "image/jpeg",
  "portrait.jpeg": "image/jpeg",
  "banner-640.webp": "image/webp",
  "banner-640.avif": "image/avif",
  "cover-1920.png": "image/png",
  "laurel.svg": "image/svg+xml",
  "main.js": "text/javascript; charset=utf-8",
};

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "capture-content-types-"));
  await Promise.all(
    Object.keys(files).map((file) => writeFile(join(root, file), "bytes")),
  );
  server = createSiteServer({
    base,
    root,
    contentTypes: captureContentTypes,
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("the capture server did not report a listening port");
  origin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true, force: true });
});

test("a capture serves JPEG, WebP and AVIF as images, and PNG, SVG and scripts as before", async () => {
  const served = await Promise.all(
    Object.keys(files).map(async (file) => {
      const response = await fetch(`${origin}${base}/${file}`);
      expect(response.status).toBe(200);
      return [file, response.headers.get("content-type")];
    }),
  );
  expect(Object.fromEntries(served)).toEqual(files);
});
