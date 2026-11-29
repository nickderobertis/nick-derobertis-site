import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { RelatedSoftwareList } from "./related-software";

test("lists each related project with its package, name, description and links", () => {
  render(
    <RelatedSoftwareList
      courseId="course-FIN-4934"
      projects={[
        {
          id: "py-finstmt",
          name: "py-finstmt",
          display_name: "Python Financial Statement Tools",
          package_name: "finstmt",
          description: "Work with financial statement data in Python.",
          repository_url: "https://github.com/nickderobertis/py-finstmt",
          docs_url: "https://nickderobertis.github.io/py-finstmt/",
        },
      ]}
    />,
  );

  const section = screen.getByRole("region", { name: "View related software" });
  const card = within(section).getByRole("listitem", {
    name: "Python Financial Statement Tools",
  });
  expect(within(card).getByText("finstmt")).toBeInTheDocument();
  expect(
    within(card).getByText("Work with financial statement data in Python."),
  ).toBeInTheDocument();
  expect(within(card).getByRole("link", { name: "Github" })).toHaveAttribute(
    "href",
    "https://github.com/nickderobertis/py-finstmt",
  );
  expect(within(card).getByRole("link", { name: "Docs" })).toHaveAttribute(
    "href",
    "https://nickderobertis.github.io/py-finstmt/",
  );
  expect(
    within(card).getByRole("link", { name: "Github" }).querySelector("svg"),
  ).toHaveAttribute("data-icon", "github");
  expect(
    within(card).getByRole("link", { name: "Docs" }).querySelector("svg"),
  ).toHaveAttribute("data-icon", "book");
});

test("falls back to the project's name and shows only what it records", () => {
  render(
    <RelatedSoftwareList
      courseId="course-X"
      projects={[{ id: "bare", name: "bare-project" }]}
    />,
  );

  const card = screen.getByRole("listitem", { name: "bare-project" });
  expect(within(card).getAllByText("bare-project")).toHaveLength(2);
  expect(within(card).queryByRole("link")).not.toBeInTheDocument();
});

test("offers only the documentation when that is all the project records", () => {
  render(
    <RelatedSoftwareList
      courseId="course-Y"
      projects={[{ id: "docs", name: "docs", docs_url: "https://example.org" }]}
    />,
  );

  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Docs",
  ]);
});
