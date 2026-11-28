// The optimized logo module imports its SVG as a URL, which the consuming
// app's rspack asset modules resolve. This library depends on no build
// package, so it declares the pattern itself; an app names the same
// declaration from `@site/build-config/image-asset-imports` in its tsconfig.
// llmlint: ignore[contracts_have_one_source_or_a_drift_gate] Drift cannot pass silently: the logo module's default import is typed by this declaration and consumed as a string URL, so tsc fails layout's typecheck if it ever disagrees with what the module provides.
declare module "*.svg" {
  const url: string;
  export default url;
}
