import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import logo from "./assets/optimized/nick-derobertis-site";
import { contactLinks, SiteLayout } from "./site-layout";

async function renderLayout(
  props: Partial<Parameters<typeof SiteLayout>[0]> = {},
) {
  const root = createRootRoute();
  const index = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => (
      <SiteLayout
        routes={[
          { path: "/", label: "Home" },
          { path: "/bio", label: "Bio" },
        ]}
        {...props}
      >
        <h1>Page</h1>
      </SiteLayout>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren([index]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
}

describe("SiteLayout", () => {
  it("renders accessible shared navigation and content", async () => {
    await renderLayout();
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeTruthy();
    expect(screen.getByRole("main").getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("heading", { name: "Page" })).toBeTruthy();
    expect(screen.getByRole("contentinfo").textContent).toContain(
      "Nick DeRobertis",
    );
  });

  it("shows the site's logo beside its name, linking home", async () => {
    await renderLayout();
    const brand = screen.getByRole("link", { name: "Nick DeRobertis" });
    expect(brand.getAttribute("href")).toBe("/");
    const image = within(brand).getByRole("img", {
      name: "Nick DeRobertis logo",
    });
    expect(image.getAttribute("src")).toBe(logo.src);
    expect(image.getAttribute("loading")).toBe("eager");
    expect(brand.textContent).toContain("Nick DeRobertis");
  });

  it("offers exactly Email, LinkedIn and GitHub in the header and the footer", async () => {
    await renderLayout();
    for (const name of ["Contact", "Contact links"]) {
      const links = within(screen.getByRole("list", { name })).getAllByRole(
        "link",
      );
      expect(links.map((link) => link.textContent)).toEqual([
        "Email",
        "LinkedIn",
        "GitHub",
      ]);
      expect(links[0]?.getAttribute("href")).toMatch(/^mailto:/);
    }
    expect(contactLinks.map(({ kind }) => kind)).toEqual([
      "email",
      "linkedin",
      "github",
    ]);
  });

  it("marks each contact link with the live site's glyph", async () => {
    await renderLayout();
    for (const list of [
      screen.getByRole("list", { name: "Contact" }),
      screen.getByRole("list", { name: "Contact links" }),
    ])
      expect(
        [...list.querySelectorAll(".contact-icon svg")].map((svg) =>
          svg.getAttribute("data-icon"),
        ),
      ).toEqual(["envelope", "linkedin", "github"]);
  });

  it("renders no icon slot for a contact link given no icon", async () => {
    await renderLayout({
      contacts: [
        { kind: "email", label: "Email", href: "mailto:someone@example.com" },
      ],
    });
    expect(document.querySelector(".contact-icon")).toBeNull();
  });

  it("renders a contact link's icon in its own hidden slot", async () => {
    await renderLayout({
      contacts: [
        {
          kind: "email",
          label: "Email",
          href: "mailto:someone@example.com",
          icon: <svg data-testid="envelope" />,
        },
      ],
    });
    const [slotIcon] = screen.getAllByTestId("envelope");
    expect(slotIcon?.parentElement?.className).toBe("contact-icon");
    expect(slotIcon?.parentElement?.getAttribute("aria-hidden")).toBe("true");
  });

  it("folds its links behind a menu that opens, closes, and closes on Escape", async () => {
    await renderLayout();
    const header = screen.getByRole("banner");
    expect(header.hasAttribute("data-interactive")).toBe(true);
    const toggle = screen.getByRole("button", { name: "Menu" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(
      toggle.getAttribute("aria-controls") ?? "",
    );
    expect(panel?.contains(screen.getByRole("link", { name: "Bio" }))).toBe(
      true,
    );
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(header.getAttribute("data-menu")).toBe("open");
    fireEvent.keyDown(toggle, { key: "Tab" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(toggle, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(toggle, { key: "Escape" });
    expect(header.getAttribute("data-menu")).toBe("closed");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});
