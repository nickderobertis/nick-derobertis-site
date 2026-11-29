# CV data artifacts

`codegen/` is the `dist/codegen/` directory of the npm package
`@nickderobertis/cv-data` at version `2.0.0`, copied verbatim from that
version's published tarball (`npm pack @nickderobertis/cv-data@2.0.0`). Its
`cv.json` is `schema_version` 4. Nothing here is edited by hand: to move to a
new release, replace this directory with that release's `dist/codegen/` files
and record the new version here.

The files are vendored rather than imported because the site's validators,
domain types and per-domain subpaths are built from this directory as it
stands; `src/validators.ts` derives every domain from `codegen/cv.schema.json`
and `codegen/index.d.ts`.
