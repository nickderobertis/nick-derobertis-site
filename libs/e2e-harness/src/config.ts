import { readFileSync } from "node:fs";
import path from "node:path";
import {
  defineConfig,
  devices,
  type PlaywrightTestConfig,
} from "@playwright/test";

const workspaceRoot = process.cwd();

function pagesBase(): string {
  const config: unknown = JSON.parse(
    readFileSync(
      path.join(workspaceRoot, "libs/data-access-core/src/site.config.json"),
      "utf8",
    ),
  );
  return validateSiteConfig(config);
}

export function validateSiteConfig(config: unknown): string {
  if (
    typeof config !== "object" ||
    config === null ||
    !("pagesBase" in config) ||
    typeof config.pagesBase !== "string"
  )
    throw new Error("site.config.json must define pagesBase");
  return config.pagesBase;
}

function validPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65_535;
}

/**
 * The port the journey's server listens on: the app's own, unless `E2E_PORT`
 * names another, so concurrent runs on one host can each take a free port.
 */
function serverPort(appPort: number, override: string | undefined): number {
  if (override === undefined || override === "") return appPort;
  const port = /^\d+$/.test(override) ? Number(override) : Number.NaN;
  if (!validPort(port))
    throw new Error(
      `E2E_PORT must be an integer from 1 to 65535; received ${JSON.stringify(override)}. Set a free port, or unset E2E_PORT to use the app's own.`,
    );
  return port;
}

export function defineAppE2eConfig(
  options: {
    project: string;
    port: number;
  },
  env: NodeJS.ProcessEnv = process.env,
): PlaywrightTestConfig {
  if (!/^[a-z][a-z0-9-]*$/.test(options.project))
    throw new Error("project must be a lowercase Nx project name");
  if (!validPort(options.port))
    throw new Error("port must be an integer from 1 to 65535");
  const port = serverPort(options.port, env.E2E_PORT);
  const baseURL = `http://127.0.0.1:${port}${pagesBase()}/`;
  return defineConfig({
    testDir: path.join(workspaceRoot, "apps", options.project, "e2e"),
    workers: 1,
    retries: 1,
    expect: { timeout: 15_000 },
    timeout: 60_000,
    use: { baseURL, trace: "retain-on-failure" },
    webServer: {
      command:
        "exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/serve/serve-e2e.mjs",
      cwd: workspaceRoot,
      env: { PORT: String(port) },
      url: baseURL,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  });
}
