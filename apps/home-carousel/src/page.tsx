import { siteBase } from "@site/data-access-core/site";
import { homeContent, readPaneState } from "@site/data-access-home";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { ActionLink, PageShell, ResponsiveImage } from "@site/design-system";
import { banners } from "./banners";
import { CarouselState } from "./carousel-state";
import Skeleton from "./skeleton";
import { useCarousel } from "./use-carousel";
import "./carousel.css";

export default function HomeCarouselPage() {
  const state = readPaneState(
    typeof window === "undefined" ? "" : window.location.search,
  );
  const { active, move } = useCarousel(
    homeContent.carousel.length,
    state === "happy",
  );
  if (state === "loading") return <Skeleton />;
  if (state !== "happy") return <CarouselState name={state} />;
  /* v8 ignore next -- useCarousel only ever writes `active` modulo the story count, so it always names one of them; the fallback restores the type that indexing by a number drops. */
  const slide = homeContent.carousel[active] ?? homeContent.carousel[0];
  return (
    <PageShell
      className="home-carousel"
      aria-roledescription="carousel"
      aria-label="Featured work"
    >
      {/* Every banner is in the markup so the rotation never waits on a
          render, but only the shown one is displayed, so a lazy banner is
          fetched when its slide comes up rather than with the first. */}
      {homeContent.carousel.map((story, index) => (
        <div
          className="carousel-banner"
          hidden={index !== active}
          key={story.image}
        >
          <ResponsiveImage
            image={banners[story.image]}
            alt={story.alt}
            sizes="100vw"
            priority={index === 0}
          />
        </div>
      ))}
      <div className="carousel-scrim">
        <button
          className="carousel-control previous"
          type="button"
          aria-label="Previous featured story"
          onClick={() => move(-1)}
        >
          ‹
        </button>
        <div className="carousel-copy" aria-live="polite">
          <h1>{slide.title}</h1>
          <p>{slide.description}</p>
          <ActionLink href={`${siteBase}${slide.link}`}>
            {slide.linkLabel}
          </ActionLink>
        </div>
        <button
          className="carousel-control next"
          type="button"
          aria-label="Next featured story"
          onClick={() => move(1)}
        >
          ›
        </button>
        <span className="carousel-position">
          Story {active + 1} of {homeContent.carousel.length}
        </span>
      </div>
    </PageShell>
  );
}
