import { siteBase } from "@site/data-access-core/site";
import { homeContent, readPaneState } from "@site/data-access-home";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import {
  ActionLink,
  PageShell,
  ResponsiveImage,
  SectionHeading,
} from "@site/design-system";
import portrait from "./assets/optimized/nick-derobertis";
import Skeleton from "./skeleton";
import { StoryState } from "./story-state";
import "./story.css";

export default function HomeStoryPage() {
  const state = readPaneState(
    typeof window === "undefined" ? "" : window.location.search,
  );
  if (state === "loading") return <Skeleton />;
  if (state !== "happy") return <StoryState name={state} />;
  return (
    <PageShell className="story-pane" contained aria-labelledby="story-title">
      <ResponsiveImage
        className="story-portrait"
        image={portrait}
        alt={homeContent.story.portraitAlt}
        sizes="(max-width: 760px) calc(100vw - 2.5rem), 600px"
      />
      <div className="story-copy">
        <SectionHeading
          title={homeContent.story.title}
          titleId="story-title"
          description={homeContent.story.description}
        />
        <ActionLink href={`${siteBase}${homeContent.story.link}`}>
          {homeContent.story.linkLabel}
        </ActionLink>
      </div>
    </PageShell>
  );
}
