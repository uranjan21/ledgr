/**
 * Semantic theme contract — what components actually consume.
 * The palette/radii values themselves live in the consuming app (see
 * `PaletteShape`/`RadiiScale`) — this file only defines the shape every
 * app's theme object must satisfy, plus the structural tokens shared by all.
 */
import { typography, spacing, shadow, border, motion, zIndex, breakpoint } from './tokens';
import type { PaletteShape, RadiiScale } from './tokens';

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
  palette:      PaletteShape;
  typography:   typeof typography;
  spacing:      typeof spacing;
  radii:        RadiiScale;
  /** Alias for `radii` — convenience shorthand */
  radius:       RadiiScale;
  shadow:       typeof shadow;
  border:       typeof border;
  motion:       typeof motion;
  zIndex:       typeof zIndex;
  breakpoint:   typeof breakpoint;
}

/**
 * Brand values (palette, radii, lightTheme, darkTheme) are NOT exported from
 * this package — each consuming app defines its own, matching the `Theme`
 * shape above. Structural tokens (typography, spacing, shadow, ...) are
 * already exported from `./tokens`. See frontend/src/theme/ for Ledgr's
 * concrete theme.
 */
