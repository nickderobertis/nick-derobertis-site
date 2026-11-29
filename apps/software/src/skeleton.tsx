// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Skeleton } from "@site/design-system";
import "./software.css";

/** The project grid's stand-in, busy until the projects arrive. */
export default function SoftwareSkeleton() {
  return (
    <Skeleton
      className="skeleton-software"
      label="Loading software"
      aria-busy="true"
    >
      <div className="skeleton-grid">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <i key={item} />
        ))}
      </div>
    </Skeleton>
  );
}
