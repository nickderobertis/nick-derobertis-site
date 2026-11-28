import { createElement, type JSX } from "react";
import { classNames } from "./class-names";

/**
 * One image as `just optimize-images` generated it: the module each owner's
 * `src/assets/optimized/<name>.ts` default-exports. `width` and `height` are
 * the largest derivative's pixels, so the aspect ratio they give the `<img>`
 * reserves its box before any byte arrives.
 */
export interface OptimizedImage {
  width: number;
  height: number;
  /** The fallback URL, in the original's format. */
  src: string;
  /** AVIF first, then WebP; empty for an SVG. */
  sources: ReadonlyArray<{ type: "image/avif" | "image/webp"; srcSet: string }>;
}

export interface ResponsiveImageProps {
  image: OptimizedImage;
  /** What the image shows; `""` only for a decorative image. */
  alt: string;
  /** How wide the consumer displays it, for example `"100vw"`. */
  sizes: string;
  /** Fetch it first and at once: for the one image a route opens on. */
  priority?: boolean;
  className?: string;
}

/**
 * The one way a remote renders an image. Each `<source>` repeats `sizes`,
 * because a browser reads a source's own `sizes` and would otherwise assume
 * `100vw` and fetch a wider derivative than the slot shows.
 */
export function ResponsiveImage({
  image,
  alt,
  sizes,
  priority = false,
  className,
}: ResponsiveImageProps): JSX.Element {
  // createElement, as every primitive here is written: JSX would pull the
  // automatic runtime into the design system's share, which every remote's
  // eager entry carries.
  return createElement(
    "picture",
    { className: classNames("responsive-image", className) },
    ...image.sources.map(({ type, srcSet }) =>
      createElement("source", { key: type, type, srcSet, sizes }),
    ),
    createElement("img", {
      src: image.src,
      width: image.width,
      height: image.height,
      alt,
      sizes,
      decoding: "async",
      loading: priority ? "eager" : "lazy",
      fetchPriority: priority ? "high" : undefined,
    }),
  );
}
