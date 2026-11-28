import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { type OptimizedImage, ResponsiveImage } from "./responsive-image";

const banner: OptimizedImage = {
  width: 1920,
  height: 1281,
  src: "/remotes/research/banner-1920.jpg",
  sources: [
    {
      type: "image/avif",
      srcSet:
        "/remotes/research/banner-640.avif 640w, /remotes/research/banner-1920.avif 1920w",
    },
    {
      type: "image/webp",
      srcSet:
        "/remotes/research/banner-640.webp 640w, /remotes/research/banner-1920.webp 1920w",
    },
  ],
};

function renderedPicture(element: HTMLElement) {
  const picture = element.closest("picture");
  if (!picture) throw new Error("ResponsiveImage rendered no <picture>");
  return picture;
}

describe("ResponsiveImage", () => {
  test("offers AVIF before WebP, each at every width and the consumer's sizes, over the fallback", () => {
    render(
      <ResponsiveImage
        image={banner}
        alt="A wall of finance books"
        sizes="(min-width: 60rem) 50vw, 100vw"
        className="hero-image"
      />,
    );
    const image = screen.getByRole("img", { name: "A wall of finance books" });
    const picture = renderedPicture(image);
    expect(picture).toHaveClass("responsive-image", "hero-image");
    expect([...picture.children].map((child) => child.tagName)).toEqual([
      "SOURCE",
      "SOURCE",
      "IMG",
    ]);
    const sources = [...picture.querySelectorAll("source")].map((source) => ({
      type: source.getAttribute("type"),
      srcset: source.getAttribute("srcset"),
      sizes: source.getAttribute("sizes"),
    }));
    expect(sources).toEqual([
      {
        type: "image/avif",
        srcset: banner.sources[0]?.srcSet,
        sizes: "(min-width: 60rem) 50vw, 100vw",
      },
      {
        type: "image/webp",
        srcset: banner.sources[1]?.srcSet,
        sizes: "(min-width: 60rem) 50vw, 100vw",
      },
    ]);
    expect(image).toHaveAttribute("src", banner.src);
    expect(image).toHaveAttribute("width", "1920");
    expect(image).toHaveAttribute("height", "1281");
    expect(image).toHaveAttribute("sizes", "(min-width: 60rem) 50vw, 100vw");
    expect(image).toHaveAttribute("decoding", "async");
  });

  test("loads lazily at the browser's default priority unless told otherwise", () => {
    render(<ResponsiveImage image={banner} alt="Banner" sizes="100vw" />);
    const image = screen.getByRole("img", { name: "Banner" });
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).not.toHaveAttribute("fetchpriority");
  });

  test("fetches a priority image eagerly and at high priority", () => {
    render(
      <ResponsiveImage image={banner} alt="Banner" sizes="100vw" priority />,
    );
    const image = screen.getByRole("img", { name: "Banner" });
    expect(image).toHaveAttribute("loading", "eager");
    expect(image).toHaveAttribute("fetchpriority", "high");
  });

  test("renders a decorative image with an empty alt, out of the accessibility tree", () => {
    render(<ResponsiveImage image={banner} alt="" sizes="100vw" />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    const image = screen.getByRole("presentation");
    expect(image).toHaveAttribute("alt", "");
  });

  test("renders an SVG, which has no modern sources, as the <img> alone", () => {
    render(
      <ResponsiveImage
        image={{ width: 294, height: 339, src: "/logo.svg", sources: [] }}
        alt="Site logo"
        sizes="4rem"
      />,
    );
    const image = screen.getByRole("img", { name: "Site logo" });
    expect(renderedPicture(image).querySelectorAll("source")).toHaveLength(0);
    expect(image).toHaveAttribute("src", "/logo.svg");
  });
});
