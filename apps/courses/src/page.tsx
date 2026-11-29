import type { Course } from "@site/data-access-core";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { PageShell } from "@site/design-system";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The entry initializes this shared library asynchronously at startup; the page module that reads its content chunk through it is only ever loaded after that.
import { type CoursesPageProps, settledImport } from "@site/route-state";
import { Suspense, use } from "react";
import "./courses.css";
import { CoursesHero } from "./courses-hero";
import { CoursesState } from "./courses-state";
import Skeleton from "./skeleton";
import { useCoursesPage } from "./use-courses-page";

// The course panes and the CV data they render are their own chunk, requested
// the moment this page's module is: a hover that preloads the route therefore
// warms them too, and a slow arrival shows the skeleton beneath the banner
// instead of holding the whole route back.
const content = settledImport(
  import(/* webpackChunkName: "courses-content" */ "./course-collection"),
);

function Courses({ courses }: { courses?: readonly Course[] }) {
  const { default: CourseCollection } = use(content);
  return <CourseCollection courses={courses} />;
}

export default function CoursesPage({
  initialView,
  courses,
}: CoursesPageProps<Course[]>) {
  const view = useCoursesPage(initialView);
  return (
    // llmlint: ignore[changed_behavior_has_e2e] courses/e2e/courses.spec.ts drives this page's happy, empty, loading, and error scenarios through both standalone and host-composed URLs, and its route journeys hold the courses chunk unresolved through both.
    <PageShell
      as="article"
      className="courses-page"
      aria-labelledby="courses-heading"
    >
      <CoursesHero />
      {view === "loading" ? (
        <Skeleton />
      ) : view === "error" || view === "empty" ? (
        <CoursesState state={view} />
      ) : (
        <Suspense fallback={<Skeleton />}>
          <Courses courses={courses} />
        </Suspense>
      )}
    </PageShell>
  );
}
