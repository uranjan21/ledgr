/**
 * Semantic theme — what components actually consume.
 * Maps raw palette tokens into role-based names.
 * Swap the right-hand side to rebrand without changing any component.
 */
import { palette, typography, spacing, radii, shadow, border, motion, zIndex, breakpoint } from './tokens';

export interface SemanticColor {
  /* Surfaces */
  background:          string;
  foreground:          string;
  card:                string;
  cardForeground:      string;
  popover:             string;
  popoverForeground:   string;
  muted:               string;
  mutedForeground:     string;

  /* Brand */
  primary:             string;
  primaryForeground:   string;
  primaryHover:        string;
  accent:              string;
  accentForeground:    string;

  /* States */
  destructive:         string;
  destructiveForeground: string;
  success:             string;
  successForeground:   string;
  warning:             string;
  warningForeground:   string;
  info:                string;
  infoForeground:      string;

  /* Lines + focus */
  border:              string;
  input:               string;
  ring:                string;
  overlay:             string;
}

export interface Theme {
  name:         'light' | 'dark' | string;
  color:        SemanticColor;
  /** Raw design palette — use for bespoke brand panels that need specific tones */
  palette:      typeof palette;
  typography:   typeof typography;
  spacing:      typeof spacing;
  radii:        typeof radii;
  /** Alias for `radii` — convenience shorthand */
  radius:       typeof radii;
  shadow:       typeof shadow;
  border:       typeof border;
  motion:       typeof motion;
  zIndex:       typeof zIndex;
  breakpoint:   typeof breakpoint;
}

/* ── Light theme (Ledgr default) ─────────────────────────────────────── */

export const lightTheme: Theme = {
  name: 'light',
  palette,
  radius: radii,
  color: {
    background:           '#f5f4f1', // near-white warm tint — cards still lift, no mud
    foreground:           palette.neutral[900],
    card:                 palette.neutral[0],
    cardForeground:       palette.neutral[900],
    popover:              palette.neutral[0],
    popoverForeground:    palette.neutral[900],
    muted:                '#e7e2d4', // subtle fills, table headers, zebra
    mutedForeground:      palette.neutral[600],

    primary:              palette.teal[700],
    primaryForeground:    palette.neutral[0],
    primaryHover:         palette.teal[800],
    accent:               palette.gold[500],
    accentForeground:     palette.neutral[900],

    destructive:          palette.red[600],
    destructiveForeground:palette.neutral[0],
    success:              palette.green[600],
    successForeground:    palette.neutral[0],
    warning:              palette.amber[500],
    warningForeground:    palette.neutral[900],
    info:                 palette.blue[600],
    infoForeground:       palette.neutral[0],

    border:               '#d8d3c6', // crisper, de-yellowed hairline
    input:                '#cfc9ba',
    ring:                 palette.teal[700],
    overlay:              'rgba(8, 39, 32, 0.45)',
  },
  typography,
  spacing,
  radii,
  shadow,
  border,
  motion,
  zIndex,
  breakpoint,
};


/* ── Dark theme ──────────────────────────────────────────────────────── */

export const darkTheme: Theme = {
  ...lightTheme,
  name: 'dark',
  color: {
    background:           palette.neutral[950],
    foreground:           palette.neutral[100],
    card:                 palette.neutral[900],
    cardForeground:       palette.neutral[100],
    popover:              palette.neutral[900],
    popoverForeground:    palette.neutral[100],
    muted:                palette.neutral[800],
    mutedForeground:      palette.neutral[400],

    primary:              palette.teal[400],
    primaryForeground:    palette.neutral[950],
    primaryHover:         palette.teal[300],
    accent:               palette.gold[400],
    accentForeground:     palette.neutral[950],

    destructive:          palette.red[500],
    destructiveForeground:palette.neutral[100],
    success:              palette.green[500],
    successForeground:    palette.neutral[950],
    warning:              palette.amber[500],
    warningForeground:    palette.neutral[950],
    info:                 palette.blue[500],
    infoForeground:       palette.neutral[0],

    border:               palette.neutral[800],
    input:                palette.neutral[800],
    ring:                 palette.teal[400],
    overlay:              'rgba(0, 0, 0, 0.65)',
  },
};
