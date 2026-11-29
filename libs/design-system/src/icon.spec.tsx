import * as brands from "@fortawesome/free-brands-svg-icons";
import * as solid from "@fortawesome/free-solid-svg-icons";
import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Icon } from "./icon";
import {
  type IconClass,
  iconGlyph,
  iconGlyphs,
  isIconClass,
  mappedGlyphNames,
} from "./icon-glyphs";

describe("Icon", () => {
  test("draws a mapped class as an inline svg of its glyph, hidden as decoration", () => {
    const { container } = render(<Icon name="fas fa-tasks" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("data-icon", "list-check");
    expect(svg).toHaveAttribute("data-icon-class", "fas fa-tasks");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("viewBox", "0 0 512 512");
    expect(svg).toHaveAttribute("fill", "currentColor");
    expect(svg).toHaveClass("site-icon");
    expect(svg).not.toHaveAttribute("data-icon-role");
    expect(svg?.querySelector("path")).toHaveAttribute(
      "d",
      solid.faListCheck.icon[4],
    );
  });

  test("names an icon that stands alone, and marks a card hero", () => {
    render(
      <Icon
        name="fab fa-github"
        label="GitHub"
        hero
        className="contact-glyph"
      />,
    );
    const svg = screen.getByRole("img", { name: "GitHub" });
    expect(svg).toHaveAttribute("data-icon", "github");
    expect(svg).toHaveAttribute("data-icon-role", "card-hero");
    expect(svg).toHaveClass("site-icon", "contact-glyph");
    expect(svg).not.toHaveAttribute("aria-hidden");
  });

  test("draws every path of a glyph that carries more than one", () => {
    const { glyph } = iconGlyphs["fas fa-envelope"];
    const layered = { ...glyph, icon: [...glyph.icon] };
    layered.icon[4] = ["M0 0h1v1z", "M2 2h1v1z"];
    const original = iconGlyphs["fas fa-envelope"].glyph;
    Object.assign(iconGlyphs["fas fa-envelope"], { glyph: layered });
    try {
      const { container } = render(<Icon name="fas fa-envelope" />);
      expect(container.querySelectorAll("path")).toHaveLength(2);
    } finally {
      Object.assign(iconGlyphs["fas fa-envelope"], { glyph: original });
    }
  });

  test("renders nothing at all for a class the table does not map", () => {
    // A CV value reaches Icon only through isIconClass; this is what a value
    // that slipped past that check would draw.
    const unmapped = "fas fa-not-a-real-icon" as IconClass;
    const { container } = render(<Icon name={unmapped} label="Missing" />);
    expect(container).toBeEmptyDOMElement();
    expect(container.querySelector("svg")).toBeNull();
  });

  test("refuses an unmapped class literal at the type level", () => {
    // @ts-expect-error -- `fas fa-phone` is not a class the table maps, so
    // naming it from site code fails the type check (tsc reports an unused
    // directive if it ever starts to type-check).
    const { container } = render(<Icon name="fas fa-phone" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the glyph table", () => {
  test("maps every class to a glyph the free solid or brands package exports", () => {
    for (const [className, { glyph }] of Object.entries(iconGlyphs)) {
      const prefix = glyph.prefix === "fab" ? brands : solid;
      const exportedGlyph = Object.values(prefix).find(
        (candidate) =>
          typeof candidate === "object" &&
          candidate !== null &&
          "iconName" in candidate &&
          candidate.iconName === glyph.iconName,
      );
      expect(exportedGlyph, className).toBe(glyph);
      expect(["fas", "fab"]).toContain(glyph.prefix);
    }
  });

  test("records why wherever a glyph is not the class's own icon", () => {
    for (const [className, entry] of Object.entries(iconGlyphs)) {
      const own = className.replace(/^fa[srb] fa-/, "");
      const isOwn =
        entry.glyph.iconName === own && !className.startsWith("far ");
      if (isOwn) expect(entry, className).not.toHaveProperty("substitute");
      else
        expect(
          "substitute" in entry ? entry.substitute : undefined,
          className,
        ).toMatch(/\S/);
    }
  });

  test("never renders the warning triangle, even for the class that names it", () => {
    expect(mappedGlyphNames).not.toContain("triangle-exclamation");
    expect(iconGlyphs["fas fa-exclamation-triangle"].glyph.iconName).toBe(
      "circle-exclamation",
    );
    expect(mappedGlyphNames).not.toContain("phone");
    expect(mappedGlyphNames).not.toContain("location-dot");
  });

  test("answers only for the classes it maps", () => {
    expect(isIconClass("fab fa-ethereum")).toBe(true);
    expect(isIconClass("fas fa-phone")).toBe(false);
    expect(isIconClass("toString")).toBe(false);
    expect(iconGlyph("fas fa-university")?.glyph.iconName).toBe(
      "building-columns",
    );
    expect(iconGlyph("fas fa-map-marker-alt")).toBeUndefined();
  });
});
