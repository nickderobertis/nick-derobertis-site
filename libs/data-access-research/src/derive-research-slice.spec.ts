import { describe, expect, it } from "vitest";
import { deriveResearchSlice } from "./derive-research-slice";

describe("the research slice", () => {
  it("keeps every field but each category's SVG text", () => {
    expect(
      deriveResearchSlice({
        categories: [
          { id: "options", name: "Options", logo_svg_text: "<svg/>" },
          {
            id: "debt",
            name: "Debt",
            logo_fa_icon_class_str: "fas fa-university",
          },
        ],
        projects: [],
      }),
    ).toEqual({
      categories: [
        { id: "options", name: "Options" },
        {
          id: "debt",
          name: "Debt",
          logo_fa_icon_class_str: "fas fa-university",
        },
      ],
      projects: [],
    });
  });

  it("leaves a domain with no categories as it is", () => {
    expect(deriveResearchSlice({ projects: [] })).toEqual({ projects: [] });
  });
});
