# Research rules

This remote publishes the `/research` route page.

## Journeys

1. The banner, the working papers and works in progress, their categories, and
   coauthors and links only when a project has them render through both the
   standalone remote and the host-composed route.
2. Its skeleton shows while the projects' chunk is unresolved and then renders,
   its empty state is visible, and it recovers with an error state when the
   boundary fails.
3. Project panes reflow on a narrow viewport and fit each captured viewport.
