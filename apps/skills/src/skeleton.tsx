// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Skeleton } from "@site/design-system";
import "./skills.css";

export default function SkillsSkeleton() {
  return (
    <Skeleton
      aria-busy="true"
      className="skeleton-skills"
      label="Loading skills"
    >
      <div className="skeleton-heading" />
      <div className="skeleton-circle" />
      <div className="skeleton-controls">
        <i />
        <i />
      </div>
    </Skeleton>
  );
}
