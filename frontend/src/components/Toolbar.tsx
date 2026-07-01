/**
 * Shared toolbar kit — one consistent search + filter + action bar across pages.
 *
 *   <CmdBar>
 *     <SearchField value={q} onChange={setQ} placeholder="Search…" />
 *     <FilterMenu label="Status" value={s} onChange={setS} options={…} />
 *     <ToolbarSpacer />
 *     <Button>…</Button>
 *   </CmdBar>
 */
import { useState, useRef, useEffect } from 'react';
import type { ReactElement } from 'react';
import styled from 'styled-components';
import { Input } from '@ledgr/ui';
import { Search, ChevronDown, Check } from 'lucide-react';

/* ── Layout ─────────────────────────────────────────────────────────── */

export const CmdBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
  padding: ${({ theme }) => theme.spacing[2]};
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-wrap: nowrap;
  }

  /* On mobile the toolbar becomes a single horizontally-scrolling strip so all
     filters are visible without wrapping to multiple rows. This is the standard
     mobile pattern (e.g. Linear, Notion filters). Invisible scrollbar keeps it clean. */
  @media (max-width: 639px) {
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    &::-webkit-scrollbar { display: none; }
    /* Fade the right edge to hint at more content off-screen */
    -webkit-mask-image: linear-gradient(to right, black calc(100% - 24px), transparent 100%);
    mask-image:         linear-gradient(to right, black calc(100% - 24px), transparent 100%);
  }
`;

export const ToolbarSpacer = styled.div`
  display: none;
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    display: block;
    flex: 1;
  }
`;

/* ── Search field ───────────────────────────────────────────────────── */

const SearchWrap = styled.div`
  position: relative;
  flex: 1 1 160px;
  min-width: 140px;
  max-width: 340px;

  /* Fixed compact width in the horizontal-scroll strip on mobile */
  @media (max-width: 639px) {
    flex: 0 0 160px;
    min-width: 160px;
    max-width: 160px;
  }
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

export function SearchField({
  value, onChange, placeholder = 'Search…',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <SearchWrap>
      <SearchIcon aria-hidden="true" />
      <Input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ paddingLeft: 36 }} />
    </SearchWrap>
  );
}

/* ── Filter dropdown pill ───────────────────────────────────────────── */

const FilterMenuWrap = styled.div`
  position: relative;
  flex-shrink: 0;
`;

const FilterMenuBtn = styled.button<{ $open: boolean; $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme, $open, $active }) =>
    $open || $active ? theme.color.primary : theme.color.border};
  background: ${({ theme, $open, $active }) =>
    $open ? theme.color.primary + '08' : $active ? theme.color.primary + '0D' : theme.color.card};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  cursor: pointer;
  white-space: nowrap;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { border-color: ${({ theme }) => theme.color.primary}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }

  & .lbl { color: ${({ theme }) => theme.color.mutedForeground}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
  & .val {
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.foreground};
  }
  & .chev { width: 13px; height: 13px; color: ${({ theme }) => theme.color.mutedForeground}; transition: transform 150ms ease; }
  & .chev.open { transform: rotate(180deg); }
`;

const FilterMenuPanel = styled.div<{ $open: boolean }>`
  position: absolute;
  top: calc(100% + ${({ theme }) => theme.spacing[2]});
  left: 0;
  z-index: 50;
  min-width: 200px;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.md};
  padding: ${({ theme }) => theme.spacing[1]};
  display: flex;
  flex-direction: column;
  gap: 1px;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transform: ${({ $open }) => ($open ? 'translateY(0)' : 'translateY(-6px)')};
  transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
`;

const MenuOption = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[2]}`};
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0F' : 'transparent'};
  color: ${({ theme, $selected }) => $selected ? theme.color.primary : theme.color.foreground};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-weight: ${({ theme, $selected }) => $selected ? theme.typography.fontWeight.medium : theme.typography.fontWeight.regular};
  cursor: pointer;
  text-align: left;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '15' : theme.color.muted}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: -2px; }
  & > svg:first-child { width: 14px; height: 14px; flex-shrink: 0; }
  & .chk { margin-left: auto; width: 14px; height: 14px; flex-shrink: 0; }
`;

export interface FilterOption { value: string; label: string; icon?: ReactElement }

/** Compact toolbar dropdown: shows "Label: Value ▾", opens a radio-style menu. */
export function FilterMenu({
  label, value, options, onChange,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const current = options.find(o => o.value === value) ?? options[0];
  const active = value !== 'all';

  return (
    <FilterMenuWrap ref={ref}>
      <FilterMenuBtn type="button" $open={open} $active={active} onClick={() => setOpen(v => !v)} aria-expanded={open}>
        <span className="lbl">{label}</span>
        <span className="val">{current?.label}</span>
        <ChevronDown className={open ? 'chev open' : 'chev'} />
      </FilterMenuBtn>
      <FilterMenuPanel $open={open} role="listbox">
        {options.map(opt => (
          <MenuOption
            key={opt.value}
            type="button"
            role="option"
            aria-selected={opt.value === value}
            $selected={opt.value === value}
            onClick={() => { onChange(opt.value); setOpen(false); }}
          >
            {opt.icon ?? <span style={{ width: 14, height: 14, flexShrink: 0 }} />}
            {opt.label}
            {opt.value === value && <Check className="chk" />}
          </MenuOption>
        ))}
      </FilterMenuPanel>
    </FilterMenuWrap>
  );
}
