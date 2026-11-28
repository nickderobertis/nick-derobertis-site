import type { JSX } from "react";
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
  return (
    <picture className={classNames("responsive-image", className)}>
      {image.sources.map((source) => (
        <source
          key={source.type}
          type={source.type}
          srcSet={source.srcSet}
          sizes={sizes}
        />
      ))}
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={alt}
        sizes={sizes}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
      />
    </picture>
  );
}
