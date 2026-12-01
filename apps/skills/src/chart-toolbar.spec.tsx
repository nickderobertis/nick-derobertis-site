import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import * as exporter from "./chart-export";
import { ChartToolbar } from "./chart-toolbar";

afterEach(() => {
  vi.restoreAllMocks();
});

function toolbar(onToggleHover = vi.fn(), hoverOn = true) {
  const chart = createRef<SVGSVGElement>();
  render(
    <>
      <svg ref={chart} aria-hidden="true" />
      <ChartToolbar
        chart={chart}
        hoverOn={hoverOn}
        onToggleHover={onToggleHover}
      />
    </>,
  );
  return chart;
}

test("reports a download as it is taken and once it is saved", async () => {
  // The download itself is chart-export.spec.ts's subject; here it only
  // resolves, as a browser's does.
  const download = vi.spyOn(exporter, "downloadPng").mockResolvedValue();
  const chart = toolbar();

  fireEvent.click(
    screen.getByRole("button", { name: "Download plot as a png" }),
  );

  expect(download).toHaveBeenCalledWith(chart.current);
  const notice = screen.getByText("Taking snapshot…");
  expect(notice).toHaveAttribute("aria-live", "polite");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(
    await screen.findByText(`Snapshot saved as ${exporter.PNG_NAME}`),
  ).toBeInTheDocument();
});

test("says so when the snapshot could not be taken", async () => {
  vi.spyOn(exporter, "downloadPng").mockRejectedValue(new Error("no"));
  toolbar();

  fireEvent.click(
    screen.getByRole("button", { name: "Download plot as a png" }),
  );

  expect(
    await screen.findByText("The snapshot could not be taken"),
  ).toBeInTheDocument();
});

test("toggles the hover label, saying whether it is on", () => {
  const onToggleHover = vi.fn();
  toolbar(onToggleHover, false);
  const toggle = screen.getByRole("button", {
    name: "Show closest data on hover",
  });

  expect(toggle).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(toggle);
  expect(onToggleHover).toHaveBeenCalledOnce();
});
