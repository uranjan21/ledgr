/**
 * Structural design tokens — raw values shared by every consuming app.
 * Never consumed directly by components. Mapped into semantic theme below.
 *
 * Brand-specific tokens (palette colors, radii values) are NOT defined here —
 * each consuming app authors its own and satisfies the `PaletteShape`/`RadiiScale`
 * shapes exported from `./theme`. This file only owns tokens that are structural
 * (spacing, typography scale, shadow shapes, motion curves) rather than brand.
 */

/* ── Typography ──────────────────────────────────────────────────────── */

export const typography = {
  fontFamily: {
    sans: "'Archivo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    serif: "'Fraunces', Georgia, 'Times New Roman', serif",
    mono: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace",
  },
  fontSize: {
    xs: "0.75rem", // 12
    sm: "0.8125rem", // 13
    base: "0.875rem", // 14
    md: "1rem", // 16
    lg: "1.125rem", // 18
    xl: "1.25rem", // 20
    "2xl": "1.5rem", // 24
    "3xl": "1.875rem", // 30
    "4xl": "2.25rem", // 36
  },
  fontWeight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  lineHeight: {
    tight: 1.2,
    snug: 1.35,
    normal: 1.5,
    relaxed: 1.7,
  },
  letterSpacing: {
    tight: "-0.01em",
    normal: "0",
    wide: "0.04em",
    wider: "0.08em",
  },
} as const;

/* ── Space scale (4-pt grid) ─────────────────────────────────────────── */

export const spacing = {
  0: "0",
  1: "4px",
  2: "8px",
  3: "12px",
  4: "16px",
  5: "20px",
  6: "24px",
  7: "28px",
  8: "32px",
  10: "40px",
  12: "48px",
  16: "64px",
  20: "80px",
  24: "96px",
} as const;

/* ── Shadows ─────────────────────────────────────────────────────────── */

export const shadow = {
  none: "none",
  xs: "0 1px 2px rgba(15, 23, 42, 0.04)",
  sm: "0 2px 4px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)",
  md: "0 4px 12px rgba(15, 23, 42, 0.08), 0 2px 4px rgba(15, 23, 42, 0.04)",
  lg: "0 12px 24px rgba(15, 23, 42, 0.10), 0 4px 8px rgba(15, 23, 42, 0.06)",
  xl: "0 24px 48px rgba(15, 23, 42, 0.14), 0 8px 16px rgba(15, 23, 42, 0.08)",
  ring: "0 0 0 3px var(--ring-color, rgba(17, 75, 63, 0.20))",
  clay: "8px 8px 16px rgba(0,0,0,0.06), inset 4px 4px 8px rgba(255, 255, 255, 0.25), inset -4px -4px 8px rgba(0, 0, 0, 0.05)",
  clayActive:
    "4px 4px 8px rgba(0,0,0,0.04), inset 6px 6px 12px rgba(255, 255, 255, 0.15), inset -6px -6px 12px rgba(0, 0, 0, 0.08)",
  claySunken:
    "inset 4px 4px 8px rgba(0, 0, 0, 0.06), inset -4px -4px 8px rgba(255, 255, 255, 0.25)",
} as const;

/* ── Borders ─────────────────────────────────────────────────────────── */

export const border = {
  thin: "1px",
  normal: "1px",
  thick: "2px",
} as const;

/* ── Motion ──────────────────────────────────────────────────────────── */

export const motion = {
  duration: {
    instant: "0ms",
    fast: "120ms",
    normal: "200ms",
    slow: "320ms",
  },
  easing: {
    standard: "cubic-bezier(0.2, 0, 0, 1)",
    enter: "cubic-bezier(0, 0, 0.2, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
    emphasis: "cubic-bezier(0.2, 0, 0, 1.4)",
  },
} as const;

/* ── Z-index scale ───────────────────────────────────────────────────── */

export const zIndex = {
  hide: -1,
  base: 0,
  dropdown: 100,
  sticky: 200,
  overlay: 1000,
  modal: 1100,
  popover: 1200,
  toast: 1300,
  tooltip: 1400,
} as const;

/* ── Breakpoints (mobile-first) ──────────────────────────────────────── */

export const breakpoint = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
} as const;

export const tokens = {
  typography,
  spacing,
  shadow,
  border,
  motion,
  zIndex,
  breakpoint,
} as const;

export type Tokens = typeof tokens;

/* ── Brand token shapes ──────────────────────────────────────────────────
 * Each consuming app supplies concrete values for these. Kept generic here
 * (no hardcoded color-family names or radius cap) so the package stays
 * plug-and-play across brands.
 * ────────────────────────────────────────────────────────────────────── */

/** A numeric color scale, e.g. `{ 50: '#...', 500: '#...', 900: '#...' }`. */
export type ColorScale = Record<number, string>;

/** An app's full raw palette — one ColorScale per color family. */
export type PaletteShape = Record<string, ColorScale>;

/** An app's corner-radius scale. */
export type RadiiScale = {
  none: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  "2xl": string;
  full: string;
};
