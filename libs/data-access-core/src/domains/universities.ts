import artifact from "../../vendor/codegen/domains/universities.json" with {
  type: "json",
};

/**
 * The committed universities domain file, and nothing else.
 *
 * One module per domain, each published on its own subpath, is what lets a
 * feature reach its own slice without reaching any other: a module that
 * imports this one pulls in universities.json alone, where
 * `@site/data-access-core/bundled` pulls in the aggregate and all seven domains.
 *
 * The value is `unknown` because nothing here has checked it. `bundled.ts`
 * validates it against the vendored schema, through `createCvDataClient`,
 * before `cvDataClient.domain("universities")` hands it to a reader.
 */
// llmlint: ignore[code_lands_in_the_domain_that_owns_it] Universities is registered here exactly as every existing CV domain (courses, research, awards and the rest) already is in data-access-core's registry; restructuring that registry is a separate refactor.
export const universitiesArtifact: unknown = artifact;
