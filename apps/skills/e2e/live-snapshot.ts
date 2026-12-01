import { z } from "zod";
import snapshot from "./fixtures/live-skill-rows.json" with { type: "json" };

/**
 * The committed snapshot of the live site's dropdown view and sunburst,
 * shape-checked once here so every journey and spec that reads it reads the
 * same parsed values. Each row is the path of names from its category down to
 * it, in the live page's order; `chart` holds the colour of each category
 * sector in the order the live sunburst draws them, and the opacity it draws a
 * category's skills at over the white page.
 */
const liveSnapshotSchema = z.object({
  provenance: z.string().min(1),
  source: z.url(),
  captured: z.iso.date(),
  chart: z.object({
    captured: z.iso.date(),
    categoryFills: z
      .array(
        z.object({
          category: z.string().min(1),
          fill: z.string().regex(/^#[0-9a-f]{6}$/),
        }),
      )
      .min(1),
    leafOpacity: z.number().gt(0).lte(1),
  }),
  rows: z.array(z.array(z.string().min(1)).min(1)).min(1),
});

export const live = liveSnapshotSchema.parse(snapshot);

/** The categories the live site's dropdown view opens on, in its order. */
export const liveCategories: string[] = live.rows
  .filter((path) => path.length === 1)
  .flat();

/**
 * The accessible labels of the live sunburst's category sectors, in the
 * order the chart draws them: Plotly sizes
 * each category by the skills directly inside it and, by default, draws the
 * largest first, so the order is the snapshot's categories by that count, most
 * first, keeping the dropdown view's order between equals.
 */
export const liveChartCategoryAccessibleLabels: string[] = liveCategories
  .map((name) => ({
    name,
    count: live.rows.filter((path) => path.length === 2 && path[0] === name)
      .length,
  }))
  .sort((left, right) => right.count - left.count)
  .map(({ name, count }) => `${name} category, ${count} skills`);
