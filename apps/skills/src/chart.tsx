import type { SkillTree } from "@site/data-access-skills";
import { useId, useRef, useState } from "react";
import { ChartControls } from "./chart-controls";
import { arc } from "./chart-geometry";
import {
  type Arc,
  anchorOf,
  keyOf,
  placeLabel,
  type Segment,
  splitFor,
  tween,
} from "./chart-layout";
import { ChartSegments } from "./chart-segments";
import { ChartToolbar } from "./chart-toolbar";
import { SkillDetails } from "./skill-details";
import { useChartModel } from "./use-chart-model";

/** A segment's name, written along it at the size that fits, or nothing when none does. */
function SegmentLabel({ item }: { item: Segment }) {
  const place = placeLabel(item);
  if (!place) return null;
  return (
    <text
      x={place.x}
      y={place.y}
      transform={`rotate(${place.rotate} ${place.x} ${place.y})`}
      fontSize={place.size}
      textLength={place.length}
      lengthAdjust="spacingAndGlyphs"
      textAnchor="middle"
      dominantBaseline="central"
      fill={item.ink}
      className="segment-label"
    >
      {item.node.title}
    </text>
  );
}

/**
 * The sunburst. At the top level the inner ring is the tree's categories and
 * the outer ring the skills one level inside each; clicking or tapping a
 * segment with children zooms into it, so it fills the centre with its own
 * children around it, and clicking the centre zooms back out one level. Each
 * zoom is animated unless the visitor asked for reduced motion. Each segment's
 * name is written on it wherever it fits, and the label for the segment under
 * the pointer, under the keyboard, or last tapped is drawn beside it.
 */
export function Chart({ tree }: { tree: SkillTree }) {
  const model = useChartModel(tree);
  const svg = useRef<SVGSVGElement>(null);
  const pointer = useRef("mouse");
  const ringState = useState<string | null>(null);
  const instructionId = useId();
  const zoom = model.zoom;
  const toSplit = splitFor(model.path);
  const viewKey = keyOf(model.path);
  const ring = zoom
    ? null
    : (model.segments.find((item) => item.key === ringState[0]) ?? null);
  const shown = model.shown;

  function geometry(item: Segment): Arc {
    return zoom
      ? tween(item, zoom.from, zoom.fromSplit, toSplit, zoom.progress)
      : [item.start, item.end, item.inner, item.outer];
  }

  function draw(item: Segment) {
    const at = geometry(item);
    return arc(at[2], at[3], at[0], at[1]);
  }

  return (
    <div className="chart-wrap">
      <ChartToolbar
        chart={svg}
        hoverOn={model.hoverOn}
        onToggleHover={model.toggleHover}
      />
      <svg
        ref={svg}
        className="skills-chart"
        viewBox="0 0 500 500"
        // Marks this inline SVG as a data chart, which the shell's
        // image-provenance journey admits as drawn data, not imagery.
        data-graphic="chart"
        role="img"
        aria-label="Skills sunburst chart"
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
      >
        {model.segments.map((item) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: the drawn chart is one image to assistive technology; every segment's keyboard and screen-reader route is its button in ChartSegments below.
          <g
            key={item.key}
            className={
              item.centre ? "skill-sector centre-sector" : "skill-sector"
            }
            onPointerEnter={(event) => {
              if (event.pointerType !== "touch") model.setHovered(item.key);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== "touch") model.setHovered(null);
            }}
            onClick={() => model.activate(item, pointer.current === "touch")}
          >
            <path d={draw(item)} fill={item.fill} stroke="#ffffff" />
            {zoom ? null : <SegmentLabel item={item} />}
          </g>
        ))}
        {ring ? (
          <path
            d={draw(ring)}
            className="segment-focus-ring"
            data-export="skip"
            fill="none"
          />
        ) : null}
      </svg>
      <ChartSegments
        segments={model.segments}
        viewKey={viewKey}
        describedBy={instructionId}
        onActivate={(item) => model.activate(item, false)}
        onEscape={model.zoomOut}
        onFocusChange={(key) => {
          ringState[1](key);
          model.setFocused(key);
        }}
      />
      <ChartControls
        centre={model.centre}
        centreKey={viewKey}
        categories={model.categories}
        onExplore={(category) =>
          model.zoomInto(
            // The category buttons are only offered at the top level, where
            // every category is drawn as a segment keyed by its id.
            model.segments.find((item) => item.key === category.id) as Segment,
          )
        }
        onZoomOut={model.zoomOut}
        onSpotlight={model.setFocused}
      />
      {shown ? (
        <SkillDetails
          key={shown.key}
          skill={shown.node}
          anchor={anchorOf(shown)}
          fill={shown.fill}
          ink={shown.ink}
          chart={svg}
        />
      ) : null}
      <p className="chart-instruction" id={instructionId}>
        {model.centre
          ? `${model.centre.title} expanded. Click the centre, press Escape on the chart or use the Zoom out button to zoom out.`
          : "Click a segment to zoom in. From the keyboard, Tab to the chart, move between segments with the arrow keys and press Enter to zoom in."}
      </p>
    </div>
  );
}
