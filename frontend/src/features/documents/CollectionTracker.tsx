import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { DOC_COLLECTION_STATUS_OPTIONS } from '@/lib/selectIcons';
import type { DocumentChecklistItem, Client } from '@/types';
import styled, { css } from 'styled-components';
import {
  Card, Badge, Button, Input, Select, Dialog, Tooltip, Stack, EmptyState, Skeleton, SegmentedControl,
} from '@ledgr/ui';
import {
  ClipboardList, CheckCircle2, Clock, Bell, BanIcon, Search,
  Send, RefreshCw, Users, FileCheck, AlertTriangle, ChevronDown,
  ChevronRight, Mail, Filter, Sparkles, Package, ArrowRight,
} from 'lucide-react';

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, {
  label: string; tone: 'success' | 'warning' | 'info' | 'neutral';
  icon: typeof CheckCircle2; desc: string; nextLabel: string;
}> = {
  received:       { label: 'Received',  tone: 'success', icon: CheckCircle2, desc: 'Document has been collected',           nextLabel: 'Reminded' },
  pending:        { label: 'Pending',   tone: 'warning', icon: Clock,        desc: 'Waiting for client to provide',         nextLabel: 'Received' },
  reminded:       { label: 'Reminded',  tone: 'info',    icon: Bell,         desc: 'Reminder sent, awaiting response',      nextLabel: 'N/A' },
  not_applicable: { label: 'N/A',       tone: 'neutral', icon: BanIcon,      desc: 'Not applicable for this client',        nextLabel: 'Pending' },
};

const STATUS_CYCLE = ['pending', 'received', 'reminded', 'not_applicable'];

const STATUS_COLORS = {
  received:       { bg: '#ecfdf5', border: '#a7f3d0', color: '#059669' },
  pending:        { bg: '#fffbeb', border: '#fde68a', color: '#d97706' },
  reminded:       { bg: '#eff6ff', border: '#bfdbfe', color: '#2563eb' },
  not_applicable: { bg: '#f9fafb', border: '#e5e7eb', color: '#9ca3af' },
};

// ── Shared layout ─────────────────────────────────────────────────────────────
const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
`;

// ── KPI Strip (matches CompliancePage / ClientDetailPage pattern) ─────────────
const StatStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: hidden;

  @media (min-width: 640px) {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const StatCell = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-right: 1px solid ${({ theme }) => theme.color.border};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  /* Mobile 2-col: bottom row no bottom border, right column no right border */
  &:nth-child(n+3) { border-bottom: none; }
  &:nth-child(even) { border-right: none; }

  @media (min-width: 640px) {
    border-bottom: none;
    &:nth-child(even) { border-right: 1px solid ${({ theme }) => theme.color.border}; }
    &:last-child { border-right: none; }
  }
`;

const StatIcon = styled.div<{ $tone: 'primary' | 'success' | 'warning' | 'info' | 'muted' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 15px; height: 15px; }

  ${({ theme, $tone }) => {
    if ($tone === 'muted') return css`background: ${theme.color.muted}; color: ${theme.color.mutedForeground};`;
    const colors: Record<string, string> = {
      primary: theme.color.primary,
      success: theme.color.success,
      warning: theme.color.warning,
      info:    theme.color.info,
    };
    const c = colors[$tone];
    return css`background: ${c}18; color: ${c};`;
  }}
`;

const StatCellValue = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.foreground};
`;

const StatCellLabel = styled.p`
  margin: 2px 0 0;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
`;

// ── Progress bar ──────────────────────────────────────────────────────────────
const ProgressCard = styled(Card)`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
`;

const ProgressHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;

  span:first-child {
    font-size: 0.875rem;
    font-weight: 500;
    color: ${({ theme }) => theme.color.foreground};
  }

  span:last-child {
    font-size: 0.875rem;
    font-weight: 700;
    color: ${({ theme }) => theme.color.primary};
  }
`;

const ProgressTrack = styled.div`
  width: 100%;
  height: 8px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 9999px;
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  background: ${({ theme }) => theme.color.success};
  border-radius: 9999px;
  transition: width 300ms ease;
`;

const ProgressHint = styled.p`
  font-size: 0.625rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 4px 0 0;
`;

// ── Toolbar ───────────────────────────────────────────────────────────────────
const Toolbar = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const FilterRow = styled.div`
  /* Desktop default: single flex row */
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};

  /* Mobile only: search full-width, two selects side-by-side below */
  @media (max-width: 639px) {
    display: grid;
    grid-template-columns: 1fr 1fr;

    & > *:first-child {
      grid-column: 1 / -1;
    }
  }
`;

const ActionRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;

  @media (min-width: 640px) {
    max-width: 256px;
  }

  svg {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.mutedForeground};
    pointer-events: none;
  }
`;


// ── Status chip ───────────────────────────────────────────────────────────────
const StatusChip = styled.span<{ $status: string }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.6875rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 9999px;
  border: 1px solid;

  svg {
    width: 12px;
    height: 12px;
  }

  ${({ $status }) => {
    const c = STATUS_COLORS[$status as keyof typeof STATUS_COLORS] || STATUS_COLORS.pending;
    return css`
      background: ${c.bg};
      border-color: ${c.border};
      color: ${c.color};
    `;
  }}
`;

// ── Client group ──────────────────────────────────────────────────────────────
const GroupWrap = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.xl};
  overflow: hidden;
`;

const GroupHeader = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted}60;
  border: none;
  cursor: pointer;
  text-align: left;
  transition: background 150ms ease;

  &:hover {
    background: ${({ theme }) => theme.color.muted};
  }
`;

const ClientAvatar = styled.div`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.primary}18;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 700;
  color: ${({ theme }) => theme.color.primary};
  flex-shrink: 0;
`;

const ClientName = styled.span`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
`;

const ClientCount = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin-left: 8px;
`;

const GroupProgressTrack = styled.div`
  width: 96px;
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 9999px;
  overflow: hidden;
`;

const GroupProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  background: ${({ $pct, theme }) =>
    $pct === 100 ? theme.color.success :
    $pct > 50    ? theme.color.warning :
                   theme.color.destructive};
  border-radius: 9999px;
  transition: width 300ms ease;
`;

const PctText = styled.span`
  font-size: 0.75rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.mutedForeground};
  width: 32px;
`;

const ItemRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  transition: background 150ms ease;

  &:hover {
    background: ${({ theme }) => theme.color.muted}40;
  }

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.mutedForeground};
    flex-shrink: 0;
  }
`;

const ItemLabel = styled.p`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ItemMeta = styled.p<{ $tone?: 'success' | 'muted' }>`
  font-size: 0.625rem;
  margin: 2px 0 0;
  color: ${({ $tone, theme }) =>
    $tone === 'success' ? theme.color.success : theme.color.mutedForeground};
`;

const StatusCycleBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radius.md};
  border: none;
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  transition: background 150ms ease;

  &:hover {
    background: ${({ theme }) => theme.color.border};
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

// ── Matrix view ───────────────────────────────────────────────────────────────
const MatrixWrap = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.xl};
  overflow: hidden;
`;

const MatrixScroll = styled.div`
  overflow-x: auto;
`;

const MatrixTable = styled.table`
  width: 100%;
  font-size: 0.875rem;
  border-collapse: collapse;
`;

const MatrixTh = styled.th`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[2]}`};
  background: ${({ theme }) => theme.color.muted}80;
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.color.mutedForeground};
  text-align: center;
  min-width: 88px;

  &:first-child {
    text-align: left;
    min-width: 176px;
    position: sticky;
    left: 0;
    z-index: 10;
    padding-left: ${({ theme }) => theme.spacing[4]};
  }
`;

const MatrixTd = styled.td`
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[2]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  text-align: center;

  &:first-child {
    position: sticky;
    left: 0;
    z-index: 5;
    background: ${({ theme }) => theme.color.card};
    text-align: left;
    padding-left: ${({ theme }) => theme.spacing[4]};
  }
`;

const MatrixRow = styled.tr`
  &:hover ${MatrixTd} {
    background: ${({ theme }) => theme.color.muted}30;
    &:first-child {
      background: ${({ theme }) => theme.color.card};
    }
  }
`;

const CellBtn = styled.button<{ $status: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radius.lg};
  border: 2px solid;
  cursor: pointer;
  transition: transform 150ms ease, box-shadow 150ms ease;

  &:hover {
    transform: scale(1.1);
    box-shadow: ${({ theme }) => theme.shadow.md};
  }

  &:active {
    transform: scale(0.95);
  }

  svg {
    width: 16px;
    height: 16px;
  }

  ${({ $status }) => {
    const c = STATUS_COLORS[$status as keyof typeof STATUS_COLORS] || STATUS_COLORS.pending;
    return css`
      background: ${c.bg};
      border-color: ${c.border};
      color: ${c.color};
    `;
  }}
`;

const MatrixLegend = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[4]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted}40;
  border-top: 1px solid ${({ theme }) => theme.color.border};
`;

const LegendLabel = styled.span`
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const LegendItem = styled.span<{ $status: string }>`
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.6875rem;
  color: ${({ $status }) => STATUS_COLORS[$status as keyof typeof STATUS_COLORS]?.color || '#9ca3af'};

  svg {
    width: 12px;
    height: 12px;
  }
`;

// ── Dialogs ───────────────────────────────────────────────────────────────────
const InfoBanner = styled.div<{ $tone: 'success' | 'warning' | 'info' }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radius.lg};
  font-size: 0.875rem;

  svg {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
  }

  ${({ $tone, theme }) => {
    switch ($tone) {
      case 'success': return css`background: ${theme.color.success}10; color: ${theme.color.success};`;
      case 'warning': return css`background: ${theme.color.warning}10; color: ${theme.color.warning};`;
      case 'info':    return css`background: ${theme.color.info}10;    color: ${theme.color.info};`;
    }
  }}
`;

const HintText = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  line-height: 1.5;
`;

const ReminderDetailList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
  max-height: 192px;
  overflow-y: auto;
`;

const ReminderDetail = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding-bottom: ${({ theme }) => theme.spacing[2]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: 0.875rem;

  &:last-child {
    border-bottom: none;
  }
`;

const ReminderAvatar = styled.div`
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.primary}18;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.625rem;
  font-weight: 700;
  color: ${({ theme }) => theme.color.primary};
  flex-shrink: 0;
  margin-top: 2px;
`;

const StyledLabel = styled.label`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.foreground};
  display: block;
  margin-bottom: 4px;
`;

// ── Loading / empty ───────────────────────────────────────────────────────────
const LoadingWrap = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => `${theme.spacing[12]} 0`};
  gap: ${({ theme }) => theme.spacing[2]};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-size: 0.875rem;

  svg {
    width: 16px;
    height: 16px;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

// ── Sub-components ────────────────────────────────────────────────────────────
function StatusChipUI({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  return (
    <StatusChip $status={status}>
      <Icon /> {cfg.label}
    </StatusChip>
  );
}

function ClientGroup({ clientName, items, onUpdateStatus }: {
  clientName: string;
  items: DocumentChecklistItem[];
  onUpdateStatus: (id: string, status: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const received = items.filter(i => i.status === 'received').length;
  const total = items.length;
  const pct = total > 0 ? Math.round((received / total) * 100) : 0;

  return (
    <GroupWrap>
      <GroupHeader onClick={() => setOpen(o => !o)}>
        <Stack direction="row" gap="sm" align="center">
          <ClientAvatar>{clientName.charAt(0)}</ClientAvatar>
          <div>
            <ClientName>{clientName}</ClientName>
            <ClientCount>{received}/{total} received</ClientCount>
          </div>
        </Stack>
        <Stack direction="row" gap="sm" align="center">
          <GroupProgressTrack>
            <GroupProgressFill $pct={pct} />
          </GroupProgressTrack>
          <PctText>{pct}%</PctText>
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </Stack>
      </GroupHeader>

      {open && items.map(item => {
        const idx = STATUS_CYCLE.indexOf(item.status);
        const nextStatus = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];

        return (
          <ItemRow key={item.id}>
            <Stack direction="row" gap="sm" align="center" style={{ minWidth: 0, flex: 1 }}>
              <FileCheck />
              <div style={{ minWidth: 0 }}>
                <ItemLabel>{item.label}</ItemLabel>
                {item.last_reminded_at && (
                  <ItemMeta>Last reminded: {new Date(item.last_reminded_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</ItemMeta>
                )}
                {item.received_date && (
                  <ItemMeta $tone="success">Received: {new Date(item.received_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</ItemMeta>
                )}
              </div>
            </Stack>

            <Stack direction="row" gap="xs" align="center">
              <StatusChipUI status={item.status} />
              <Tooltip content={`Click to mark as ${STATUS_CONFIG[nextStatus]?.label}`} side="left">
                <StatusCycleBtn onClick={() => onUpdateStatus(item.id, nextStatus)}>
                  <ChevronRight />
                </StatusCycleBtn>
              </Tooltip>
            </Stack>
          </ItemRow>
        );
      })}
    </GroupWrap>
  );
}

function MatrixView({ items, onUpdateStatus }: {
  items: DocumentChecklistItem[];
  onUpdateStatus: (id: string, status: string) => void;
}) {
  const clientMap = new Map<string, string>();
  const docTypes = new Set<string>();
  items.forEach(item => {
    if (item.client_name) clientMap.set(item.client_id, item.client_name);
    docTypes.add(item.doc_type);
  });
  const clients = Array.from(clientMap.entries());
  const types = Array.from(docTypes);

  const lookup = new Map<string, DocumentChecklistItem>();
  items.forEach(item => { lookup.set(`${item.client_id}|${item.doc_type}`, item); });

  const typeLabels: Record<string, string> = {};
  items.forEach(item => { typeLabels[item.doc_type] = item.label; });

  return (
    <MatrixWrap>
      <MatrixScroll>
        <MatrixTable>
          <thead>
            <tr>
              <MatrixTh>Client</MatrixTh>
              {types.map(t => (
                <MatrixTh key={t}>
                  <Tooltip content={typeLabels[t] || t} side="top">
                    <span style={{ cursor: 'default' }}>
                      {(typeLabels[t] || t).replace(/[()]/g, '').split(' ').map((word, i) => (
                        <span key={i} style={{ display: 'block' }}>{word}</span>
                      ))}
                    </span>
                  </Tooltip>
                </MatrixTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {clients.map(([cid, cname]) => (
              <MatrixRow key={cid}>
                <MatrixTd>
                  <Stack direction="row" gap="xs" align="center">
                    <ClientAvatar style={{ width: 24, height: 24, fontSize: '0.625rem' }}>{cname.charAt(0)}</ClientAvatar>
                    <span style={{ fontSize: '0.875rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 128 }}>{cname}</span>
                  </Stack>
                </MatrixTd>

                {types.map(t => {
                  const item = lookup.get(`${cid}|${t}`);
                  if (!item) {
                    return (
                      <MatrixTd key={t}>
                        <Tooltip content={`${typeLabels[t] || t} — not tracked for ${cname}`} side="top">
                          <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, color: '#d1d5db', cursor: 'default', fontSize: '1rem' }}>—</span>
                        </Tooltip>
                      </MatrixTd>
                    );
                  }

                  const cfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
                  const Icon = cfg.icon;
                  const idx = STATUS_CYCLE.indexOf(item.status);
                  const nextStatus = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];

                  return (
                    <MatrixTd key={t}>
                      <Tooltip
                        content={`${cfg.label} — click to mark as ${STATUS_CONFIG[nextStatus]?.label}`}
                        side="top"
                      >
                        <CellBtn $status={item.status} onClick={() => onUpdateStatus(item.id, nextStatus)}>
                          <Icon />
                        </CellBtn>
                      </Tooltip>
                    </MatrixTd>
                  );
                })}
              </MatrixRow>
            ))}
          </tbody>
        </MatrixTable>
      </MatrixScroll>

      <MatrixLegend>
        <LegendLabel>Legend:</LegendLabel>
        {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
          <LegendItem key={key} $status={key}>
            <cfg.icon /> {cfg.label}
          </LegendItem>
        ))}
      </MatrixLegend>
    </MatrixWrap>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export function CollectionTracker() {
  const [period, setPeriod]                     = useState('FY 2025-26');
  const [statusFilter, setStatusFilter]         = useState('all');
  const [search, setSearch]                     = useState('');
  const [viewMode, setViewMode]                 = useState<'list' | 'matrix'>('matrix');
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [showReminderDialog, setShowReminderDialog] = useState(false);
  const [generatePeriod, setGeneratePeriod]     = useState('FY 2025-26');
  const [reminderResult, setReminderResult]     = useState<{
    reminded_count: number; clients_notified: number;
    details: Array<{ client_name: string; documents: string[] }>;
  } | null>(null);

  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery<DocumentChecklistItem[]>({
    queryKey: ['document-checklist', period, statusFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (period) p.set('period', period);
      if (statusFilter !== 'all') p.set('status', statusFilter);
      return api.get(`/document-checklist?${p.toString()}`);
    },
  });

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/document-checklist/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['document-checklist'] }),
  });

  const generate = useMutation({
    mutationFn: (body: { period: string }) => api.post('/document-checklist/generate', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-checklist'] });
      setShowGenerateDialog(false);
    },
  });

  const bulkRemind = useMutation({
    mutationFn: (body: { checklist_ids?: string[] }) =>
      api.post<{ reminded_count: number; clients_notified: number; details: Array<{ client_name: string; documents: string[] }> }>('/document-checklist/bulk-remind', body),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['document-checklist'] });
      setReminderResult(data);
    },
  });

  const filtered = search
    ? items.filter(i =>
        i.client_name?.toLowerCase().includes(search.toLowerCase()) ||
        i.label.toLowerCase().includes(search.toLowerCase())
      )
    : items;

  const grouped = new Map<string, DocumentChecklistItem[]>();
  filtered.forEach(item => {
    const key = item.client_name || 'Unknown';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(item);
  });

  const total     = items.length;
  const received  = items.filter(i => i.status === 'received').length;
  const pending   = items.filter(i => i.status === 'pending').length;
  const reminded  = items.filter(i => i.status === 'reminded').length;
  const pendingItems = items.filter(i => i.status === 'pending' || i.status === 'reminded');
  const pct = total > 0 ? Math.round((received / total) * 100) : 0;

  return (
    <Wrap>
      {/* KPI strip — matches CompliancePage / ClientDetailPage pattern */}
      <StatStrip>
        <Tooltip content="Total documents tracked across all clients for this period" side="bottom">
          <StatCell>
            <StatIcon $tone="primary"><Package /></StatIcon>
            <div>
              <StatCellValue>{total}</StatCellValue>
              <StatCellLabel>Total Required</StatCellLabel>
            </div>
          </StatCell>
        </Tooltip>
        <Tooltip content="Documents already submitted by clients" side="bottom">
          <StatCell>
            <StatIcon $tone="success"><CheckCircle2 /></StatIcon>
            <div>
              <StatCellValue>{received}</StatCellValue>
              <StatCellLabel>Received</StatCellLabel>
            </div>
          </StatCell>
        </Tooltip>
        <Tooltip content="Documents not yet received — clients need to submit these" side="bottom">
          <StatCell>
            <StatIcon $tone="warning"><Clock /></StatIcon>
            <div>
              <StatCellValue>{pending}</StatCellValue>
              <StatCellLabel>Pending</StatCellLabel>
            </div>
          </StatCell>
        </Tooltip>
        <Tooltip content="Reminders sent, awaiting client response" side="bottom">
          <StatCell>
            <StatIcon $tone="info"><Bell /></StatIcon>
            <div>
              <StatCellValue>{reminded}</StatCellValue>
              <StatCellLabel>Reminded</StatCellLabel>
            </div>
          </StatCell>
        </Tooltip>
      </StatStrip>

      {/* Collection rate progress */}
      {total > 0 && (
        <ProgressCard>
          <ProgressHeader>
            <span>Collection Rate</span>
            <span>{pct}%</span>
          </ProgressHeader>
          <ProgressTrack><ProgressFill $pct={pct} /></ProgressTrack>
          <ProgressHint>{received} of {total} documents collected for {period}</ProgressHint>
        </ProgressCard>
      )}

      {/* Toolbar */}
      <Toolbar>
        {/* Row 1: search + filters — all same size (sm = 32px) */}
        <FilterRow>
          <SearchWrap>
            <Search />
            <Input
              placeholder="Search client or document…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              size="sm"
              style={{ paddingLeft: 32 }}
            />
          </SearchWrap>

          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            fullWidth={false}
            size="sm"
            options={DOC_COLLECTION_STATUS_OPTIONS}
            style={{ width: 148 }}
          />

          <Select
            value={period}
            onChange={setPeriod}
            fullWidth={false}
            size="sm"
            options={[
              { value: 'FY 2025-26', label: 'FY 2025-26' },
              { value: 'FY 2024-25', label: 'FY 2024-25' },
              { value: 'Q1 2025',    label: 'Q1 2025' },
              { value: 'Q2 2025',    label: 'Q2 2025' },
            ]}
            style={{ width: 140 }}
          />
        </FilterRow>

        {/* Row 2: view toggle + action buttons */}
        <ActionRow>
          <SegmentedControl
            value={viewMode}
            onChange={setViewMode}
            size="sm"
            aria-label="View mode"
            options={[
              { value: 'list',   icon: <Users size={14} />,        label: 'By Client' },
              { value: 'matrix', icon: <ClipboardList size={14} />, label: 'Matrix' },
            ]}
          />

          <Stack direction="row" gap={2} style={{ marginLeft: 'auto' }}>
            <Tooltip content="Creates standard document requirements for all active clients" side="bottom">
              <Button variant="outline" size="sm" onClick={() => setShowGenerateDialog(true)}>
                <Sparkles size={14} style={{ marginRight: 6 }} /> Generate Checklist
              </Button>
            </Tooltip>
            <Tooltip
              content={pendingItems.length > 0
                ? `${pendingItems.length} pending documents across clients will be reminded`
                : 'No pending documents to remind — all collected!'}
              side="bottom"
            >
              <Button size="sm" onClick={() => setShowReminderDialog(true)} disabled={pendingItems.length === 0}>
                <Send size={14} style={{ marginRight: 6 }} />
                Bulk Remind
                {pendingItems.length > 0 && (
                  <Badge tone="neutral" size="sm" style={{ marginLeft: 6 }}>{pendingItems.length}</Badge>
                )}
              </Button>
            </Tooltip>
          </Stack>
        </ActionRow>
      </Toolbar>

      {/* Content */}
      {isLoading ? (
        <LoadingWrap><RefreshCw /> Loading collection tracker…</LoadingWrap>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={48} />}
          title="No document checklist found"
          description='Click "Generate Checklist" to create a document collection tracker for all clients.'
          action={{ label: 'Generate Now', onClick: () => setShowGenerateDialog(true) }}
        />
      ) : viewMode === 'matrix' ? (
        <MatrixView items={filtered} onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })} />
      ) : (
        <Stack gap="sm">
          {Array.from(grouped.entries()).map(([clientName, clientItems]) => (
            <ClientGroup
              key={clientName}
              clientName={clientName}
              items={clientItems}
              onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })}
            />
          ))}
        </Stack>
      )}

      {/* Generate Dialog */}
      <Dialog
        open={showGenerateDialog}
        onClose={() => setShowGenerateDialog(false)}
        title="Generate Document Checklist"
        size="md"
      >
        <Stack gap="md">
          <div>
            <StyledLabel>Period</StyledLabel>
            <Input
              value={generatePeriod}
              onChange={e => setGeneratePeriod(e.target.value)}
              placeholder="e.g. FY 2025-26"
            />
          </div>
          <HintText>
            This will generate standard document requirements (Form 16, Bank Statement, PAN, etc.) for{' '}
            {clients.filter((c: Client) => c.status === 'active').length} active clients.
            Existing items for the same period won't be duplicated.
          </HintText>
          <Stack direction="row" gap="sm" justify="flex-end">
            <Button variant="outline" onClick={() => setShowGenerateDialog(false)}>Cancel</Button>
            <Button onClick={() => generate.mutate({ period: generatePeriod })} loading={generate.isPending}>
              <Sparkles size={14} style={{ marginRight: 6 }} /> Generate
            </Button>
          </Stack>
        </Stack>
      </Dialog>

      {/* Bulk Remind Dialog */}
      <Dialog
        open={showReminderDialog}
        onClose={() => { setShowReminderDialog(false); setReminderResult(null); }}
        title="Bulk Document Reminder"
        size="md"
      >
        {reminderResult ? (
          <Stack gap="md">
            <InfoBanner $tone="success">
              <CheckCircle2 />
              <span>{reminderResult.reminded_count} reminders queued for {reminderResult.clients_notified} clients</span>
            </InfoBanner>
            <ReminderDetailList>
              {reminderResult.details.map((d, i) => (
                <ReminderDetail key={i}>
                  <ReminderAvatar>{d.client_name.charAt(0)}</ReminderAvatar>
                  <div>
                    <p style={{ fontSize: '0.875rem', fontWeight: 500, margin: '0 0 2px' }}>{d.client_name}</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ledgr-muted-foreground)', margin: 0 }}>{d.documents.join(', ')}</p>
                  </div>
                </ReminderDetail>
              ))}
            </ReminderDetailList>
            <Button fullWidth onClick={() => { setShowReminderDialog(false); setReminderResult(null); }}>Done</Button>
          </Stack>
        ) : (
          <Stack gap="md">
            <InfoBanner $tone="warning">
              <AlertTriangle />
              <span>{pendingItems.length} pending documents across multiple clients</span>
            </InfoBanner>
            <HintText>
              This will mark all pending/reminded items as "reminded" and log the reminder timestamp.
              In production, this would trigger WhatsApp/Email notifications to each client.
            </HintText>
            <Stack direction="row" gap="sm" justify="flex-end">
              <Button variant="outline" onClick={() => setShowReminderDialog(false)}>Cancel</Button>
              <Button onClick={() => bulkRemind.mutate({})} loading={bulkRemind.isPending}>
                <Send size={14} style={{ marginRight: 6 }} /> Send Reminders
              </Button>
            </Stack>
          </Stack>
        )}
      </Dialog>
    </Wrap>
  );
}
