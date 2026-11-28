// The derivatives a generated `src/assets/optimized/<name>.ts` module imports.
// rspack's asset modules resolve each to its emitted URL, which is all the
// module reads. Each owner of images names this file in its tsconfig `types`
// through the `./image-asset-imports` export of `@site/build-config`.
declare module "*.avif" {
  const url: string;
  export default url;
}
declare module "*.webp" {
  const url: string;
  export default url;
}
declare module "*.jpg" {
  const url: string;
  export default url;
}
declare module "*.png" {
  const url: string;
  export default url;
}
declare module "*.svg" {
  const url: string;
  export default url;
}
