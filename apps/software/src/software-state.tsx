export type SoftwareStateName = "empty" | "error";

const copy: Record<SoftwareStateName, { heading: string; detail: string }> = {
  empty: {
    heading: "No software projects to show",
    detail: "New open-source work will appear here.",
  },
  error: {
    heading: "Software projects are unavailable",
    detail: "Please try again later.",
  },
};

/**
 * What the route shows under its banner instead of the projects. A portfolio
 * that could not be loaded interrupts what the visitor came for, so it is an
 * alert; one with nothing in it yet is only a status.
 */
export function SoftwareState({ state }: { state: SoftwareStateName }) {
  const { heading, detail } = copy[state];
  return (
    <div
      className="software-state"
      role={state === "error" ? "alert" : "status"}
    >
      <h2>{heading}</h2>
      <p>{detail}</p>
    </div>
  );
}
