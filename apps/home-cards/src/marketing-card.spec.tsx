import { siteBase } from "@site/data-access-core/site";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { MarketingCard, type MarketingCardModel } from "./marketing-card";

const engineering: MarketingCardModel = {
  icon: "fas fa-cogs",
  title: "Engineering",
  description: "I turn hard problems into approachable, open-source tools.",
  link: "/software",
  linkLabel: "View software",
};

test("names the card by its heading and links on to that area of work", () => {
  render(<MarketingCard card={engineering} />);

  const card = screen.getByRole("article");
  expect(
    within(card).getByRole("heading", { name: "Engineering" }),
  ).toBeInTheDocument();
  expect(
    within(card).getByText(
      "I turn hard problems into approachable, open-source tools.",
    ),
  ).toBeInTheDocument();
  expect(
    within(card).getByRole("link", { name: "View software" }),
  ).toHaveAttribute("href", `${siteBase}/software`);
});

test("draws the live site's hero icon, kept out of the card a visitor hears", () => {
  render(<MarketingCard card={engineering} />);

  // The glyph carries no meaning the heading does not already give, so a
  // screen reader must not announce it as part of the card.
  const icon = screen.getByRole("article").querySelector(".card-icon svg");
  expect(icon).toHaveAttribute("data-icon", "gears");
  expect(icon).toHaveAttribute("data-icon-role", "card-hero");
  expect(icon?.closest("[aria-hidden='true']")).not.toBeNull();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
