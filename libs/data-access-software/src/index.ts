import type { SoftwareProject } from "@site/data-access-core";

export { softwareProjects } from "./data";

/**
 * Where a project's logo came from, in the form a declared original records
 * it as its `source`: the CV's `logo_url` itself, or `cv:<name>:logo_base64`
 * for a logo the CV carries inline. An inline logo wins, as it did on the live
 * site's cards. A project naming neither has no logo.
 */
export function softwareProjectLogoSource(
  project: Pick<SoftwareProject, "name" | "logo_base64" | "logo_url">,
): string | undefined {
  if (project.logo_base64) return `cv:${project.name}:logo_base64`;
  return project.logo_url ?? undefined;
}

/**
 * A count the way the live site's card badges printed it: grouped with commas
 * below a thousand, and to one decimal place of a thousand or a million above.
 */
export function formatCount(count: number): string {
  const [scaled, suffix] =
    count > 1_000_000
      ? [Math.round(count / 100_000) / 10, "M"]
      : count > 1_000
        ? [Math.round(count / 100) / 10, "K"]
        : [count, ""];
  return `${scaled.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${suffix}`;
}

/**
 * The badges under a project card: its released version, its commits and its
 * lines of code, each only when the CV records it. A version the CV marks as
 * untagged or as an unreleased development build is no release to show.
 */
export function softwareProjectBadges(
  project: Pick<SoftwareProject, "version" | "commits" | "loc">,
): string[] {
  const badges: string[] = [];
  const { version, commits, loc } = project;
  if (
    version &&
    !version.startsWith("untagged") &&
    version !== "0.0.0-development"
  )
    badges.push(version.startsWith("v") ? version : `v${version}`);
  if (commits) badges.push(`${formatCount(commits)} Commits`);
  if (loc) badges.push(`${formatCount(loc)} LOC`);
  return badges;
}
