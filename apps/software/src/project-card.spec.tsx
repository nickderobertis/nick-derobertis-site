import { softwareProjects } from "@site/data-access-software";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { ProjectCard } from "./project-card";

function projectById(id: string) {
  const project = softwareProjects.find((candidate) => candidate.id === id);
  if (!project) throw new Error(`The CV no longer records the ${id} project`);
  return project;
}

function card() {
  return screen.getByRole("article");
}

function linkNames() {
  return within(card())
    .queryAllByRole("link")
    .map((link) => link.textContent);
}

function badges() {
  return within(card())
    .queryAllByRole("listitem")
    .map((badge) => badge.textContent);
}

test("titles a project by its display name above the package it ships as", () => {
  render(<ProjectCard project={projectById("data-code")} />);

  expect(
    screen.getByRole("article", { name: "Python Tools for Working with Data" }),
  ).toBeInTheDocument();
  expect(within(card()).getByText("datacode")).toBeInTheDocument();
});

test("draws a URL logo from the remote's own derivative, never the URL", () => {
  render(<ProjectCard project={projectById("data-code")} />);

  const logo = within(card()).getByRole("img", {
    name: "Python Tools for Working with Data logo",
  });
  expect(logo.getAttribute("src")).toMatch(/logo-datacode\.svg$/);
  expect(logo.getAttribute("src")).not.toContain("github.io");
  expect(logo).toHaveAttribute("loading", "lazy");
});

test("draws an inline logo from its derivative rather than as data", () => {
  render(
    <ProjectCard project={projectById("datastream-excel-downloader-py")} />,
  );

  const logo = within(card()).getByRole("img", {
    name: "Datastream Excel Downloader logo",
  });
  expect(logo.getAttribute("src")).toMatch(
    /logo-datastream-excel-downloader-py-96\.png$/,
  );
  expect(
    [...card().querySelectorAll("source")].map((source) => source.type),
  ).toEqual(["image/avif", "image/webp"]);
});

test("falls back to the live site's microchip and the repository name when the CV names neither", () => {
  render(<ProjectCard project={projectById("pypi-sphinx-quickstart")} />);

  expect(
    within(card()).getByRole("heading", { name: "pypi-sphinx-quickstart" }),
  ).toBeInTheDocument();
  expect(within(card()).getAllByText("pypi-sphinx-quickstart")).toHaveLength(2);
  expect(within(card()).queryByRole("img")).not.toBeInTheDocument();
  const chip = card().querySelector(".software-logo-fallback svg");
  expect(chip).toHaveAttribute("data-icon", "microchip");
  expect(chip).toHaveAttribute("aria-hidden", "true");
});

test("marks its code and documentation links with the live card's icons", () => {
  render(<ProjectCard project={projectById("py-ex-latex")} />);

  expect(
    within(card()).getByRole("link", { name: "Github" }).querySelector("svg"),
  ).toHaveAttribute("data-icon", "github");
  expect(
    within(card()).getByRole("link", { name: "Docs" }).querySelector("svg"),
  ).toHaveAttribute("data-icon", "book");
  expect(card().querySelector(".software-logo-fallback")).toBeNull();
});

test("links its code and its documentation the way the live card did", () => {
  const project = projectById("py-ex-latex");

  render(<ProjectCard project={project} />);

  expect(linkNames()).toEqual(["Github", "Docs"]);
  expect(within(card()).getByRole("link", { name: "Github" })).toHaveAttribute(
    "href",
    project.repository_url ?? "",
  );
  expect(within(card()).getByRole("link", { name: "Docs" })).toHaveAttribute(
    "href",
    project.docs_url ?? "",
  );
});

test("badges the release, commits and size the CV records", () => {
  render(<ProjectCard project={projectById("fin-model-course")} />);

  expect(
    within(card()).getByRole("list", { name: "Project facts" }),
  ).toBeInTheDocument();
  expect(badges()).toEqual(["487 Commits", "19.5K LOC"]);
});

test("still reads as a card when the CV records nothing but the project's name", () => {
  render(<ProjectCard project={{ id: "brand-new", name: "brand-new" }} />);

  expect(
    within(card()).getByRole("heading", { name: "brand-new" }),
  ).toBeInTheDocument();
  expect(linkNames()).toEqual([]);
  expect(badges()).toEqual([]);
  expect(card().querySelector("p.software-description")).toBeNull();
});

test("offers only the destination the CV records", () => {
  render(
    <ProjectCard
      project={{
        id: "docs-only",
        name: "docs-only",
        docs_url: "https://example.org/docs",
      }}
    />,
  );

  expect(linkNames()).toEqual(["Docs"]);
});
