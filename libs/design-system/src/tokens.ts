/**
 * The refreshed look's token values: what `theme.css` must declare, and what a
 * page has to resolve them to. Values the approved design records are those;
 * every other one is the value the redesign's visual mock set. theme.spec.ts
 * holds `theme.css` to this, and the shell's shared-look journey holds every
 * route's header and primitives to it, so a token reverted in either place —
 * or a remote painting its own value — fails.
 */

export const paletteTokens: Readonly<Record<string, string>> = {
  "--navy": "#0f2a3f",
  "--blue": "#1f6fa3",
  "--sky": "#eef5f9",
  "--ink": "#1c2730",
  "--muted": "#5a6872",
  "--paper": "#fbfcfd",
  "--surface": "#fff",
  "--line": "#e2e8ec",
  "--coral": "#e2474b",
  "--coral-strong": "#c8403f",
  "--blush": "#f7f2f1",
  "--warm-grey": "#f1e9e9",
  "--rule": "rgb(0 0 0 / 10%)",
  "--charcoal": "#24282c",
  "--charcoal-raised": "#3a4046",
  "--charcoal-line": "#3d4349",
  "--night": "#0a1926",
};

/** What a dark surface carries: its text, its headings, its marks and logo plates. */
export const onDarkTokens: Readonly<Record<string, string>> = {
  "--on-dark-text": "#edf4f7",
  "--on-dark-heading": "#fff",
  "--on-dark-mark": "#8ed2f0",
  "--on-dark-link": "#d9dcdf",
  "--on-dark-accent": "#ff7a7a",
  "--logo-plate": "#fff",
};

/** The palette's dark surfaces, which every on-dark token is legible against. */
export const darkSurfaceTokens: readonly string[] = [
  "--navy",
  "--night",
  "--charcoal",
];

export const typeTokens: Readonly<Record<string, string>> = {
  "--font-sans":
    '"Inter", "Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif',
  "--font-serif": "Georgia, serif",
  "--step--1": "0.8rem",
  "--step--2": "0.72rem",
  "--step-0": "clamp(1rem, 0.95rem + 0.25vw, 1.125rem)",
  "--step-1": "clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem)",
  "--step-2": "clamp(1.6rem, 1.3rem + 1.4vw, 2.25rem)",
  "--step-3": "clamp(2.2rem, 1.6rem + 3vw, 3.75rem)",
};

export const spacingTokens: Readonly<Record<string, string>> = {
  "--space": "clamp(1.25rem, 3.5vw, 2.5rem)",
};

export const radiusTokens: Readonly<Record<string, string>> = {
  "--radius-sm": "0.5rem",
  "--radius-md": "1rem",
  "--radius-lg": "1.75rem",
  "--radius-pill": "999px",
};

export const shadowTokens: Readonly<Record<string, string>> = {
  "--shadow-soft":
    "0 1px 2px rgb(15 42 63 / 6%), 0 12px 32px rgb(15 42 63 / 8%)",
};

/** Every token custom property `theme.css` declares, and its value. */
export const designTokens: Readonly<Record<string, string>> = {
  ...paletteTokens,
  ...onDarkTokens,
  ...typeTokens,
  ...spacingTokens,
  ...radiusTokens,
  ...shadowTokens,
};
