/**
 * Ledgr's brand tokens — raw palette + radii values.
 * These satisfy @ledgr/ui's `PaletteShape`/`RadiiScale` shapes but are owned
 * here, not in the package, so the package stays plug-and-play across brands.
 * To rebrand: change values here, nothing in packages/ledgr-ui needs to change.
 */
import type { PaletteShape, RadiiScale } from '@ledgr/ui';

/* ── Palette ─────────────────────────────────────────────────────────── */

export const palette = {
  // Ledgr brand — bay leaf (key kept as "teal" so existing references don't churn)
  teal: {
    50: "#f1f4ed",
    100: "#dfe6d6",
    200: "#c5d2b7",
    300: "#a8ba94",
    400: "#8da279",
    500: "#78905f",
    600: "#6a8052",
    700: "#5c7048", // brand primary
    800: "#485839",
    900: "#333f29",
  },
  gold: {
    50: "#fbf5e6",
    100: "#f4e5b9",
    200: "#ecd58a",
    300: "#e4c45c",
    400: "#dab73f",
    500: "#c8a449", // accent
    600: "#a8893a",
    700: "#7e6628",
    800: "#544216",
    900: "#2c2208",
  },
  cream: {
    50: "#fbf9f3",
    100: "#f4f1e9", // background
    200: "#ebe6d6",
    300: "#dcd5be",
    400: "#c8c0a3",
  },
  neutral: {
    0: "#ffffff",
    50: "#fafafa",
    100: "#f4f4f5",
    200: "#e4e4e7",
    300: "#d4d4d8",
    400: "#a1a1aa",
    500: "#71717a",
    600: "#52525b",
    700: "#3f3f46",
    800: "#27272a",
    900: "#18181b",
    950: "#09090b",
    1000: "#000000",
  },
  red: {
    50: "#fef2f2",
    100: "#fee2e2",
    500: "#ef4444",
    600: "#dc2626",
    700: "#b91c1c",
  },
  amber: {
    50: "#fffbeb",
    100: "#fef3c7",
    500: "#f59e0b",
    600: "#d97706",
    700: "#b45309",
  },
  green: {
    50: "#f0fdf4",
    100: "#dcfce7",
    500: "#22c55e",
    600: "#16a34a",
    700: "#15803d",
  },
  blue: {
    50: "#eff6ff",
    100: "#dbeafe",
    500: "#3b82f6",
    600: "#2563eb",
    700: "#1d4ed8",
  },
} as const satisfies PaletteShape;

/* ── Radii ───────────────────────────────────────────────────────────── */

export const radii = {
  none: "0",
  sm: "8px",
  md: "10px",
  lg: "10px",
  xl: "10px",
  "2xl": "10px",
  full: "9999px", // pills/circles (badges, avatars, toggle knobs) — not a "corner radius", stays fully round
} as const satisfies RadiiScale;
