/**
 * Chart colours.
 *
 * Recharts renders SVG and needs literal colour strings — it can't consume the
 * styled-components theme or `var(--…)` in every prop. That's why these live
 * here as values rather than as theme tokens, and it's why chart colours kept
 * getting hardcoded ad-hoc inside feature components. Import from this module
 * instead of writing a hex in a chart.
 *
 * Everything here is derived from `palette` so charts move with the brand.
 */
import { palette } from './tokens';

/** Generic categorical series (revenue by month, counts by type, …). */
export const chartSeries = [
  palette.teal[700],  // brand primary
  palette.teal[500],
  palette.gold[500],  // accent
  palette.blue[600],
  palette.teal[900],
] as const;

/**
 * GST filing workflow statuses, ordered as the work actually progresses:
 * nothing yet → chasing the client → data in hand → verified → filing → done.
 *
 * Deliberately a *progression*, not six unrelated hues: neutral while blocked,
 * amber while waiting on someone, blue once we hold the data, teal as it moves
 * through our own pipeline, green only at genuinely-filed. A CA should be able
 * to read the pipeline chart without consulting the legend.
 */
export const filingStatusColors: Record<string, string> = {
  pending_data:       palette.neutral[400],
  data_requested:     palette.amber[500],
  data_received:      palette.blue[500],
  data_verified:      palette.teal[400],
  filing_in_progress: palette.teal[500],
  filed:              palette.green[600],
};

/** Fallback for an unrecognised status key. */
export const filingStatusFallback = palette.neutral[400];

/** Filed-vs-pending stacked bars. Green reads as "done", red as "outstanding". */
export const filedColor = palette.green[600];
export const pendingColor = palette.red[500];
