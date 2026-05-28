/**
 * DocumentsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Document grid + AI extraction + collapsible preview/summary/data panels + multi-doc selection.
 */
import { useState, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled, { css } from 'styled-components';
import {
  Button, Input, Textarea, Select, Dialog, Sheet, Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Card, EmptyState, Skeleton, Stack, Checkbox, ConfirmDialog,
  SegmentedControl,
} from '@ledgr/ui';
import {
  Upload, FileText, Sparkles, Brain, Trash2, Search, Table,
  Code, X, Download, File, ChevronDown, ChevronRight, Edit2,
  Image, FileSpreadsheet, FileType, AlertCircle, CheckCircle2, Clock,
  ClipboardList, RefreshCw,
} from 'lucide-react';
import { api } from '@/api/client';
import type { Document as Doc, Client } from '@/types';
import { useAuth } from '@/lib/auth';
import { SelectionToolbar } from './MultiDocAnalysis';
import { CollectionTracker } from './CollectionTracker';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

/* ── Helpers ────────────────────────────────────────────────────────── */

function getDocFY(dateStr: string): string {
  const d = new Date(dateStr);
  const m = d.getMonth() + 1;
  const y = d.getFullYear();
  return m >= 4 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
}

function filePreviewUrl(docId: string) {
  return `${API_BASE}/documents/${docId}/file`;
}

function sizeStr(size: number | null) {
  if (!size) return '—';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

const DOC_CLASS_META: Record<string, { label: string; tone: 'destructive' | 'info' | 'primary' | 'warning' | 'success' | 'accent' | 'neutral' }> = {
  gst_notice:          { label: 'GST Notice',          tone: 'destructive' },
  form_16:             { label: 'Form 16',              tone: 'info' },
  bank_statement:      { label: 'Bank Statement',       tone: 'primary' },
  invoice:             { label: 'Invoice',              tone: 'warning' },
  pan_card:            { label: 'PAN Card',             tone: 'success' },
  financial_statement: { label: 'Financial Statement',  tone: 'accent' },
  itr_acknowledgement: { label: 'ITR Acknowledgement',  tone: 'info' },
  tds_certificate:     { label: 'TDS Certificate',      tone: 'primary' },
  other:               { label: 'Other',                tone: 'neutral' },
};

function DocClassChip({ cls }: { cls: string | null }) {
  if (!cls) return <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>—</span>;
  const meta = DOC_CLASS_META[cls] ?? { label: cls.replace(/_/g, ' '), tone: 'neutral' as const };
  return <Badge tone={meta.tone} size="sm">{meta.label}</Badge>;
}

function FileIcon({ mime }: { mime: string | null }) {
  const common = { style: { width: 16, height: 16, flexShrink: 0 } };
  if (mime?.includes('pdf'))   return <FileType {...common} color="#dc2626" />;
  if (mime?.startsWith('image')) return <Image {...common} color="#2563eb" />;
  if (mime?.includes('sheet') || mime?.includes('excel')) return <FileSpreadsheet {...common} color="#16a34a" />;
  return <FileText {...common} color="var(--ledgr-muted-foreground, #5a6a63)" />;
}

/* ── Styled atoms ───────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;

const Hero = styled.div`
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, ${({ theme }) => theme.palette.teal[800]} 0%, ${({ theme }) => theme.palette.teal[700]} 100%);
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing[6]};

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 60% 40% at 90% 10%, rgba(200, 164, 73, 0.18), transparent);
    pointer-events: none;
  }
`;

const HeroInner = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }
`;

const HeroEyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.accent};
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['3xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primaryForeground};
  margin: 0;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  & svg { width: 28px; height: 28px; color: ${({ theme }) => theme.color.accent}; }
`;

const HeroSubtitle = styled.p`
  margin: 4px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const AccentButton = styled.button<{ $disabled?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 0 ${({ theme }) => theme.spacing[4]};
  height: 36px;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.palette.gold[900]};
  border: none;
  border-radius: ${({ theme }) => theme.radii.md};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  white-space: nowrap;

  &:hover:not(:disabled) { background: ${({ theme }) => theme.palette.gold[400]}; }
  &:active:not(:disabled) { transform: scale(0.97); }
  &:disabled { opacity: 0.6; cursor: not-allowed; }
  & svg { width: 16px; height: 16px; }

  @keyframes spin { to { transform: rotate(360deg); } }
  &[data-loading="true"] svg { animation: spin 0.8s linear infinite; }
`;

const HeroControls = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const HeroSelectWrap = styled.div`
  width: 176px;

  /* Inverse colours so the Select reads on the dark hero */
  & button[role="combobox"] {
    background: rgba(255, 255, 255, 0.08);
    color: ${({ theme }) => theme.color.primaryForeground};
    border-color: rgba(255, 255, 255, 0.2);
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;

  @media (min-width: 640px) {
    gap: ${({ theme }) => theme.spacing[3]};
  }
`;

const ToolbarDivider = styled.div`
  width: 1px;
  height: 20px;
  background: ${({ theme }) => theme.color.border};
  flex-shrink: 0;
  display: none;

  @media (min-width: 640px) {
    display: block;
  }
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  max-width: 18rem;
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

const ErrorBanner = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.destructive + '15'};
  border: 1px solid ${({ theme }) => theme.color.destructive + '33'};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.color.destructive};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  & svg { width: 16px; height: 16px; flex-shrink: 0; }
`;

const TableShell = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
  box-shadow: ${({ theme }) => theme.shadow.xs};
  max-height: 600px;
  display: flex;
  flex-direction: column;
`;

const TableScroll = styled.div`
  overflow-x: auto;
  overflow-y: auto;
  flex: 1;
`;

const StyledTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
`;

const Th = styled.th<{ $narrow?: boolean }>`
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.muted + 'CC'};
  text-align: left;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
  position: sticky;
  top: 0;
  z-index: 5;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  ${({ $narrow }) => $narrow && css`width: 32px; padding-left: 12px; padding-right: 4px;`}
`;

const Tr = styled.tr<{ $selected: boolean }>`
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0A' : 'transparent'};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  cursor: pointer;

  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '15' : theme.color.muted + '40'}; }
`;

const Td = styled.td<{ $narrow?: boolean }>`
  padding: ${({ theme }) => `10px ${theme.spacing[3]}`};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.foreground};
  white-space: nowrap;
  ${({ $narrow }) => $narrow && css`width: 32px; padding-left: 12px; padding-right: 4px;`}
`;

const FileNameCell = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

const FileName = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  max-width: 20rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  tr:hover & { color: ${({ theme }) => theme.color.primary}; }
`;

const AIStatus = styled.span<{ $tone: 'success' | 'primary' | 'muted' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $tone }) => ({
    success: theme.color.success,
    primary: theme.color.primary,
    muted:   theme.color.mutedForeground,
  }[$tone])};
  & svg { width: 14px; height: 14px; }
`;

const AnalyzeBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.primary};
  background: ${({ theme }) => theme.color.primary + '10'};
  border: 1px solid ${({ theme }) => theme.color.primary + '33'};
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.primary + '20'}; border-color: ${({ theme }) => theme.color.primary + '55'}; }
  & svg { width: 12px; height: 12px; }
`;

const SectionRoot = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const SectionHead = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '60'};
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const SectionTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const SectionBody = styled.div`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.card};
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '40'};
  flex-shrink: 0;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const PanelHeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  min-width: 0;
  flex: 1;
  overflow: hidden;
`;

const PanelTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PropertyStrip = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.card};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  flex-wrap: wrap;
  & strong { color: ${({ theme }) => theme.color.foreground}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
  & .check { display: inline-flex; align-items: center; gap: 4px; color: ${({ theme }) => theme.color.success}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
  & svg { width: 12px; height: 12px; }

  /* Pill-style separators between meta items */
  & > span + span::before {
    content: '·';
    margin-right: ${({ theme }) => theme.spacing[3]};
    color: ${({ theme }) => theme.color.border};
  }
`;

const PanelBody = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: ${({ theme }) => theme.spacing[5]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const PreviewFrame = styled.div`
  height: 384px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  overflow: hidden;
  & iframe { width: 100%; height: 100%; border: 0; }
`;

const PreviewImage = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.color.muted + '30'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[4]};
  min-height: 192px;
  & img { max-width: 100%; max-height: 384px; object-fit: contain; border-radius: ${({ theme }) => theme.radii.md}; box-shadow: ${({ theme }) => theme.shadow.sm}; }
`;

const PreviewFallback = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing[3]};
  background: ${({ theme }) => theme.color.muted + '30'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[10]} 0;
  & svg { width: 40px; height: 40px; color: ${({ theme }) => theme.color.mutedForeground + '50'}; }
  & .download { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; color: ${({ theme }) => theme.color.primary}; text-decoration: none; }
  & .download:hover { text-decoration: underline; }
`;

const DataTableWrap = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  overflow: hidden;
`;

const DataTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.typography.fontSize.base};

  & th { padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[3]}`}; background: ${({ theme }) => theme.color.muted + '80'}; font-size: 11px; font-weight: 600; color: ${({ theme }) => theme.color.mutedForeground}; text-align: left; text-transform: uppercase; letter-spacing: 0.04em; }
  & td { padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`}; border-top: 1px solid ${({ theme }) => theme.color.border}; }
  & tr:hover td { background: ${({ theme }) => theme.color.muted + '30'}; }
  & .key { color: ${({ theme }) => theme.color.mutedForeground}; font-size: 11px; font-weight: 500; text-transform: capitalize; width: 40%; }
  & .val { font-size: 14px; font-weight: 500; }
`;

const JsonBox = styled.pre`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: ${({ theme }) => theme.spacing[4]};
  max-height: 16rem;
  overflow: auto;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
`;

const Aside = styled.p`
  margin: ${({ theme }) => theme.spacing[2]} 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-style: italic;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const PanelButton = styled.button<{ $variant: 'outline' | 'primary' | 'destructive' | 'muted' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  border-radius: ${({ theme }) => theme.radii.md};
  cursor: pointer;
  white-space: nowrap;           /* prevent button label line-breaks */
  flex-shrink: 0;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  text-decoration: none;

  ${({ theme, $variant }) => ({
    outline:     css`background: transparent; color: ${theme.color.foreground}; border: 1px solid ${theme.color.border}; &:hover { background: ${theme.color.muted}; }`,
    muted:       css`background: transparent; color: ${theme.color.mutedForeground}; border: 1px solid ${theme.color.border}; &:hover { background: ${theme.color.muted}; color: ${theme.color.foreground}; }`,
    primary:     css`background: transparent; color: ${theme.color.primary}; border: 1px solid ${theme.color.primary + '66'}; &:hover { background: ${theme.color.primary + '15'}; }`,
    destructive: css`background: transparent; color: ${theme.color.destructive}; border: 1px solid ${theme.color.destructive + '4D'}; &:hover { background: ${theme.color.destructive + '15'}; }`,
  }[$variant])}

  &:disabled { opacity: 0.5; cursor: not-allowed; }
  & svg { width: 12px; height: 12px; flex-shrink: 0; }

  /* On very narrow viewports (phone, sheet at 100vw), hide text — icons only */
  & .btn-label {
    @media (max-width: 479px) { display: none; }
  }
`;

const CloseBtn = styled.button`
  margin-left: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 16px; height: 16px; }
`;

/* ── Section ────────────────────────────────────────────────────────── */

function Section({
  title, icon, defaultOpen = true, badge, children,
}: {
  title: string; icon?: React.ReactNode; defaultOpen?: boolean;
  badge?: React.ReactNode; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <SectionRoot>
      <SectionHead type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <SectionTitle>
          {icon}
          {title}
          {badge}
        </SectionTitle>
        {open ? <ChevronDown /> : <ChevronRight />}
      </SectionHead>
      {open && <SectionBody>{children}</SectionBody>}
    </SectionRoot>
  );
}

/* ── Document Detail Panel ──────────────────────────────────────────── */

function DocDetailPanel({
  doc, clients, canEdit, canDelete,
  onClose, onDelete, onExtract, onSaveFields,
  extractPending,
}: {
  doc: Doc; clients: Client[]; canEdit: boolean; canDelete: boolean;
  onClose: () => void; onDelete: () => void;
  onExtract: () => void; onSaveFields: (f: Record<string, unknown>) => void;
  extractPending: boolean;
}) {
  const previewUrl = filePreviewUrl(doc.id);
  const isPdf   = doc.mime_type?.includes('pdf');
  const isImage = doc.mime_type?.startsWith('image/');
  const clientName = clients.find(c => c.id === doc.client_id)?.name;

  const fields = doc.extracted_fields ?? {};
  const displayEntries = Object.entries(fields).filter(([k]) =>
    !['urgent', 'urgency_reason', 'deadline_date'].includes(k)
  );

  const [dataView, setDataView] = useState<'table' | 'json'>('table');
  const [editing, setEditing] = useState(false);
  const [editJson, setEditJson] = useState(JSON.stringify(fields, null, 2));
  const [jsonError, setJsonError] = useState('');

  const handleSave = () => {
    try {
      const parsed = JSON.parse(editJson);
      onSaveFields(parsed);
      setEditing(false);
      setJsonError('');
    } catch {
      setJsonError('Invalid JSON');
    }
  };

  return (
    <Sheet open onOpenChange={() => onClose()} side="right" size="42rem" hideCloseButton>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <PanelHeader>
          <PanelHeaderLeft>
            <FileIcon mime={doc.mime_type} />
            <PanelTitle>{doc.filename}</PanelTitle>
            <DocClassChip cls={doc.doc_class} />
          </PanelHeaderLeft>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, flexWrap: 'nowrap' }}>
            <PanelButton as="a" $variant="outline" href={previewUrl} download={doc.filename} onClick={(e: React.MouseEvent) => e.stopPropagation()}>
              <Download /><span className="btn-label">Download</span>
            </PanelButton>
            {!doc.ai_summary ? (
              <PanelButton type="button" $variant="primary" disabled={extractPending} onClick={onExtract}>
                <Sparkles /><span className="btn-label">{extractPending ? 'Analyzing…' : 'Analyze'}</span>
              </PanelButton>
            ) : (
              <PanelButton type="button" $variant="muted" disabled={extractPending} onClick={onExtract}>
                <Brain /><span className="btn-label">Re&#8209;analyze</span>
              </PanelButton>
            )}
            {canDelete && (
              <PanelButton type="button" $variant="destructive" onClick={onDelete}>
                <Trash2 /><span className="btn-label">Delete</span>
              </PanelButton>
            )}
            <CloseBtn type="button" onClick={onClose} aria-label="Close detail panel">
              <X />
            </CloseBtn>
          </div>
        </PanelHeader>

        <PropertyStrip>
          {clientName && <span><strong>Client</strong> · {clientName}</span>}
          <span><strong>Size</strong> · {sizeStr(doc.size)}</span>
          <span><strong>Uploaded</strong> · {new Date(doc.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          {doc.ai_analyzed_at && <span className="check"><CheckCircle2 />AI analyzed</span>}
        </PropertyStrip>

        <PanelBody>
          <Section title="Preview" icon={<File />} defaultOpen>
            {isPdf ? (
              <PreviewFrame><iframe src={previewUrl} title={doc.filename} /></PreviewFrame>
            ) : isImage ? (
              <PreviewImage><img src={previewUrl} alt={doc.filename} /></PreviewImage>
            ) : (
              <PreviewFallback>
                <FileText />
                <p style={{ margin: 0, fontSize: 14, color: 'var(--ledgr-muted-foreground)' }}>{doc.mime_type ?? 'Unknown format'}</p>
                <a className="download" href={previewUrl} download={doc.filename}>
                  <Download style={{ width: 16, height: 16 }} />Download to view
                </a>
              </PreviewFallback>
            )}
          </Section>

          <Section
            title="AI Summary"
            icon={<Sparkles style={{ color: 'var(--ledgr-primary)' }} />}
            defaultOpen={!!doc.ai_summary}
            badge={!doc.ai_summary ? <Badge tone="neutral" size="sm">Not analyzed</Badge> : undefined}
          >
            {doc.ai_summary ? (
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{doc.ai_summary}</p>
            ) : (
              <Stack direction="row" align="center" gap={2} style={{ fontSize: 14, color: 'var(--ledgr-muted-foreground)', padding: '4px 0' }}>
                <AlertCircle style={{ width: 16, height: 16, flexShrink: 0 }} />
                <span>No AI analysis yet. Click <strong>Analyze</strong> to extract data from this document.</span>
              </Stack>
            )}
            <Aside>AI-generated. Verify before use.</Aside>
          </Section>

          <Section
            title="Extracted Data"
            icon={<Table />}
            defaultOpen={displayEntries.length > 0}
            badge={displayEntries.length > 0 ? <Badge tone="primary" size="sm">{displayEntries.length} fields</Badge> : undefined}
          >
            {displayEntries.length === 0 ? (
              <p style={{ margin: 0, fontSize: 14, color: 'var(--ledgr-muted-foreground)' }}>No fields extracted yet.</p>
            ) : (
              <Stack gap={2}>
                <Stack direction="row" justify="between" align="center">
                  <SegmentedControl
                    value={dataView}
                    onChange={(v) => setDataView(v)}
                    size="sm"
                    options={[
                      { value: 'table', icon: <Table style={{ width: 12, height: 12 }} />, label: 'Table' },
                      { value: 'json',  icon: <Code  style={{ width: 12, height: 12 }} />, label: 'JSON' },
                    ]}
                  />
                  {canEdit && !editing && (
                    <Button size="sm" variant="ghost" startIcon={<Edit2 />}
                      onClick={() => { setEditing(true); setEditJson(JSON.stringify(fields, null, 2)); }}>
                      Edit
                    </Button>
                  )}
                </Stack>

                {editing ? (
                  <Stack gap={2}>
                    <Textarea
                      value={editJson}
                      onChange={e => { setEditJson(e.target.value); setJsonError(''); }}
                      rows={8}
                      style={{ fontFamily: 'monospace', fontSize: 12 }}
                    />
                    {jsonError && <span style={{ fontSize: 12, color: 'var(--ledgr-destructive)' }}>{jsonError}</span>}
                    <Stack direction="row" gap={2}>
                      <Button size="sm" onClick={handleSave}>Save</Button>
                      <Button size="sm" variant="outline" onClick={() => { setEditing(false); setJsonError(''); }}>Cancel</Button>
                    </Stack>
                  </Stack>
                ) : dataView === 'table' ? (
                  <DataTableWrap>
                    <DataTable>
                      <thead><tr><th className="key">Property</th><th>Value</th></tr></thead>
                      <tbody>
                        {displayEntries.map(([k, v]) => (
                          <tr key={k}>
                            <td className="key">{k.replace(/_/g, ' ')}</td>
                            <td className="val">{String(v)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                  </DataTableWrap>
                ) : (
                  <JsonBox>{JSON.stringify(fields, null, 2)}</JsonBox>
                )}
              </Stack>
            )}
          </Section>
        </PanelBody>
      </div>
    </Sheet>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function DocumentsPage() {
  const [activeTab, setActiveTab] = useState<'documents' | 'collection'>('documents');
  const [selectedClient, setSelectedClient] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [fyFilter, setFyFilter] = useState<string>('all');
  const [openDoc, setOpenDoc] = useState<Doc | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<Doc | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const canDelete = role === 'owner' || role === 'maintainer';

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback((allIds: string[]) => {
    setSelectedIds(prev => prev.size === allIds.length ? new Set() : new Set(allIds));
  }, []);

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const { data: docs = [], isLoading } = useQuery<Doc[]>({
    queryKey: ['documents', selectedClient, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (selectedClient !== 'all') p.set('client_id', selectedClient);
      if (search) p.set('search', search);
      return api.get(`/documents?${p.toString()}`);
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedClient || selectedClient === 'all') throw new Error('Select a client first');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('client_id', selectedClient);
      return api.upload<Doc>('/documents', fd);
    },
    onSuccess: async (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setAnalyzingId(newDoc.id);
      try {
        await api.post(`/ai/extract-document/${newDoc.id}`);
        queryClient.invalidateQueries({ queryKey: ['documents'] });
        if (openDoc?.id === newDoc.id) setOpenDoc(prev => prev ? { ...prev, ...newDoc } : null);
      } catch { /* non-blocking */ }
      finally { setAnalyzingId(null); }
    },
  });

  const extract = useMutation({
    mutationFn: async (docId: string) => {
      setAnalyzingId(docId);
      return api.post<{ doc_class: string; summary: string; fields: Record<string, unknown> }>(`/ai/extract-document/${docId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setAnalyzingId(null);
    },
    onError: () => setAnalyzingId(null),
  });

  const updateFields = useMutation({
    mutationFn: ({ docId, fields }: { docId: string; fields: Record<string, unknown> }) =>
      api.patch<Doc>(`/documents/${docId}/fields`, { extracted_fields: fields }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setOpenDoc(prev => prev?.id === updated.id ? updated : prev);
    },
  });

  const deleteDocument = useMutation({
    mutationFn: (docId: string) => api.delete<void>(`/documents/${docId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setDeleteDoc(null);
      setOpenDoc(null);
    },
  });

  const freshOpenDoc = openDoc ? (docs.find(d => d.id === openDoc.id) ?? openDoc) : null;
  const filteredDocs = docs.filter(d => fyFilter === 'all' || getDocFY(d.created_at) === fyFilter);
  const fySet = new Set(docs.map(d => getDocFY(d.created_at)));
  const fys = ['all', ...Array.from(fySet).sort().reverse()];

  return (
    <Shell>
      <Hero>
        <HeroInner>
          <div>
            <HeroEyebrow>Document Database</HeroEyebrow>
            <HeroTitle>
              <FileText />Documents
            </HeroTitle>
            <HeroSubtitle>
              {selectedClient !== 'all'
                ? `${docs.length} document${docs.length !== 1 ? 's' : ''} for ${clients.find(c => c.id === selectedClient)?.name ?? 'selected client'}`
                : `${docs.length} document${docs.length !== 1 ? 's' : ''} across all clients · PDF, images, spreadsheets & more`}
            </HeroSubtitle>
          </div>
          {activeTab === 'documents' && (
            <HeroControls>
              <HeroSelectWrap>
                <Select
                  value={selectedClient}
                  onChange={setSelectedClient}
                  options={[{ value: 'all', label: 'All Clients' }, ...clients.map(c => ({ value: c.id, label: c.name }))]}
                  placeholder="Select client"
                  aria-label="Client filter"
                />
              </HeroSelectWrap>
              <input ref={fileRef} type="file" style={{ display: 'none' }} accept="*/*"
                onChange={e => { if (e.target.files?.[0]) upload.mutate(e.target.files[0]); }} />
              <AccentButton
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={selectedClient === 'all' || upload.isPending}
                data-loading={upload.isPending ? 'true' : undefined}
                title={selectedClient === 'all' ? 'Select a client first' : 'Upload document'}
              >
                {upload.isPending ? <RefreshCw /> : <Upload />}
                {upload.isPending ? 'Uploading…' : 'Upload'}
              </AccentButton>
            </HeroControls>
          )}
        </HeroInner>
      </Hero>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} variant="underline">
        <TabsList>
          <TabsTrigger value="documents"><FileText style={{ width: 14, height: 14 }} />Documents</TabsTrigger>
          <TabsTrigger value="collection">
            <ClipboardList style={{ width: 14, height: 14 }} />Collection Tracker
            <Badge tone="primary" size="sm">NEW</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="collection"><CollectionTracker /></TabsContent>

        <TabsContent value="documents">
          <Stack gap={4}>
            {upload.isError && (
              <ErrorBanner><AlertCircle />{(upload.error as Error).message}</ErrorBanner>
            )}

            <Toolbar>
              <SearchWrap>
                <SearchIcon aria-hidden="true" />
                <Input
                  placeholder="Search by filename…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ paddingLeft: 36 }}
                  aria-label="Search documents"
                />
              </SearchWrap>
              {docs.length > 0 && (
                <div style={{ width: 148 }}>
                  <Select
                    value={fyFilter}
                    onChange={setFyFilter}
                    options={fys.map(fy => ({ value: fy, label: fy === 'all' ? 'All Years' : `FY ${fy}` }))}
                    placeholder="Financial Year"
                    aria-label="Financial year filter"
                  />
                </div>
              )}
              <ToolbarDivider />
              <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {filteredDocs.length}{fyFilter !== 'all' && filteredDocs.length !== docs.length ? ` of ${docs.length}` : ''} doc{filteredDocs.length !== 1 ? 's' : ''}
              </span>
            </Toolbar>

            {isLoading ? (
              <Stack gap={2}>{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} height={48} />)}</Stack>
            ) : docs.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<FileText />}
                  title="No documents yet"
                  description="Select a client above, then upload any file."
                />
              </Card>
            ) : (
              <TableShell>
                <TableScroll>
                  <StyledTable>
                    <thead>
                      <tr>
                        <Th $narrow>
                          <Checkbox
                            checked={selectedIds.size === docs.length && docs.length > 0}
                            onChange={() => toggleSelectAll(docs.map(d => d.id))}
                            aria-label="Select all visible documents"
                            size="sm"
                          />
                        </Th>
                        <Th>Name</Th>
                        <Th>Client</Th>
                        <Th>Type</Th>
                        <Th>Size</Th>
                        <Th>Uploaded</Th>
                        <Th>AI Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocs.map(doc => (
                        <Tr key={doc.id} $selected={selectedIds.has(doc.id)} onClick={() => setOpenDoc(doc)}>
                          <Td $narrow onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedIds.has(doc.id)}
                              onChange={(e) => { e.stopPropagation(); toggleSelect(doc.id); }}
                              aria-label={`Select ${doc.filename}`}
                              size="sm"
                            />
                          </Td>
                          <Td>
                            <FileNameCell>
                              <FileIcon mime={doc.mime_type} />
                              <FileName>{doc.filename}</FileName>
                            </FileNameCell>
                          </Td>
                          <Td style={{ color: 'var(--ledgr-muted-foreground)' }}>{clients.find(c => c.id === doc.client_id)?.name ?? '—'}</Td>
                          <Td><DocClassChip cls={doc.doc_class} /></Td>
                          <Td style={{ color: 'var(--ledgr-muted-foreground)', fontVariantNumeric: 'tabular-nums' }}>{sizeStr(doc.size)}</Td>
                          <Td style={{ color: 'var(--ledgr-muted-foreground)', fontVariantNumeric: 'tabular-nums' }}>
                            {new Date(doc.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </Td>
                          <Td>
                            {doc.ai_analyzed_at ? (
                              <AIStatus $tone="success"><CheckCircle2 />Analyzed</AIStatus>
                            ) : analyzingId === doc.id ? (
                              <AIStatus $tone="primary"><Sparkles />Analyzing…</AIStatus>
                            ) : (
                              <AnalyzeBtn type="button" onClick={(e) => { e.stopPropagation(); extract.mutate(doc.id); }}>
                                <Sparkles />Analyze
                              </AnalyzeBtn>
                            )}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </StyledTable>
                </TableScroll>
              </TableShell>
            )}

            {freshOpenDoc && (
              <DocDetailPanel
                doc={freshOpenDoc}
                clients={clients}
                canEdit
                canDelete={canDelete}
                onClose={() => setOpenDoc(null)}
                onDelete={() => setDeleteDoc(freshOpenDoc)}
                onExtract={() => extract.mutate(freshOpenDoc.id)}
                onSaveFields={fields => updateFields.mutate({ docId: freshOpenDoc.id, fields })}
                extractPending={extract.isPending && analyzingId === freshOpenDoc.id}
              />
            )}

            <ConfirmDialog
              open={!!deleteDoc}
              onOpenChange={(o) => !o && setDeleteDoc(null)}
              title={<span style={{ color: 'var(--ledgr-destructive)', display: 'inline-flex', alignItems: 'center', gap: 8 }}><Trash2 style={{ width: 18, height: 18 }} />Delete Document</span>}
              description={<>Permanently delete <strong>"{deleteDoc?.filename}"</strong>? This cannot be undone.</>}
              confirmLabel="Delete"
              destructive
              loading={deleteDocument.isPending}
              onConfirm={() => deleteDoc && deleteDocument.mutate(deleteDoc.id)}
            />

            <SelectionToolbar
              selectedDocs={docs.filter(d => selectedIds.has(d.id))}
              onClear={() => setSelectedIds(new Set())}
            />
          </Stack>
        </TabsContent>
      </Tabs>
    </Shell>
  );
}
