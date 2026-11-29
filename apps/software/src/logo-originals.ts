import type { SoftwareProject } from "@site/data-access-core";
import { softwareProjectLogoSource } from "@site/data-access-software";

/** The part of an `images.json` entry a logo's provenance is read from. */
export interface DeclaredOriginal {
  name: string;
  source: string;
}

/**
 * Every project in the CV that names a logo no declared original records as
 * its source, each as the sentence a maintainer needs to add one. A card can
 * only show a logo the remote ships as its own derivative, so a logo the CV
 * gains without an original would otherwise render nothing at all.
 */
export function undeclaredLogos(
  projects: ReadonlyArray<
    Pick<SoftwareProject, "name" | "logo_base64" | "logo_url">
  >,
  originals: readonly DeclaredOriginal[],
): string[] {
  const declared = new Set(originals.map(({ source }) => source));
  return projects.flatMap((project) => {
    const source = softwareProjectLogoSource(project);
    if (source === undefined || declared.has(source)) return [];
    const logo = project.logo_base64
      ? "its logo_base64 image"
      : `its logo_url ${source}`;
    const how = project.logo_base64
      ? "decode that image"
      : "fetch that file once";
    return [
      `software project "${project.name}" names ${logo}, but apps/software/src/assets/images.json declares no original with the source "${source}". To add it, ${how} into apps/software/src/assets/originals/, declare it in images.json with "source": "${source}", run just optimize-images, and map that source to the generated module in apps/software/src/logos.ts.`,
    ];
  });
}
