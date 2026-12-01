import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The refreshed look is set once: `libs/design-system/src/theme.css` declares
 * every design token as a custom property of its `:root` rule, and no remote's
 * CSS may assign one, or the twelve remotes drift back into twelve looks.
 */

export const themePath = "libs/design-system/src/theme.css";

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Every custom property the theme's `:root` rule declares. */
export function themeTokens(root: string): string[] {
  const css = withoutComments(readFileSync(join(root, themePath), "utf8"));
  const block = /:root\s*\{([^}]*)\}/.exec(css)?.[1];
  if (!block) throw new Error(`${themePath} declares no :root rule`);
  return [...block.matchAll(/(--[\w-]+)\s*:/g)].map(([, name = ""]) => name);
}

/**
 * Directories of generated, gitignored output: installed packages, builds,
 * and the Playwright results a browser journey leaves behind, whose traces
 * hold copies of the built site's own stylesheets, theme included.
 */
const generated = new Set(["node_modules", "dist", "test-results"]);

function cssFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    if (generated.has(name)) return [];
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

export type TokenAssignment = { file: string; line: number; token: string };

/** Every place a stylesheet under `apps/` assigns one of the theme's tokens. */
export function tokenAssignments(root: string): TokenAssignment[] {
  const tokens = new Set(themeTokens(root));
  return cssFiles(join(root, "apps")).flatMap((file) => {
    // Comments are blanked rather than removed, so line numbers still hold.
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) =>
      c.replace(/[^\n]/g, " "),
    );
    return [...css.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)].flatMap((match) =>
      tokens.has(match[1] ?? "")
        ? [
            {
              file: relative(root, file),
              line: css.slice(0, match.index).split("\n").length,
              token: match[1] ?? "",
            },
          ]
        : [],
    );
  });
}
