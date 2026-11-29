import { research } from "@site/data-access-research";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { ResearchProjectPane } from "./research-project-pane";

const project = research.projects?.[0];
if (!project) throw new Error("the committed slice lists no research");

test("credits coauthors the way the live site did", () => {
  render(
    <ResearchProjectPane
      categories={[]}
      coauthors={[
        { id: "a", name: "Yong Jin" },
        { id: "b", name: "Mahendrarajah Nimalendran" },
        { id: "c", name: "Sugata Ray" },
      ]}
      dark={false}
      project={project}
    />,
  );

  expect(
    screen.getByText("With Yong Jin, Mahendrarajah Nimalendran and Sugata Ray"),
  ).toBeInTheDocument();
});

test("lists its categories and links under the live site's Links heading", () => {
  render(
    <ResearchProjectPane
      categories={[{ id: "crypto-assets", name: "Crypto-assets" }]}
      coauthors={[]}
      dark
      project={{
        ...project,
        resources: [
          {
            name: "Overview Video",
            author: "Nick DeRobertis",
            description: "3-minute video overview of the paper",
            url: "https://youtu.be/8mMqLpFPK7M",
          },
          { name: "Slides" },
        ],
      }}
    />,
  );

  const pane = screen.getByRole("article", { name: project.title });
  expect(pane).toHaveClass("research-project-dark");
  expect(
    within(pane).getByRole("list", { name: "Research categories" }),
  ).toHaveTextContent("Crypto-assets");
  expect(
    within(pane).getByRole("heading", { name: "Links" }),
  ).toBeInTheDocument();
  expect(
    within(pane).getByRole("link", {
      name: "Overview Video (Nick DeRobertis) | 3-minute video overview of the paper",
    }),
  ).toHaveAttribute("href", "https://youtu.be/8mMqLpFPK7M");
  expect(within(pane).getByText("Slides")).toBeInTheDocument();
  expect(screen.queryByText(/^With /)).not.toBeInTheDocument();
});

test("shows no categories, links or abstract a project does not have", () => {
  render(
    <ResearchProjectPane
      categories={[]}
      coauthors={[]}
      dark={false}
      project={{ ...project, description: undefined, resources: undefined }}
    />,
  );

  const pane = screen.getByRole("article", { name: project.title });
  expect(within(pane).queryByRole("list")).not.toBeInTheDocument();
  expect(
    within(pane).queryByRole("heading", { name: "Links" }),
  ).not.toBeInTheDocument();
  expect(pane.querySelector(".project-description")).toBeNull();
});
