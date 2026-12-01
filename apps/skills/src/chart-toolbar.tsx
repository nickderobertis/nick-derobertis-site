import { type RefObject, useState } from "react";
import { downloadPng, PNG_NAME } from "./chart-export";

/**
 * The live chart's toolbar, kept to the two tools it offers a visitor: saving
 * the chart as a PNG, and turning the hover label off and back on. Both are
 * real buttons, and the toggle says whether it is pressed; the line beside
 * them reports a download as the live toolbar's notices do.
 */
export function ChartToolbar({
  chart,
  hoverOn,
  onToggleHover,
}: {
  chart: RefObject<SVGSVGElement | null>;
  hoverOn: boolean;
  onToggleHover: () => void;
}) {
  const noticeState = useState("");
  const setNotice = noticeState[1];
  return (
    <div className="chart-toolbar">
      <button
        type="button"
        onClick={() => {
          setNotice("Taking snapshot…");
          // The button is drawn beside the chart, so the chart is mounted
          // whenever it can be pressed.
          downloadPng(chart.current as SVGSVGElement).then(
            () => setNotice(`Snapshot saved as ${PNG_NAME}`),
            () => setNotice("The snapshot could not be taken"),
          );
        }}
      >
        Download plot as a png
      </button>
      <button type="button" aria-pressed={hoverOn} onClick={onToggleHover}>
        Show closest data on hover
      </button>
      {/* A polite live region rather than a status: the pane's status is its
          loading state, which Home and the shell count by that role. */}
      <span className="chart-notice" aria-live="polite">
        {noticeState[0]}
      </span>
    </div>
  );
}
