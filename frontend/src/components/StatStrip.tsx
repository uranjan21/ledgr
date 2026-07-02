/**
 * StatStrip — the shared KPI/stat strip, extracted from Filing Hub's KpiGrid so
 * every page shows stats the same way: one joined card, cells split by hairline
 * borders, icon tile + Fraunces value + muted label. Responsive to 2 columns
 * below the sm breakpoint.
 *
 * Cells can be static, or clickable filter toggles (onClick + active) — the
 * Compliance deadline stats use that to filter by status. Optional `total`
 * (dim "/ N" suffix) and `progress` (thin bar) mirror Filing's richer cells.
 */
import React from 'react';
import styled from 'styled-components';

export type StatTone = 'success' | 'warning' | 'info' | 'primary' | 'destructive' | 'muted';

const TONE_COLOR: Record<StatTone, string> = {
  success:     'var(--ledgr-success)',
  warning:     'var(--ledgr-warning)',
  info:        'var(--ledgr-info)',
  primary:     'var(--ledgr-primary)',
  destructive: 'var(--ledgr-destructive)',
  muted:       'var(--ledgr-muted-foreground)',
};

export interface StatItem {
  icon: React.ReactNode;
  value: React.ReactNode;
  label: React.ReactNode;
  tone?: StatTone;
  /** Dim "/ N" suffix after the value (e.g. filed / total). */
  total?: React.ReactNode;
  /** 0–100; renders a thin progress bar under the label. */
  progress?: number;
  /** Makes the cell a clickable filter toggle. */
  onClick?: () => void;
  active?: boolean;
  title?: string;
}

const Grid = styled.div<{ $cols: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols}, 1fr);
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const Cell = styled.div<{ $active?: boolean; $clickable: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border: none;
  border-right: 1px solid ${({ theme }) => theme.color.border};
  width: 100%;
  text-align: left;
  font: inherit;
  background: ${({ theme, $active }) => ($active ? theme.color.primary + '0d' : 'transparent')};
  box-shadow: ${({ theme, $active }) => ($active ? `inset 0 -2px 0 ${theme.color.primary}` : 'none')};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  transition: background ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:last-child { border-right: none; }

  ${({ $clickable, theme }) => $clickable && `
    &:hover { background: ${theme.color.muted}55; }
    &:focus-visible { outline: 2px solid ${theme.color.ring}; outline-offset: -2px; }
  `}

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    &:nth-child(2n) { border-right: none; }
    &:nth-child(-n + 2) { border-bottom: 1px solid ${({ theme }) => theme.color.border}; }
  }
`;

const IconTile = styled.div<{ $tone: StatTone }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ $tone }) => TONE_COLOR[$tone] + '18'};
  color: ${({ $tone }) => TONE_COLOR[$tone]};
  & svg { width: 18px; height: 18px; }
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

const ValueRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 4px;
`;

const Value = styled.span<{ $tone: StatTone }>`
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: ${({ $tone }) => TONE_COLOR[$tone]};
`;

const Total = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-variant-numeric: tabular-nums;
`;

const StatLabelText = styled.span`
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const ProgressBar = styled.div`
  height: 4px;
  width: 100%;
  margin-top: 3px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 9999px;
  overflow: hidden;
`;
const ProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => Math.min(Math.max($pct, 0), 100)}%;
  background: ${({ theme }) => theme.color.success};
  border-radius: 9999px;
  transition: width 0.4s ${({ theme }) => theme.motion.easing.standard};
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;

export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <Grid $cols={items.length}>
      {items.map((it, i) => {
        const tone = it.tone ?? 'primary';
        const clickable = !!it.onClick;
        return (
          <Cell
            key={i}
            as={clickable ? 'button' : 'div'}
            type={clickable ? 'button' : undefined}
            $clickable={clickable}
            $active={it.active}
            onClick={it.onClick}
            title={it.title}
            aria-pressed={clickable ? !!it.active : undefined}
          >
            <IconTile $tone={tone}>{it.icon}</IconTile>
            <Body>
              <ValueRow>
                <Value $tone={tone}>{it.value}</Value>
                {it.total != null && <Total>{it.total}</Total>}
              </ValueRow>
              <StatLabelText>{it.label}</StatLabelText>
              {it.progress != null && <ProgressBar><ProgressFill $pct={it.progress} /></ProgressBar>}
            </Body>
          </Cell>
        );
      })}
    </Grid>
  );
}
