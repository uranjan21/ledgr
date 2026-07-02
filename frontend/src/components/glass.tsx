/**
 * Glass kit — a scoped glassmorphism layer for the redesigned workflow pages
 * (Documents, WhatsApp). Frosted translucent surfaces over a soft teal/gold
 * aurora backdrop, keeping the brand DNA (teal #114b3f / gold #c8a449, Fraunces
 * headings, Archivo body).
 *
 * Deliberately NOT wired into the shared MasterDetail primitives — those stay
 * flat/clay so out-of-scope pages (Billing, etc.) are unaffected. Only pages
 * that opt into the glass redesign import from here.
 *
 * Scroll model: page-native. GLeft is sticky with its own internal list scroll;
 * GRightHeader is sticky; GBody has no inner scroll — the page scrolls.
 */
import styled, { css } from 'styled-components';

/* ── Core frosted-surface mixin ──────────────────────────────────────── */
export const glassSurface = css`
  background: rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.55);
  box-shadow: 0 10px 34px rgba(8, 39, 32, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.6);
`;

const glassSubtle = css`
  background: rgba(255, 255, 255, 0.40);
  backdrop-filter: blur(12px) saturate(140%);
  -webkit-backdrop-filter: blur(12px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.45);
`;

/* ── Page wrapper + aurora backdrop ──────────────────────────────────── */
export const GlassPage = styled.div`
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};
  isolation: isolate;

  /* Aurora — teal + gold blooms on the warm cream base. Sits behind everything
     (z-index 0) so frosted surfaces have real pixels to blur. */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background:
      radial-gradient(62% 52% at 12% -4%, rgba(17, 75, 63, 0.16), transparent 68%),
      radial-gradient(52% 46% at 104% 14%, rgba(200, 164, 73, 0.15), transparent 70%),
      radial-gradient(46% 44% at 86% 108%, rgba(17, 75, 63, 0.10), transparent 72%),
      radial-gradient(40% 40% at 30% 118%, rgba(200, 164, 73, 0.08), transparent 72%),
      #f2f1ec;
  }

  /* Everything the page renders lifts above the aurora. */
  & > * {
    position: relative;
    z-index: 1;
  }

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;

/* ── Glass hero (page header) ────────────────────────────────────────── */
export const GlassHero = styled.div`
  ${glassSurface}
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[5]}`};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[4]};
  flex-wrap: wrap;
`;
export const GlassHeroIcon = styled.div`
  width: 46px; height: 46px; flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.lg};
  display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, ${({ theme }) => theme.color.primary}, ${({ theme }) => theme.color.primary + 'cc'});
  color: ${({ theme }) => theme.color.primaryForeground};
  box-shadow: 0 6px 18px rgba(17, 75, 63, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.25);
  & svg { width: 22px; height: 22px; }
`;
export const GlassHeroText = styled.div`
  flex: 1; min-width: 0;
  & .eyebrow {
    margin: 0; font-size: 11px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.12em; color: ${({ theme }) => theme.color.primary};
  }
  & h1 {
    margin: 2px 0 0;
    font-family: ${({ theme }) => theme.typography.fontFamily.serif};
    font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
    font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
    color: ${({ theme }) => theme.color.foreground};
    line-height: 1.1;
  }
  & p {
    margin: 4px 0 0; font-size: 13px; color: ${({ theme }) => theme.color.mutedForeground};
    max-width: 62ch;
  }
`;
export const GlassHeroActions = styled.div`
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]}; flex-wrap: wrap;
  margin-left: auto;
`;

/* ── Segmented glass tab control ─────────────────────────────────────── */
export const GlassSegmented = styled.div`
  ${glassSubtle}
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: inset 0 1px 2px rgba(8, 39, 32, 0.05);
  flex-wrap: wrap;
`;
export const GlassTab = styled.button<{ $active: boolean }>`
  display: inline-flex; align-items: center; gap: 6px;
  padding: 7px 14px;
  border: none; cursor: pointer;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: 13px; font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  font-family: inherit;
  white-space: nowrap;
  transition: background 160ms ease, color 160ms ease, box-shadow 160ms ease;
  color: ${({ theme, $active }) => ($active ? theme.color.primary : theme.color.mutedForeground)};
  background: ${({ $active }) => ($active ? 'rgba(255,255,255,0.85)' : 'transparent')};
  box-shadow: ${({ $active }) => ($active ? '0 2px 8px rgba(8,39,32,0.10)' : 'none')};
  & svg { width: 15px; height: 15px; }
  &:hover { color: ${({ theme }) => theme.color.primary}; background: ${({ $active }) => ($active ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)')}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
export const GlassTabCount = styled.span<{ $tone?: 'warning' | 'primary' }>`
  font-size: 10px; font-weight: 800; padding: 1px 6px; border-radius: 9999px;
  font-variant-numeric: tabular-nums;
  ${({ theme, $tone }) => {
    const c = $tone === 'warning' ? theme.color.warning : theme.color.primary;
    return `background: ${c}22; color: ${c};`;
  }}
`;

/* ── Master-detail (glass) ───────────────────────────────────────────── */
export const GShell = styled.div`
  ${glassSurface}
  display: flex;
  align-items: flex-start;
  border-radius: ${({ theme }) => theme.radii.xl};
  overflow: visible;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-direction: column;
    align-items: stretch;
  }
`;

export const GLeft = styled.div`
  width: 300px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-right: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.28);
  border-radius: ${({ theme }) => theme.radii.xl} 0 0 ${({ theme }) => theme.radii.xl};

  position: sticky;
  top: 0;
  max-height: 100vh;
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    position: relative;
    width: 100%;
    border-right: none;
    border-bottom: 1px solid rgba(255, 255, 255, 0.5);
    border-radius: ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl} 0 0;
    max-height: 300px;
  }
`;
export const GLeftTop = styled.div`
  padding: ${({ theme }) => theme.spacing[3]};
  border-bottom: 1px solid rgba(255, 255, 255, 0.5);
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;
export const GLeftTitle = styled.p`
  margin: 0;
  font-size: 11px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.color.mutedForeground};
`;
export const GSearchWrap = styled.div`
  position: relative;
  & svg.s { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; pointer-events: none; }
  & input {
    width: 100%; box-sizing: border-box;
    padding: 8px 10px 8px 30px;
    border-radius: ${({ theme }) => theme.radii.md};
    border: 1px solid rgba(255, 255, 255, 0.6);
    background: rgba(255, 255, 255, 0.55);
    font-size: 13px; font-family: inherit; color: ${({ theme }) => theme.color.foreground};
    &::placeholder { color: ${({ theme }) => theme.color.mutedForeground}; }
    &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 1px; }
  }
`;
export const GList = styled.div`
  flex: 1;
  overflow-y: auto;
  scrollbar-width: thin;
`;
export const GRow = styled.button<{ $selected: boolean }>`
  width: 100%;
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[3]}`};
  cursor: pointer; text-align: left; font: inherit;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.4);
  border-left: 3px solid ${({ theme, $selected }) => ($selected ? theme.color.primary : 'transparent')};
  background: ${({ $selected }) => ($selected ? 'rgba(255,255,255,0.7)' : 'transparent')};
  transition: background 140ms ease;
  &:hover { background: ${({ $selected }) => ($selected ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.4)')}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: -2px; }
`;
export const GAvatar = styled.div`
  width: 32px; height: 32px; border-radius: ${({ theme }) => theme.radii.md};
  background: linear-gradient(135deg, ${({ theme }) => theme.color.primary + '26'}, ${({ theme }) => theme.color.accent + '20'});
  color: ${({ theme }) => theme.color.primary};
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; flex-shrink: 0;
`;
export const GRowInfo = styled.div`flex: 1; min-width: 0;`;
export const GRowName = styled.p`
  margin: 0; font-size: 13px; font-weight: 500;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: ${({ theme }) => theme.color.foreground};
`;
export const GRowMeta = styled.p`margin: 1px 0 0; font-size: 11px; color: ${({ theme }) => theme.color.mutedForeground};`;
export const GRowBadge = styled.span<{ $tone: 'success' | 'warning' | 'destructive' | 'muted' }>`
  font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 9999px; flex-shrink: 0; white-space: nowrap;
  ${({ theme, $tone }) => {
    const c = { success: theme.color.success, warning: theme.color.warning, destructive: theme.color.destructive, muted: theme.color.mutedForeground }[$tone];
    return `background: ${c}1f; color: ${c}; border: 1px solid ${c}3a;`;
  }}
`;

export const GRight = styled.div`
  flex: 1; min-width: 0;
  display: flex; flex-direction: column;
  overflow: clip;
  border-radius: 0 ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl} 0;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    border-radius: 0 0 ${({ theme }) => theme.radii.xl} ${({ theme }) => theme.radii.xl};
  }
`;
export const GRightHeader = styled.div`
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[5]}`};
  border-bottom: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.45);
  backdrop-filter: blur(14px) saturate(150%);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 2;

  @media (max-width: 639px) {
    padding: ${({ theme }) => theme.spacing[3]};
    & > * { flex-wrap: wrap !important; align-items: flex-start !important; }
  }
`;
export const GRightTitle = styled.h2`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
  color: ${({ theme }) => theme.color.foreground};
`;
export const GStatRow = styled.div`display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[3]}; flex-wrap: wrap;`;
export const GStatPill = styled.span<{ $tone?: 'success' | 'warning' | 'info' | 'destructive' | 'muted' }>`
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 12px; font-weight: 600;
  padding: 3px 10px; border-radius: 9999px;
  ${({ theme, $tone }) => {
    const c = {
      success: theme.color.success, warning: theme.color.warning, info: theme.color.info,
      destructive: theme.color.destructive, muted: theme.color.mutedForeground,
    }[$tone ?? 'muted'];
    return `background: ${c}18; color: ${c}; border: 1px solid ${c}30;`;
  }}
  & svg { width: 13px; height: 13px; }
`;
export const GBody = styled.div`
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex; flex-direction: column; gap: ${({ theme }) => theme.spacing[3]};
`;
export const GEmpty = styled.div`
  display: flex; align-items: center; justify-content: center; min-height: 360px;
`;

/* ── Inner glass card / group (for grouped content inside GBody) ─────── */
export const GlassCard = styled.div`
  ${glassSubtle}
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;
export const GlassGroupHeader = styled.div<{ $hue?: string }>`
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  background: rgba(255, 255, 255, 0.35);
  & .g-icon {
    width: 24px; height: 24px; border-radius: ${({ theme }) => theme.radii.sm};
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    background: ${({ $hue, theme }) => ($hue ?? theme.color.primary) + '22'};
    color: ${({ $hue, theme }) => $hue ?? theme.color.primary};
    & svg { width: 13px; height: 13px; }
  }
  & .g-label { font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.foreground}; }
`;
export const GlassItemRow = styled.div`
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  border-top: 1px solid rgba(255, 255, 255, 0.4);
  transition: background 120ms ease;
  & > .grow { flex: 1; min-width: 0; }
  &:hover { background: rgba(255, 255, 255, 0.35); }

  @media (max-width: 639px) {
    flex-wrap: wrap; align-items: flex-start;
    & > .grow { flex: 1 0 calc(100% - 40px); max-width: calc(100% - 40px); }
  }
`;

/* ── Glass data table (aligned grid; sticky header; page-native scroll) ─ */
export const GlassTableShell = styled.div`
  ${glassSurface}
  border-radius: ${({ theme }) => theme.radii.xl};
  overflow: clip;
`;
export const GlassTableScroll = styled.div`
  overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch;
`;
export const GlassTableHeader = styled.div<{ $cols: string; $minWidth?: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `11px ${theme.spacing[4]}`};
  align-items: center;
  ${({ $minWidth }) => $minWidth && `min-width: ${$minWidth};`}
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(12px) saturate(150%);
  -webkit-backdrop-filter: blur(12px) saturate(150%);
  border-bottom: 1px solid rgba(255, 255, 255, 0.55);
  font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  color: ${({ theme }) => theme.color.mutedForeground};
  position: sticky; top: 0; z-index: 1;
  & > * { min-width: 0; display: flex; align-items: center; }
`;
export const GlassRow = styled.div<{ $cols: string; $minWidth?: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `11px ${theme.spacing[4]}`};
  align-items: center;
  ${({ $minWidth }) => $minWidth && `min-width: ${$minWidth};`}
  border-top: 1px solid rgba(255, 255, 255, 0.4);
  transition: background 120ms ease;
  & > * { min-width: 0; }
  &:hover { background: rgba(255, 255, 255, 0.4); }
`;
