import { type RefObject, useState } from "react";
import { downloadPng, PNG_NAME } from "./chart-export";

/**
 * The toolbar's PNG download and the notice that reports it: `take` saves the
 * chart, and `notice` says it is being taken, that it was saved, or that it
 * could not be, as the live toolbar's notices do.
 */
export function useSnapshot(chart: RefObject<SVGSVGElement | null>) {
  // Indexed rather than destructured: the build targets browsers that need
  // array destructuring compiled to a helper, which would grow the chunk.
  const noticeState = useState("");
  const setNotice = noticeState[1];

  function take() {
    setNotice("Taking snapshot…");
    // The download button is drawn beside the chart, so the chart is mounted
    // whenever it can be pressed.
    downloadPng(chart.current as SVGSVGElement).then(
      () => setNotice(`Snapshot saved as ${PNG_NAME}`),
      () => setNotice("The snapshot could not be taken"),
    );
  }

  return { notice: noticeState[0], take };
}
