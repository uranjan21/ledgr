/**
 * MasterDetail — the shared two-panel "tracker" shell.
 *
 * Left  : a searchable, optionally multi-selectable list of entities (clients).
 * Right : the selected entity's detail — a header with stat pills + grouped,
 *         collapsible sections of rows.
 *
 * Scroll model (page-native): MDShell has no fixed height. The app's main
 * content area (Layout's overflow-y: auto container) is the scroll root. MDLeft
 * is sticky so the client navigator stays in view as you scroll through the
 * right panel's content; MDList has its own internal scroll so 1000+ clients
 * are accessible without an enormous left column. MDRight grows to its natural
 * height — the page scrolls through detail rows. MDRightHeader is sticky so
 * the client name / stat pills stay anchored above the detail content.
 */
import styled from 'styled-components';

/* ── Shell ────────────────────────────────────────────────────────────── */
export const MDShell = styled.div`
  display: flex;
  align-items: flex-start;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  overflow: visible;
  box-shadow: ${({ theme }) => theme.shadow.sm};
  background: ${({ theme }) => theme.color.card};

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-direction: column;
    align-items: stretch;
  }
`;

/* ── Left: entity list ── */
export const MDLeft = styled.div`
  width: 300px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-right: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '30'};
  border-radius: ${({ theme }) => theme.radii.xl} 0 0 ${({ theme }) => theme.radii.xl};

  /* Sticky: stays in view while the right panel scrolls. Own overflow:hidden
     lets MDList scroll internally for large client lists. */
  position: sticky;
  top: 0;
  max-height: 100vh;
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    position: relative;
    width: 100%;
    border-right: none;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    border-radius: ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl} 0 0;
    max-height: 260px;
  }
`;

export const MDLeftTop = styled.div`
  padding: ${({ theme }) => theme.spacing[3]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

export const MDLeftTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

export const MDSearchWrap = styled.div`
  position: relative;
  & svg.s { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 13px; height: 13px; color: ${({ theme }) => theme.color.mutedForeground}; pointer-events: none; }
`;

export const MDList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

export const MDRow = styled.div<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[3]}`};
  cursor: pointer;
  border-bottom: 1px solid ${({ theme }) => theme.color.border + '66'};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '12' : 'transparent'};
  border-left: 3px solid ${({ theme, $selected }) => $selected ? theme.color.primary : 'transparent'};
  transition: background 120ms ease;
  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '12' : theme.color.muted + '40'}; }
`;

export const MDCheckbox = styled.input`
  width: 14px; height: 14px; cursor: pointer; flex-shrink: 0;
  accent-color: ${({ theme }) => theme.color.primary};
`;

export const MDAvatar = styled.div`
  width: 30px; height: 30px; border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary + '18'};
  color: ${({ theme }) => theme.color.primary};
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 700; flex-shrink: 0;
`;

export const MDRowInfo = styled.div`flex: 1; min-width: 0;`;
export const MDRowName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
`;
export const MDRowMeta = styled.p`margin: 1px 0 0; font-size: 10px; color: ${({ theme }) => theme.color.mutedForeground};`;

/** Pill on the right of each list row: tone-coded by urgency. */
export const MDRowBadge = styled.span<{ $tone: 'success' | 'warning' | 'destructive' | 'muted' }>`
  font-size: 10px; font-weight: 700; padding: 1px 7px; border-radius: 9999px; flex-shrink: 0;
  white-space: nowrap;
  ${({ theme, $tone }) => {
    const c = { success: theme.color.success, warning: theme.color.warning, destructive: theme.color.destructive, muted: theme.color.mutedForeground }[$tone];
    return `background: ${c}1a; color: ${c}; border: 1px solid ${c}40;`;
  }}
`;

export const MDBulkBar = styled.div`
  padding: ${({ theme }) => theme.spacing[2]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.primary + '0A'};
`;

/* ── Right: detail ── */
export const MDRight = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  /* overflow: clip clips border-radius corners without creating a scroll container,
     so position:sticky on MDRightHeader works relative to the page scroll root. */
  overflow: clip;
  border-radius: 0 ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl} 0;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    border-radius: 0 0 ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl};
  }
`;
export const MDRightHeader = styled.div`
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[5]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.card};
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 2;

  @media (max-width: 639px) {
    padding: ${({ theme }) => theme.spacing[3]};
    & > * {
      flex-wrap: wrap !important;
      align-items: flex-start !important;
    }
  }
`;
export const MDRightTitle = styled.h2`
  margin: 0 0 2px;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;
export const MDStatRow = styled.div`display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[4]}; flex-wrap: wrap;`;
export const MDStatPill = styled.span<{ $tone?: 'success' | 'warning' | 'info' | 'destructive' | 'muted' }>`
  display: inline-flex; align-items: center; gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $tone }) => ({
    success: theme.color.success, warning: theme.color.warning, info: theme.color.info,
    destructive: theme.color.destructive, muted: theme.color.mutedForeground,
  }[$tone ?? 'muted'])};
  & svg { width: 12px; height: 12px; }
`;
export const MDRightBody = styled.div`
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

/* ── Grouped section ── */
export const MDGroup = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;
export const MDGroupHeader = styled.button<{ $hue?: string }>`
  width: 100%; display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '50'};
  border: none; cursor: pointer; text-align: left; transition: background 120ms ease;
  &:hover { background: ${({ theme }) => theme.color.muted + '80'}; }
  & .g-icon {
    width: 22px; height: 22px; border-radius: ${({ theme }) => theme.radii.sm};
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    background: ${({ $hue, theme }) => ($hue ?? theme.color.primary) + '20'};
    color: ${({ $hue, theme }) => $hue ?? theme.color.primary};
    & svg { width: 12px; height: 12px; }
  }
  & .g-label { flex: 1; font-size: ${({ theme }) => theme.typography.fontSize.sm}; font-weight: ${({ theme }) => theme.typography.fontWeight.semibold}; }
  & svg.chevron { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; }
`;
export const MDItemRow = styled.div`
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `9px ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border + '80'};
  transition: background 120ms ease;
  & > .grow { flex: 1; min-width: 0; }
  &:hover { background: ${({ theme }) => theme.color.muted + '30'}; }

  @media (max-width: 639px) {
    flex-wrap: wrap;
    padding: ${({ theme }) => theme.spacing[3]};
    align-items: flex-start;

    & > .grow {
      flex: 1 0 calc(100% - 40px);
      max-width: calc(100% - 40px);
    }

    & > button,
    & > a,
    & > span[class] {
      flex-shrink: 0;
    }
  }
`;

export const MDEmptyRight = styled.div`
  display: flex; align-items: center; justify-content: center; min-height: 320px;
`;
