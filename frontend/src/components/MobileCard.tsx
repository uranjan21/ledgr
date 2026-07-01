/**
 * Premium responsive table → card primitives.
 *
 * DESIGN PRINCIPLES (Apple/Material 3/Linear quality):
 * - Collapsed by default: one compact summary line — client name + status.
 *   The CA scans quickly; detail is one tap away, not always visible.
 * - On expand: clean label · value pairs, labels 11px muted (NOT uppercase),
 *   values 13px, a very faint hairline between fields — not heavy boxes.
 * - Card shell: rounded, subtle shadow, no thick borders.
 * - Actions: icon-only row, compact touch targets.
 * - Zero magic numbers — all values from theme tokens.
 *
 * Usage:
 *   <CollapsibleMobileCard
 *     leading={<Avatar …>}
 *     title="Sharma Traders"
 *     subtitle="GSTR-3B · Jun 2026"          // optional
 *     trailing={<Badge tone="warning">…</Badge>}  // optional
 *   >
 *     <CardField label="Doc status"><Select …/></CardField>
 *     <CardField label="Filing"><Select …/></CardField>
 *     <CardActions><ActionBtn …/></CardActions>
 *   </CollapsibleMobileCard>
 */
import { useState, type ReactNode } from 'react';
import styled, { css } from 'styled-components';
import { ChevronDown } from 'lucide-react';

/* ── Breakpoint constant ─────────────────────────────────────────────── */

export const MOBILE_MAX = '639px';

/**
 * Mix into any desktop-only table element (TableHeader / TableRow)
 * so it vanishes below the sm breakpoint.
 */
export const hideBelowSm = css`
  @media (max-width: ${MOBILE_MAX}) { display: none !important; }
`;

/* ── Shell ───────────────────────────────────────────────────────────── */

const Shell = styled.div`
  display: none;

  @media (max-width: ${MOBILE_MAX}) {
    display: block;
    background: ${({ theme }) => theme.color.card};
    border-radius: 5px;
    border: 1px solid ${({ theme }) => theme.color.border};
    /* Gentle depth — not heavy, just enough to lift off the page */
    box-shadow: 0 1px 3px rgba(0,0,0,0.06), 0 0 0 0.5px rgba(0,0,0,0.03);
    overflow: hidden;
  }
`;

/* ── Tappable header (always visible) ───────────────────────────────── */

const Header = styled.button`
  /* Reset */
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  width: 100%;
  padding: ${({ theme }) => `11px ${theme.spacing[3]}`};
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background 120ms ease;

  &:active {
    background: ${({ theme }) => theme.color.muted + '88'};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.ring};
    outline-offset: -2px;
  }
`;

const TitleBlock = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
`;

const Title = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.foreground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
  line-height: 1.3;
`;

const Subtitle = styled.span`
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
  line-height: 1.3;
`;

const Trail = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ChevronWrap = styled.div<{ $open: boolean }>`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  color: ${({ theme }) => theme.color.mutedForeground};
  transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
  transform: ${({ $open }) => ($open ? 'rotate(180deg)' : 'rotate(0deg)')};

  & svg { width: 14px; height: 14px; display: block; }
`;

/* ── Expandable body ─────────────────────────────────────────────────── */

const Body = styled.div`
  border-top: 1px solid ${({ theme }) => theme.color.border};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]} ${theme.spacing[3]}`};
  display: flex;
  flex-direction: column;
`;

/* ── Field ───────────────────────────────────────────────────────────── */

const FieldWrap = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  min-height: 34px;
  padding: 2px 0;

  & + & {
    border-top: 1px solid ${({ theme }) => theme.color.border + '55'};
  }
`;

const FieldLbl = styled.span`
  /* NOT uppercase — premium apps don't shout their labels */
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  flex-shrink: 0;
  white-space: nowrap;
`;

const FieldVal = styled.div<{ $grow?: boolean }>`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.foreground};
  text-align: right;
  min-width: 0;
  flex: ${({ $grow }) => ($grow ? '1' : 'initial')};
  justify-content: flex-end;

  /* Full-width controls (Select, etc.) when $grow */
  ${({ $grow }) => $grow && css`
    & > * { width: 100%; }
  `}
`;

/* ── Actions bar ─────────────────────────────────────────────────────── */

const ActionsBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
  padding-top: ${({ theme }) => theme.spacing[2]};
  margin-top: ${({ theme }) => theme.spacing[1]};
  border-top: 1px solid ${({ theme }) => theme.color.border + '55'};
`;

/* ── CollapsibleMobileCard ───────────────────────────────────────────── */

interface Props {
  /** 28–32 px square avatar, icon box, etc. */
  leading?: ReactNode;
  /** Primary bold text (client name, invoice #, filing title) */
  title: ReactNode;
  /** Secondary muted line under the title (period, client, subtype) */
  subtitle?: ReactNode;
  /** Right side: one or two compact status badges */
  trailing?: ReactNode;
  /** Start open instead of collapsed */
  defaultOpen?: boolean;
  /** CardField + CardActions children to show when expanded */
  children: ReactNode;
}

export function CollapsibleMobileCard({
  leading, title, subtitle, trailing, defaultOpen = false, children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Shell>
      <Header
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        {leading}
        <TitleBlock>
          <Title>{title}</Title>
          {subtitle && <Subtitle>{subtitle}</Subtitle>}
        </TitleBlock>
        {trailing && <Trail>{trailing}</Trail>}
        <ChevronWrap $open={open}><ChevronDown /></ChevronWrap>
      </Header>

      {open && <Body>{children}</Body>}
    </Shell>
  );
}

/* ── CardField ───────────────────────────────────────────────────────── */

export function CardField({
  label, children, grow = false,
}: { label: string; children: ReactNode; grow?: boolean }) {
  return (
    <FieldWrap>
      <FieldLbl>{label}</FieldLbl>
      <FieldVal $grow={grow}>{children}</FieldVal>
    </FieldWrap>
  );
}

/* ── CardActions ─────────────────────────────────────────────────────── */

export const CardActions = ActionsBar;

/* ── Legacy exports (kept for any unsupported usages; prefer above) ─── */
export const MobileCard = Shell;
export const MobileCardTop = Header;
export const MobileField = FieldWrap;
export const MobileActions = ActionsBar;
