import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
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

  it("shows every page and contact link with no menu to fold them behind", async () => {
    await renderLayout();
    const banner = screen.getByRole("banner");
    expect(within(banner).queryByRole("button")).toBeNull();
    expect(
      within(
        within(banner).getByRole("navigation", { name: "Primary" }),
      ).getAllByRole("link"),
    ).toHaveLength(2);
    // Each contact keeps its name for assistive technology, though the header
    // shows only its glyph.
    const contacts = within(
      within(banner).getByRole("list", { name: "Contact" }),
    ).getAllByRole("link");
    expect(contacts.map((link) => link.textContent)).toEqual([
      "Email",
      "LinkedIn",
      "GitHub",
    ]);
    expect(
      screen.getByRole("link", { name: "Home" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: "Bio" }).hasAttribute("aria-current"),
    ).toBe(false);
  });
});
