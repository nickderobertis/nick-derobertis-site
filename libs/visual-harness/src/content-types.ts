import { imageContentTypes } from "@site/e2e-fixtures";

/**
 * What a capture serves each file as. Every image type the optimization
 * pipeline writes is among them: a JPEG original or derivative served as
 * `application/octet-stream` would not be decoded as an image at all.
 */
export const captureContentTypes: Readonly<Record<string, string>> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ...imageContentTypes,
};
