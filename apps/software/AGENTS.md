# Software rules

This remote publishes the `/software` route page.

## Journeys

1. The banner and the project grid, with each card's logo, links and badges,
   render through both the standalone remote and the host-composed route.
2. Its loading, empty, and error states are exposed through both render paths,
   and the skeleton holds while the project grid's chunk is unresolved.
3. The project grid responds from mobile through desktop through both render
   paths.

## Logos

A card shows only a logo the remote ships as its own derivative. Declare every
logo the CV names in `src/assets/images.json` with the CV's own source — its
`logo_url`, or `cv:<project name>:logo_base64` — and map that source in
`src/logos.ts`.
