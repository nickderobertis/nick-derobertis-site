export type CoursesStateName = "empty" | "error";

const copy: Record<CoursesStateName, { heading: string; detail: string }> = {
  empty: {
    heading: "No courses to show",
    detail: "Course information will appear here when it is available.",
  },
  error: {
    heading: "Courses are unavailable",
    detail: "Please try again later.",
  },
};

/**
 * What the route shows under its banner instead of the courses. Courses that
 * could not be loaded interrupt what the visitor came for, so that is an alert;
 * none to show yet is only a status.
 */
export function CoursesState({ state }: { state: CoursesStateName }) {
  const { heading, detail } = copy[state];
  return (
    <div
      className="courses-state"
      role={state === "error" ? "alert" : "status"}
    >
      <h2>{heading}</h2>
      <p>{detail}</p>
    </div>
  );
}
