import type { Course } from "@site/data-access-core";
import { courses as committedCourses } from "@site/data-access-courses";
import { CoursePane } from "./course-pane";
import { CoursesState } from "./courses-state";

/**
 * The course panes. They are the route's data, so they arrive in their own
 * chunk with the CV slice; a host passes the courses it already resolved, and
 * the standalone remote reads the committed slice.
 */
export default function CourseCollection({
  courses = committedCourses,
}: {
  courses?: readonly Course[];
}) {
  if (courses.length === 0) return <CoursesState state="empty" />;
  return (
    <section className="course-list" aria-label="Course list">
      {courses.map((course, index) => (
        <CoursePane course={course} dark={index % 2 === 1} key={course.id} />
      ))}
    </section>
  );
}
