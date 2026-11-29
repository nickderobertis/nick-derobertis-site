// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Skeleton } from "@site/design-system";
import "./bio.css";

/** The biography's stand-in, busy until the story arrives. */
export default function BioSkeleton() {
  return (
    <Skeleton
      className="skeleton-bio"
      label="Loading biography"
      aria-busy="true"
    >
      <b />
      <i />
      <i />
      <i />
      <i />
    </Skeleton>
  );
}
