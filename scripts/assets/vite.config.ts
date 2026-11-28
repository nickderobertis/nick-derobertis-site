import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The pipeline resolves owners from the workspace root, as `just
// optimize-images` does, so its spec runs from that same root.
export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  test: {
    include: ["scripts/assets/*.spec.ts"],
    environment: "node",
    // Encoding the fixture originals to AVIF dominates this suite: seconds
    // idle, far longer on a loaded host. Hooks take no ceiling of their own.
    testTimeout: 300_000,
    hookTimeout: 300_000,
  },
});
