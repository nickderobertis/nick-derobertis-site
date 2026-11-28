// The optimized logo module imports its SVG as a URL, which the consuming
// app's rspack asset modules resolve. This library depends on no build
// package, so it declares the pattern itself; an app names the same
// declaration from `@site/build-config/image-asset-imports` in its tsconfig.
declare module "*.svg" {
  const url: string;
  export default url;
}
