// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Skeleton } from "@site/design-system";
import "./courses.css";

/** The course panes' stand-in, busy until the courses arrive. */
export default function CoursesSkeleton() {
  return (
    <Skeleton
      className="skeleton-courses"
      label="Loading courses"
      aria-busy="true"
    >
      <div className="skeleton-list">
        <i />
        <i />
      </div>
    </Skeleton>
  );
}
