// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { Skeleton } from "@site/design-system";
import "./contact.css";

export default function HomeContactSkeleton() {
  return (
    <Skeleton
      aria-busy="true"
      className="skeleton-contact"
      data-bleed="full"
      label="Loading contact options"
    >
      <b className="skeleton-contact-heading" />
      <div className="skeleton-links">
        <i />
        <i />
        <i />
      </div>
    </Skeleton>
  );
}
