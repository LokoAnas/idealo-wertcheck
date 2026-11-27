import type { Config } from "tailwindcss";

// Tokens live as CSS variables in app/globals.css (DESIGN_BRIEF.md §3).
// Tailwind only maps names to them, so light/dark switching stays in CSS.
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./containers/**/*.{ts,tsx}"],
  // The design export ships its own resets and component CSS (app/wertcheck.css).
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        surface: "var(--surface)",
        ink: "var(--ink)",
        "ink-muted": "var(--ink-muted)",
        line: "var(--line)",
        "fair-yellow": "var(--fair-yellow)",
        "over-red": "var(--over-red)",
        "ok-green": "var(--ok-green)",
        "estimate-grey": "var(--estimate-grey)",
        "field-border": "var(--field-border)",
        "on-yellow": "var(--on-yellow)",
        "yellow-wash": "var(--yellow-wash)",
        "on-red": "var(--on-red)",
        "on-green": "var(--on-green)",
        "ok-green-text": "var(--ok-green-text)",
        "estimate-text": "var(--estimate-text)",
        sheet: "var(--sheet)",
        "sheet-ink": "var(--sheet-ink)",
      },
      fontFamily: {
        sans: ["var(--font-archivo)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        input: "6px",
        button: "8px",
        sheet: "2px",
      },
      spacing: {
        // brief scale: 4, 8, 12, 16, 24, 32, 48, 72
        18: "72px",
      },
      maxWidth: { content: "1120px" },
    },
  },
  plugins: [],
};

export default config;
