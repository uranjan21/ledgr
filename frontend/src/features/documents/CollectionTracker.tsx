/**
 * CollectionTracker — two-panel document collection management.
 *
 * Left panel  : client list with pending-doc counts + multi-select for bulk remind.
 * Right panel : selected client's document checklist organised by service, with
 *               per-doc status controls and individual / bulk reminder actions.
 */
import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import { Stack, Badge, Button, Input, EmptyState, Skeleton, Dialog } from '@ledgr/ui';
import {
  Search, CheckCircle2, Clock, Bell, BanIcon, Send, ChevronDown, ChevronRight, BarChart2, ShieldCheck, FileText,
  Building2, Receipt, ClipboardList, Info,
} from 'lucide-react';
import { api } from '@/api/client';
import type { DocumentChecklistItem, Client } from '@/types';

/* ── Service metadata ────────────────────────────────────────────────── */

const SERVICE_META: Record<string, { label: string; Icon: React.ElementType; hue: string }> = {
  gst:   { label: 'GST Filing',        Icon: BarChart2,   hue: '#0ea5e9' },
  tds:   { label: 'TDS / TCS Returns', Icon: ShieldCheck, hue: '#8b5cf6' },
  itr:   { label: 'Income Tax Return', Icon: FileText,    hue: '#10b981' },
  roc:   { label: 'ROC / MCA Filings', Icon: Building2,   hue: '#f59e0b' },
  audit: { label: 'Tax Audit',         Icon: Receipt,     hue: '#ef4444' },
};

const SERVICE_ORDER = ['gst', 'tds', 'itr', 'roc', 'audit'];

/* ── Status config ───────────────────────────────────────────────────── */

const STATUS = {
  pending:        { label: 'Pending',   Icon: Clock,        bg: '#fffbeb', border: '#fde68a', color: '#d97706' },
  received:       { label: 'Received',  Icon: CheckCircle2, bg: '#ecfdf5', border: '#a7f3d0', color: '#059669' },
  reminded:       { label: 'Reminded',  Icon: Bell,         bg: '#eff6ff', border: '#bfdbfe', color: '#2563eb' },
  not_applicable: { label: 'N/A',       Icon: BanIcon,      bg: '#f9fafb', border: '#e5e7eb', color: '#9ca3af' },
} as const;

type StatusKey = keyof typeof STATUS;

/* ── Styled components ───────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  height: calc(100vh - 200px);
  min-height: 540px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  overflow: hidden;
  box-shadow: ${({ theme }) => theme.shadow.sm};
  background: ${({ theme }) => theme.color.card};
`;

/* ── Left: client list ── */

const ClientPanel = styled.div`
  width: 300px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-right: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '30'};
`;

const ClientPanelTop = styled.div`
  padding: ${({ theme }) => theme.spacing[3]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const ClientPanelTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const SearchWrap = styled.div`
  position: relative;
  & svg { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 13px; height: 13px; color: ${({ theme }) => theme.color.mutedForeground}; pointer-events: none; }
`;

const ClientList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const ClientRow = styled.div<{ $selected: boolean; $checked: boolean }>`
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

const ClientCheckbox = styled.input`
  width: 14px;
  height: 14px;
  cursor: pointer;
  accent-color: ${({ theme }) => theme.color.primary};
  flex-shrink: 0;
`;

const ClientAvatar = styled.div`
  width: 30px;
  height: 30px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary + '18'};
  color: ${({ theme }) => theme.color.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
`;

const ClientInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const ClientNameText = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ClientMeta = styled.p`
  margin: 1px 0 0;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const PendingBadge = styled.span<{ $count: number }>`
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 9999px;
  flex-shrink: 0;
  background: ${({ $count, theme }) => $count === 0 ? theme.color.success + '18' : '#fffbeb'};
  color: ${({ $count, theme }) => $count === 0 ? theme.color.success : '#d97706'};
  border: 1px solid ${({ $count, theme }) => $count === 0 ? theme.color.success + '33' : '#fde68a'};
`;

const BulkBar = styled.div`
  padding: ${({ theme }) => theme.spacing[2]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.primary + '0A'};
`;

/* ── Right: document detail ── */

const DocPanel = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const DocPanelHeader = styled.div`
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[5]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.card};
  flex-shrink: 0;
`;

const DocPanelName = styled.h2`
  margin: 0 0 2px;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
`;

const StatRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[4]};
  flex-wrap: wrap;
`;

const StatPill = styled.span<{ $tone?: 'success' | 'warning' | 'info' | 'muted' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $tone }) => ({
    success: theme.color.success,
    warning: '#d97706',
    info:    '#2563eb',
    muted:   theme.color.mutedForeground,
  }[$tone ?? 'muted'])};
  & svg { width: 12px; height: 12px; }
`;

const DocPanelBody = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

/* ── Service section ── */

const ServiceBlock = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const ServiceHeader = styled.button<{ $hue: string }>`
  width: 100%;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '50'};
  border: none;
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease;
  &:hover { background: ${({ theme }) => theme.color.muted + '80'}; }

  & .svc-icon {
    width: 22px;
    height: 22px;
    border-radius: ${({ theme }) => theme.radii.sm};
    display: flex;
    align-items: center;
    justify-content: center;
    background: ${({ $hue }) => $hue + '20'};
    color: ${({ $hue }) => $hue};
    flex-shrink: 0;
    & svg { width: 12px; height: 12px; }
  }
  & .svc-label {
    flex: 1;
    font-size: ${({ theme }) => theme.typography.fontSize.sm};
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  }
  & svg.chevron { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const FreqChip = styled.span`
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 9999px;
  background: ${({ theme }) => theme.color.primary + '15'};
  color: ${({ theme }) => theme.color.primary};
  text-transform: capitalize;
`;

/* ── Document row ── */

const DocRow = styled.div<{ $status: StatusKey }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `9px ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border + '80'};
  background: ${({ $status }) => $status === 'received' ? '#f0fdf4' : $status === 'not_applicable' ? '#f9fafb' : 'transparent'};
  transition: background 120ms ease;

  &:hover { background: ${({ theme, $status }) => $status === 'received' ? '#dcfce7' : $status === 'not_applicable' ? '#f3f4f6' : theme.color.muted + '30'}; }
`;

const DocStatusDot = styled.span<{ $status: StatusKey }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: ${({ $status }) => STATUS[$status]?.color ?? '#9ca3af'};
`;

const DocLabelWrap = styled.div`
  flex: 1;
  min-width: 0;
`;

const DocLabelText = styled.p<{ $faded?: boolean }>`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $faded }) => $faded ? theme.color.mutedForeground : theme.color.foreground};
  text-decoration: ${({ $faded }) => $faded ? 'line-through' : 'none'};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const DocSubText = styled.p`
  margin: 1px 0 0;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const StatusToggle = styled.button<{ $status: StatusKey }>`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 9999px;
  border: 1px solid;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: filter 120ms ease, transform 80ms ease;
  background: ${({ $status }) => STATUS[$status]?.bg};
  border-color: ${({ $status }) => STATUS[$status]?.border};
  color: ${({ $status }) => STATUS[$status]?.color};
  &:hover { filter: brightness(0.94); }
  &:active { transform: scale(0.97); }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
  & svg { width: 10px; height: 10px; }
`;

const RemindBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #2563eb;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 100ms ease;
  &:hover { background: #dbeafe; }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
  & svg { width: 10px; height: 10px; }
`;

/* ── Reminder result dialog ── */

const ResultCard = styled.div`
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: #059669;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  & svg { width: 16px; height: 16px; flex-shrink: 0; }
`;

const ClientResultRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  &:last-child { border-bottom: none; }
`;

const MiniAvatar = styled.div`
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.primary + '18'};
  color: ${({ theme }) => theme.color.primary};
  font-size: 10px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
`;

/* ── Helpers ─────────────────────────────────────────────────────────── */

function pendingCount(items: DocumentChecklistItem[]) {
  return items.filter(i => i.status === 'pending' || i.status === 'reminded').length;
}

function receivedCount(items: DocumentChecklistItem[]) {
  return items.filter(i => i.status === 'received').length;
}

/* ── Service section component ───────────────────────────────────────── */

function ServiceSection({
  serviceType, frequency, items, onUpdateStatus, onRemind, updatingId,
}: {
  serviceType: string;
  frequency: string | null;
  items: DocumentChecklistItem[];
  onUpdateStatus: (id: string, status: StatusKey) => void;
  onRemind: (ids: string[]) => void;
  updatingId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const meta = SERVICE_META[serviceType] ?? { label: serviceType, Icon: ClipboardList, hue: '#6b7280' };
  const { Icon, hue, label } = meta;

  const pending = items.filter(i => i.status === 'pending' || i.status === 'reminded');
  const received = receivedCount(items);
  const pct = items.length > 0 ? Math.round((received / items.length) * 100) : 0;

  return (
    <ServiceBlock>
      <ServiceHeader $hue={hue} onClick={() => setOpen(o => !o)} type="button">
        <div className="svc-icon"><Icon /></div>
        <span className="svc-label">{label}</span>
        {frequency && <FreqChip>{frequency}</FreqChip>}

        {/* Compact progress strip — visible even when collapsed */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
          <div style={{ width: 60, height: 4, background: '#e5e7eb', borderRadius: 9999, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: pct === 100 ? '#059669' : '#f59e0b', borderRadius: 9999, transition: 'width 300ms ease' }} />
          </div>
          <Badge tone={pending.length === 0 ? 'success' : 'warning'} size="sm">
            {received}/{items.length}
          </Badge>
          {pending.length > 0 && !open && (
            <span style={{ fontSize: 10, fontWeight: 600, color: '#d97706' }}>{pending.length} pending</span>
          )}
        </div>

        {pending.length > 0 && open && (
          <RemindBtn
            type="button"
            onClick={e => { e.stopPropagation(); onRemind(pending.map(i => i.id)); }}
          >
            <Bell /> Remind ({pending.length})
          </RemindBtn>
        )}
        {open ? <ChevronDown className="chevron" /> : <ChevronRight className="chevron" />}
      </ServiceHeader>

      {open && items.map(item => {
        const status = item.status as StatusKey;
        const StatusIcon = STATUS[status]?.Icon ?? Clock;
        const isNA = status === 'not_applicable';
        const isPending = status === 'pending' || status === 'reminded';
        const isUpdating = updatingId === item.id;

        // Status toggle cycles: pending → received → not_applicable → pending
        const cycleStatus = (): StatusKey => {
          if (status === 'pending' || status === 'reminded') return 'received';
          if (status === 'received') return 'not_applicable';
          return 'pending';
        };
        const nextLabel = status === 'pending' || status === 'reminded' ? 'Mark received' : status === 'received' ? 'Mark N/A' : 'Restore';

        return (
          <DocRow key={item.id} $status={status}>
            <DocStatusDot $status={status} />

            <DocLabelWrap>
              <Stack direction="row" align="center" gap={2}>
                <DocLabelText $faded={isNA}>{item.label}</DocLabelText>
                {item.required && !item.is_custom && (
                  <span style={{ fontSize: 10, fontWeight: 600, padding: '0 5px', borderRadius: 4, background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', flexShrink: 0 }}>Required</span>
                )}
                {item.is_custom && (
                  <span style={{ fontSize: 10, fontWeight: 600, padding: '0 5px', borderRadius: 4, background: '#faf5ff', color: '#7c3aed', border: '1px solid #ddd6fe', flexShrink: 0 }}>Custom</span>
                )}
              </Stack>
              {(item.received_date || item.last_reminded_at) && (
                <DocSubText>
                  {item.received_date && `Received ${new Date(item.received_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  {item.last_reminded_at && status === 'reminded' && `Reminded ${new Date(item.last_reminded_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
                </DocSubText>
              )}
            </DocLabelWrap>

            {/* Single toggle chip — click to advance status */}
            <StatusToggle
              $status={status}
              type="button"
              disabled={isUpdating}
              title={nextLabel}
              onClick={() => onUpdateStatus(item.id, cycleStatus())}
            >
              <StatusIcon /> {STATUS[status]?.label}
            </StatusToggle>

            {/* Remind button — only shown when action is meaningful */}
            {isPending && (
              <RemindBtn type="button" disabled={isUpdating} onClick={() => onRemind([item.id])}>
                <Bell /> Remind
              </RemindBtn>
            )}
          </DocRow>
        );
      })}
    </ServiceBlock>
  );
}

/* ── Main component ──────────────────────────────────────────────────── */

export function CollectionTracker() {
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [checkedClientIds, setCheckedClientIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [reminderResult, setReminderResult] = useState<{
    reminded_count: number;
    clients_notified: number;
    details: { client_name: string; documents: string[] }[];
  } | null>(null);
  const [pendingReminderIds, setPendingReminderIds] = useState<string[]>([]);

  const queryClient = useQueryClient();

  const { data: allItems = [], isLoading: itemsLoading } = useQuery<DocumentChecklistItem[]>({
    queryKey: ['document-checklist-all'],
    queryFn: () => api.get('/document-checklist'),
  });

  const { data: clients = [], isLoading: clientsLoading } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/document-checklist/${id}`, { status }),
    onMutate: ({ id }) => setUpdatingId(id),
    onSettled: () => setUpdatingId(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['document-checklist-all'] }),
  });

  const bulkRemind = useMutation({
    mutationFn: (ids: string[]) =>
      api.post<{ reminded_count: number; clients_notified: number; details: { client_name: string; documents: string[] }[] }>(
        '/document-checklist/bulk-remind',
        { checklist_ids: ids },
      ),
    onSuccess: data => {
      queryClient.invalidateQueries({ queryKey: ['document-checklist-all'] });
      setReminderResult(data);
    },
  });

  // Build per-client summary from all items
  const clientItemMap = useMemo(() => {
    const map = new Map<string, DocumentChecklistItem[]>();
    allItems.forEach(item => {
      if (!map.has(item.client_id)) map.set(item.client_id, []);
      map.get(item.client_id)!.push(item);
    });
    return map;
  }, [allItems]);

  // Clients that have checklist items (joined with client metadata)
  const clientsWithDocs = useMemo(() => {
    return clients
      .filter(c => clientItemMap.has(c.id))
      .filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => {
        // Sort: pending first, then alphabetical
        const pa = pendingCount(clientItemMap.get(a.id) ?? []);
        const pb = pendingCount(clientItemMap.get(b.id) ?? []);
        return pb - pa || a.name.localeCompare(b.name);
      });
  }, [clients, clientItemMap, search]);

  const selectedItems = selectedClientId ? (clientItemMap.get(selectedClientId) ?? []) : [];
  const selectedClient = clients.find(c => c.id === selectedClientId);

  // Group selected client's items by service
  const itemsByService = useMemo(() => {
    const map = new Map<string, DocumentChecklistItem[]>();
    selectedItems.forEach(item => {
      const key = item.service_type ?? 'other';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });
    return map;
  }, [selectedItems]);

  // Order services canonically
  const orderedServices = useMemo(() => {
    const ordered: string[] = [];
    SERVICE_ORDER.forEach(s => { if (itemsByService.has(s)) ordered.push(s); });
    itemsByService.forEach((_, key) => { if (!ordered.includes(key)) ordered.push(key); });
    return ordered;
  }, [itemsByService]);

  const selectedPending = selectedItems.filter(i => i.status === 'pending' || i.status === 'reminded');

  // Bulk: all pending items across checked clients
  const bulkPendingIds = useMemo(() => {
    if (checkedClientIds.size === 0) return [];
    const ids: string[] = [];
    checkedClientIds.forEach(cid => {
      (clientItemMap.get(cid) ?? [])
        .filter(i => i.status === 'pending' || i.status === 'reminded')
        .forEach(i => ids.push(i.id));
    });
    return ids;
  }, [checkedClientIds, clientItemMap]);

  const handleRemind = (ids: string[]) => {
    setPendingReminderIds(ids);
    setReminderResult(null);
    setReminderDialogOpen(true);
  };

  const toggleCheck = (e: React.MouseEvent, cid: string) => {
    e.stopPropagation();
    setCheckedClientIds(prev => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid); else next.add(cid);
      return next;
    });
  };

  const isLoading = itemsLoading || clientsLoading;

  return (
    <>
      <Shell>
        {/* ── Left: Client list ── */}
        <ClientPanel>
          <ClientPanelTop>
            <Stack direction="row" align="center" justify="between">
              <ClientPanelTitle>Clients</ClientPanelTitle>
              {clientsWithDocs.length > 0 && (
                <button
                  type="button"
                  style={{ fontSize: 11, background: 'none', border: 'none', color: 'var(--ledgr-primary)', cursor: 'pointer' }}
                  onClick={() => {
                    if (checkedClientIds.size === clientsWithDocs.length) setCheckedClientIds(new Set());
                    else setCheckedClientIds(new Set(clientsWithDocs.map(c => c.id)));
                  }}
                >
                  {checkedClientIds.size === clientsWithDocs.length ? 'Deselect all' : 'Select all'}
                </button>
              )}
            </Stack>
            <SearchWrap>
              <Search />
              <Input
                placeholder="Search clients…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ paddingLeft: 30, fontSize: 13 }}
              />
            </SearchWrap>
          </ClientPanelTop>

          <ClientList>
            {isLoading ? (
              <Stack gap={2} style={{ padding: 12 }}>
                {[1, 2, 3, 4].map(i => <Skeleton key={i} height={52} />)}
              </Stack>
            ) : clientsWithDocs.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--ledgr-muted-foreground)', fontSize: 13 }}>
                {search ? 'No clients match.' : 'No document checklists yet.\nOnboard clients with compliance services.'}
              </div>
            ) : (
              clientsWithDocs.map(client => {
                const items = clientItemMap.get(client.id) ?? [];
                const pending = pendingCount(items);
                const isSelected = selectedClientId === client.id;
                const isChecked = checkedClientIds.has(client.id);

                return (
                  <ClientRow
                    key={client.id}
                    $selected={isSelected}
                    $checked={isChecked}
                    onClick={() => setSelectedClientId(isSelected ? null : client.id)}
                  >
                    <ClientCheckbox
                      type="checkbox"
                      checked={isChecked}
                      onClick={e => toggleCheck(e, client.id)}
                      onChange={() => {}}
                    />
                    <ClientAvatar>{client.name.charAt(0).toUpperCase()}</ClientAvatar>
                    <ClientInfo>
                      <ClientNameText>{client.name}</ClientNameText>
                      <ClientMeta>{items.length} doc{items.length !== 1 ? 's' : ''} tracked</ClientMeta>
                    </ClientInfo>
                    <PendingBadge $count={pending}>
                      {pending === 0 ? '✓ All in' : `${pending} pending`}
                    </PendingBadge>
                  </ClientRow>
                );
              })
            )}
          </ClientList>

          {checkedClientIds.size > 0 && bulkPendingIds.length > 0 && (
            <BulkBar>
              <Button fullWidth size="sm" onClick={() => handleRemind(bulkPendingIds)}>
                <Send style={{ width: 13, height: 13 }} /> Remind {checkedClientIds.size} client{checkedClientIds.size !== 1 ? 's' : ''}
              </Button>
            </BulkBar>
          )}
        </ClientPanel>

        {/* ── Right: Document detail ── */}
        <DocPanel>
          {!selectedClient ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <EmptyState
                icon={<ClipboardList />}
                title={clientsWithDocs.length === 0 ? 'No checklists yet' : 'Select a client'}
                description={clientsWithDocs.length === 0
                  ? 'When you onboard a client with compliance services, their required documents will appear here.'
                  : 'Choose a client from the left panel to view and manage their document checklist.'}
              />
            </div>
          ) : (
            <>
              <DocPanelHeader>
                <Stack direction="row" align="start" justify="between" gap={3}>
                  <div>
                    <DocPanelName>{selectedClient.name}</DocPanelName>
                    <StatRow style={{ marginTop: 6 }}>
                      <StatPill $tone="success">
                        <CheckCircle2 /> {receivedCount(selectedItems)} received
                      </StatPill>
                      <StatPill $tone="warning">
                        <Clock /> {selectedPending.length} pending
                      </StatPill>
                      {selectedItems.filter(i => i.status === 'reminded').length > 0 && (
                        <StatPill $tone="info">
                          <Bell /> {selectedItems.filter(i => i.status === 'reminded').length} reminded
                        </StatPill>
                      )}
                      <StatPill $tone="muted">
                        {selectedItems.length} total docs tracked
                      </StatPill>
                    </StatRow>
                  </div>
                  {selectedPending.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => handleRemind(selectedPending.map(i => i.id))}
                    >
                      <Send style={{ width: 13, height: 13 }} />
                      Remind All Pending ({selectedPending.length})
                    </Button>
                  )}
                </Stack>
              </DocPanelHeader>

              <DocPanelBody>
                {selectedItems.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardList />}
                    title="No documents tracked"
                    description="This client has no document requirements configured. Edit their compliance profile to add services."
                  />
                ) : (
                  orderedServices.map(serviceType => {
                    const items = itemsByService.get(serviceType) ?? [];
                    const freq = items[0]?.frequency ?? null;
                    return (
                      <ServiceSection
                        key={serviceType}
                        serviceType={serviceType}
                        frequency={freq}
                        items={items}
                        onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })}
                        onRemind={handleRemind}
                        updatingId={updatingId}
                      />
                    );
                  })
                )}
              </DocPanelBody>
            </>
          )}
        </DocPanel>
      </Shell>

      {/* Reminder dialog */}
      <Dialog
        open={reminderDialogOpen}
        onOpenChange={open => { if (!open) { setReminderDialogOpen(false); setReminderResult(null); } }}
        size="md"
      >
        {reminderResult ? (
          <Stack gap={4}>
            <ResultCard>
              <CheckCircle2 />
              Reminder logged for {reminderResult.reminded_count} document{reminderResult.reminded_count !== 1 ? 's' : ''} across {reminderResult.clients_notified} client{reminderResult.clients_notified !== 1 ? 's' : ''}.
            </ResultCard>
            <div style={{ maxHeight: 240, overflowY: 'auto' }}>
              {reminderResult.details.map((d, i) => (
                <ClientResultRow key={i}>
                  <MiniAvatar>{d.client_name.charAt(0)}</MiniAvatar>
                  <div>
                    <p style={{ margin: '0 0 2px', fontSize: 13, fontWeight: 600 }}>{d.client_name}</p>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>{d.documents.join(' · ')}</p>
                  </div>
                </ClientResultRow>
              ))}
            </div>
            <Button onClick={() => { setReminderDialogOpen(false); setReminderResult(null); }}>Done</Button>
          </Stack>
        ) : (
          <Stack gap={4}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, fontSize: 13, color: '#92400e' }}>
              <Info style={{ width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
              <span>
                Sending reminder for <strong>{pendingReminderIds.length} document{pendingReminderIds.length !== 1 ? 's' : ''}</strong>.
                Items will be marked as <em>Reminded</em> and the timestamp recorded.
              </span>
            </div>
            <Stack direction="row" gap={2} justify="end">
              <Button variant="outline" onClick={() => setReminderDialogOpen(false)}>Cancel</Button>
              <Button
                loading={bulkRemind.isPending}
                onClick={() => bulkRemind.mutate(pendingReminderIds)}
              >
                <Send style={{ width: 13, height: 13 }} /> Confirm &amp; Send
              </Button>
            </Stack>
          </Stack>
        )}
      </Dialog>
    </>
  );
}
