/**
 * DocumentsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Document grid + AI extraction + collapsible preview/summary/data panels + multi-doc selection.
 */
import { useState, useRef, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import styled, { css } from "styled-components";
import {
  Button,
  Textarea,
  Select,
  Sheet,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Badge,
  Card,
  EmptyState,
  Skeleton,
  Stack,
  Checkbox,
  ConfirmDialog,
  SegmentedControl,
  PageHeader,
} from "@ledgr/ui";
import {
  Upload,
  FileText,
  Sparkles,
  Brain,
  Trash2,
  Table,
  Code,
  X,
  Download,
  File,
  ChevronDown,
  ChevronRight,
  Edit2,
  Image,
  FileSpreadsheet,
  FileType,
  AlertCircle,
  CheckCircle2,
  Clock,
  ClipboardList,
  Plus,
  Check,
} from "lucide-react";
import { api } from "@/api/client";
import type { Document as Doc, Client } from "@/types";
import { useAuth } from "@/lib/auth";
import {
  CmdBar,
  ToolbarSpacer,
  SearchField,
  FilterMenu,
} from "@/components/Toolbar";
import { SelectionToolbar } from "./MultiDocAnalysis";
import { CollectionTracker } from "./CollectionTracker";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

/* ── Helpers ────────────────────────────────────────────────────────── */

function getDocFY(dateStr: string): string {
  const d = new Date(dateStr);
  const m = d.getMonth() + 1;
  const y = d.getFullYear();
  return m >= 4
    ? `${y}-${String(y + 1).slice(2)}`
    : `${y - 1}-${String(y).slice(2)}`;
}

function filePreviewUrl(docId: string) {
  return `${API_BASE}/documents/${docId}/file`;
}

function sizeStr(size: number | null) {
  if (!size) return "—";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

const DOC_CLASS_META: Record<
  string,
  {
    label: string;
    tone:
      | "destructive"
      | "info"
      | "primary"
      | "warning"
      | "success"
      | "accent"
      | "neutral";
  }
> = {
  gst_notice: { label: "GST Notice", tone: "destructive" },
  form_16: { label: "Form 16", tone: "info" },
  bank_statement: { label: "Bank Statement", tone: "primary" },
  invoice: { label: "Invoice", tone: "warning" },
  pan_card: { label: "PAN Card", tone: "success" },
  financial_statement: { label: "Financial Statement", tone: "accent" },
  itr_acknowledgement: { label: "ITR Acknowledgement", tone: "info" },
  tds_certificate: { label: "TDS Certificate", tone: "primary" },
  other: { label: "Other", tone: "neutral" },
};

function DocClassChip({ cls }: { cls: string | null }) {
  if (!cls)
    return (
      <span style={{ fontSize: 12, color: "var(--ledgr-muted-foreground)" }}>
        —
      </span>
    );
  const meta = DOC_CLASS_META[cls] ?? {
    label: cls.replace(/_/g, " "),
    tone: "neutral" as const,
  };
  return (
    <Badge tone={meta.tone} size="sm">
      {meta.label}
    </Badge>
  );
}

function FileIcon({ mime }: { mime: string | null }) {
  const common = { style: { width: 16, height: 16, flexShrink: 0 } };
  if (mime?.includes("pdf")) return <FileType {...common} color="#dc2626" />;
  if (mime?.startsWith("image")) return <Image {...common} color="#2563eb" />;
  if (mime?.includes("sheet") || mime?.includes("excel"))
    return <FileSpreadsheet {...common} color="#16a34a" />;
  return (
    <FileText {...common} color="var(--ledgr-muted-foreground, #5a6a63)" />
  );
}

function fileMeta(mime: string | null): {
  Icon: typeof FileType;
  color: string;
  ext: string;
} {
  if (mime?.includes("pdf"))
    return { Icon: FileType, color: "#dc2626", ext: "PDF" };
  if (mime?.startsWith("image"))
    return { Icon: Image, color: "#2563eb", ext: "IMG" };
  if (mime?.includes("sheet") || mime?.includes("excel"))
    return { Icon: FileSpreadsheet, color: "#16a34a", ext: "XLS" };
  if (mime?.includes("word") || mime?.includes("docx"))
    return { Icon: FileText, color: "#7c3aed", ext: "DOC" };
  if (mime?.includes("text") || mime?.includes("csv"))
    return { Icon: FileText, color: "#0891b2", ext: "TXT" };
  return { Icon: File, color: "#6b7280", ext: "FILE" };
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

const HeroSelectWrap = styled.div`
  width: 176px;
`;

const ErrorBanner = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.destructive + "15"};
  border: 1px solid ${({ theme }) => theme.color.destructive + "33"};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.color.destructive};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  & svg {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }
`;

/*
  Single source of truth for all row columns — group header, col headers, data rows
  all reference this so every column stays pixel-perfect aligned.
  Everything is left-aligned (incl. Size) for a clean, consistent grid.

  [☐]   [icon]  [Name──────]  [Type──]  [Size──]  [Uploaded]  [Status──]  [Actions]
  24px   34px    2.4fr         1.5fr     0.9fr     1.2fr       1.2fr       96px
*/
const COL_TEMPLATE = `24px 34px 2.4fr 1.5fr 0.9fr 1.2fr 1.2fr 96px`;

/* ── Grouped / collapsible doc list ── */
const DocGroup = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  /* Horizontal scroll on narrow screens so the 8-column grid doesn't squish.
     Header + body share the same min-width below, so they scroll in lockstep. */
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  box-shadow: ${({ theme }) => theme.shadow.xs};
`;

/* Shared minimum width for the document grid (header row, column headers, data
   rows) — keeps all 8 columns legible and pixel-aligned while scrolling. */
const DOC_ROW_MIN_WIDTH = '720px';

const DocGroupHeader = styled.button<{ $open: boolean }>`
  width: 100%;
  min-width: ${DOC_ROW_MIN_WIDTH};
  display: grid;
  grid-template-columns: ${COL_TEMPLATE};
  align-items: center;
  gap: 14px;
  padding: 10px 20px;
  background: ${({ theme, $open }) =>
    $open ? theme.color.primary + "06" : theme.color.muted + "30"};
  border: none;
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease;
  &:hover {
    background: ${({ theme }) => theme.color.muted + "55"};
  }

  & .chevron {
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.mutedForeground};
  }
`;

const GroupAvatar = styled.div`
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary + "18"};
  color: ${({ theme }) => theme.color.primary};
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const GroupTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const DocGroupBody = styled.div`
  /* No overflow here — let DocGroup's border-radius clip cleanly */
`;

/* ── Document row system ───────────────────────────────────────────
   Both the header and every data row share the SAME CSS Grid template
   (COL_TEMPLATE) so columns are pixel-perfect aligned and evenly spaced.
   ──────────────────────────────────────────────────────────────── */

const ROW_GRID = `
  display: grid;
  grid-template-columns: ${COL_TEMPLATE};
  align-items: center;
  gap: 14px;
  padding: 0 20px;
`;

/* Full-height vertical column lines — sit centred in the 14px gap, before
   Type/Size/Uploaded/Status (children 4-7), aligned header↔body. */
const columnDividers = css`
  & > * { display: flex; align-items: center; min-width: 0; }
  & > *:nth-child(n + 4) { position: relative; }
  & > *:nth-child(n + 4)::before {
    content: '';
    position: absolute;
    left: -7px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: ${({ theme }) => theme.color.border};
  }
`;

// const DocColHeaders = styled.div`
//   ${ROW_GRID}
//   height: 34px;
//   border-bottom: 1px solid ${({ theme }) => theme.color.border};
//   background: ${({ theme }) => theme.color.muted + '55'};
// `;
const DocColHeaders = styled.div`
  ${ROW_GRID}
  min-width: ${DOC_ROW_MIN_WIDTH};
  align-items: stretch;
  position: sticky;
  top: 0;
  z-index: 2;
  height: 36px;
  background: ${({ theme }) => theme.color.card};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  ${columnDividers}
`;

const ColH = styled.span`
  display: block;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

// const DocItemRow = styled.div<{ $selected: boolean }>`
//   ${ROW_GRID}
//   min-height: 48px;
//   border-bottom: 1px solid ${({ theme }) => theme.color.border + "44"};
//   cursor: pointer;
//   background: ${({ theme, $selected }) =>
//     $selected ? theme.color.primary + "08" : "transparent"};
//   transition: background 100ms ease;

//   &:last-child {
//     border-bottom: none;
//   }
//   &:hover {
//     background: ${({ theme, $selected }) =>
//       $selected ? theme.color.primary + "12" : theme.color.muted + "35"};
//   }
//   &:hover .row-actions {
//     opacity: 1;
//   }
// `;
const DocItemRow = styled.div<{ $selected?: boolean }>`
  ${ROW_GRID}
  min-width: ${DOC_ROW_MIN_WIDTH};
  align-items: stretch;
  min-height: 56px;
  cursor: pointer;
  background: ${({ theme, $selected }) =>
    $selected ? theme.color.primary + '08' : theme.color.card};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  transition: background 100ms ease;
  ${columnDividers}

  &:last-child { border-bottom: none; }
  &:hover {
    background: ${({ theme, $selected }) =>
      $selected ? theme.color.primary + '12' : theme.color.muted + '30'};
  }
  &:hover .row-actions { opacity: 1; }
`;

const DocIconBubble = styled.div<{ $color: string }>`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: ${({ $color }) => $color + "15"};
  color: ${({ $color }) => $color};
  display: flex;
  align-items: center;
  justify-content: center;
  & svg {
    width: 15px;
    height: 15px;
  }
`;

const DocItemName = styled.p`
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: ${({ theme }) => theme.color.foreground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
`;

/* Generic column cell — grid places it automatically, no width needed */
const DocCol = styled.span<{ $muted?: boolean }>`
  font-size: 12px;
  color: ${({ theme, $muted }) =>
    $muted ? theme.color.mutedForeground : theme.color.foreground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: center;
  gap: 4px;
`;

const RowActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  opacity: 0;
  transition: opacity 120ms ease;
`;

const RowActionBtn = styled.button<{ $danger?: boolean }>`
  width: 30px;
  height: 30px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  background: transparent;
  color: ${({ theme, $danger }) =>
    $danger ? theme.color.destructive : theme.color.mutedForeground};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background 80ms ease,
    color 80ms ease;
  &:hover {
    background: ${({ theme, $danger }) =>
      $danger ? theme.color.destructive + "15" : theme.color.muted};
    color: ${({ theme, $danger }) =>
      $danger ? theme.color.destructive : theme.color.foreground};
  }
  & svg {
    width: 14px;
    height: 14px;
  }
`;

const AIStatus = styled.span<{ $tone: "success" | "primary" | "muted" }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $tone }) =>
    ({
      success: theme.color.success,
      primary: theme.color.primary,
      muted: theme.color.mutedForeground,
    })[$tone]};
  & svg {
    width: 14px;
    height: 14px;
  }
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
  background: ${({ theme }) => theme.color.muted + "60"};
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast}
    ${({ theme }) => theme.motion.easing.standard};
  &:hover {
    background: ${({ theme }) => theme.color.muted};
  }
  & svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.mutedForeground};
  }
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
  background: ${({ theme }) => theme.color.muted + "40"};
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
  & strong {
    color: ${({ theme }) => theme.color.foreground};
    font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  }
  & .check {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: ${({ theme }) => theme.color.success};
    font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  }
  & svg {
    width: 12px;
    height: 12px;
  }

  /* Pill-style separators between meta items */
  & > span + span::before {
    content: "·";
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
  & iframe {
    width: 100%;
    height: 100%;
    border: 0;
  }
`;

const PreviewImage = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.color.muted + "30"};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[4]};
  min-height: 192px;
  & img {
    max-width: 100%;
    max-height: 384px;
    object-fit: contain;
    border-radius: ${({ theme }) => theme.radii.md};
    box-shadow: ${({ theme }) => theme.shadow.sm};
  }
`;

const PreviewFallback = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing[3]};
  background: ${({ theme }) => theme.color.muted + "30"};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[10]} 0;
  & svg {
    width: 40px;
    height: 40px;
    color: ${({ theme }) => theme.color.mutedForeground + "50"};
  }
  & .download {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: ${({ theme }) => theme.color.primary};
    text-decoration: none;
  }
  & .download:hover {
    text-decoration: underline;
  }
`;

const DataTableWrap = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  overflow: hidden;
`;

/* ── Inline field editor (premium — no raw JSON for end users) ──────── */

const EditRows = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const EditRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr) 28px;
  gap: ${({ theme }) => theme.spacing[2]};
  align-items: center;
`;

const FieldInput = styled.input`
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
  transition:
    border-color ${({ theme }) => theme.motion.duration.fast}
      ${({ theme }) => theme.motion.easing.standard},
    box-shadow ${({ theme }) => theme.motion.duration.fast}
      ${({ theme }) => theme.motion.easing.standard};

  &::placeholder {
    color: ${({ theme }) => theme.color.mutedForeground};
  }
  &:focus-visible {
    outline: none;
    border-color: ${({ theme }) => theme.color.primary};
    box-shadow: 0 0 0 3px ${({ theme }) => theme.color.primary + "22"};
  }
`;

const FieldKeyInput = styled(FieldInput)`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const RemoveFieldBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border: none;
  background: transparent;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast}
    ${({ theme }) => theme.motion.easing.standard};
  &:hover {
    background: ${({ theme }) => theme.color.destructive + "15"};
    color: ${({ theme }) => theme.color.destructive};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.ring};
    outline-offset: 1px;
  }
  & svg {
    width: 14px;
    height: 14px;
  }
`;

/** Coerce an edited string back to its natural JSON type (number/bool/null/string). */
function coerceValue(raw: string): unknown {
  const t = raw.trim();
  if (t === "") return "";
  if (t === "true") return true;
  if (t === "false") return false;
  if (t === "null") return null;
  // Numeric (but preserve things like GSTINs / leading-zero IDs as strings)
  if (/^-?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t) && t.length <= 15) {
    const n = Number(t);
    if (!Number.isNaN(n)) return n;
  }
  return raw;
}

interface FieldRow {
  id: string;
  key: string;
  value: string;
}

let _fieldRowSeq = 0;
const nextRowId = () => `fr-${++_fieldRowSeq}`;

/**
 * ExtractedDataEditor — premium human-in-the-loop validation of AI-extracted
 * data. View as Table/JSON; edit field-by-field inline (no raw JSON required),
 * add or remove fields, then save. Reserved metadata keys (urgent, deadline_date)
 * are preserved on save but hidden from the editable surface.
 */
function ExtractedDataEditor({
  fields,
  canEdit,
  onSave,
}: {
  fields: Record<string, unknown>;
  canEdit: boolean;
  onSave: (f: Record<string, unknown>) => void;
}) {
  const RESERVED = ["urgent", "urgency_reason", "deadline_date"];
  const displayEntries = Object.entries(fields).filter(
    ([k]) => !RESERVED.includes(k),
  );

  const [dataView, setDataView] = useState<"table" | "json">("table");
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [advanced, setAdvanced] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState("");

  const beginEdit = () => {
    setRows(
      displayEntries.map(([k, v]) => ({
        id: nextRowId(),
        key: k,
        value:
          typeof v === "object" && v !== null ? JSON.stringify(v) : String(v),
      })),
    );
    setJsonText(JSON.stringify(fields, null, 2));
    setAdvanced(false);
    setError("");
    setEditing(true);
  };

  const commit = () => {
    // Preserve reserved metadata that the inline editor doesn't surface
    const preserved: Record<string, unknown> = {};
    for (const k of RESERVED) if (k in fields) preserved[k] = fields[k];

    if (advanced) {
      try {
        const parsed = JSON.parse(jsonText);
        onSave(parsed);
        setEditing(false);
        setError("");
      } catch {
        setError("Invalid JSON — check your syntax.");
      }
      return;
    }

    const out: Record<string, unknown> = { ...preserved };
    for (const r of rows) {
      const key = r.key.trim();
      if (!key) continue;
      out[key] = coerceValue(r.value);
    }
    onSave(out);
    setEditing(false);
    setError("");
  };

  const updateRow = (id: string, patch: Partial<FieldRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const removeRow = (id: string) =>
    setRows((rs) => rs.filter((r) => r.id !== id));
  const addRow = () =>
    setRows((rs) => [...rs, { id: nextRowId(), key: "", value: "" }]);

  // ── Edit mode ──
  if (editing) {
    return (
      <Stack gap={3}>
        {!advanced ? (
          <EditRows>
            <EditRow style={{ marginBottom: -4 }}>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--ledgr-muted-foreground)",
                }}
              >
                Field
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--ledgr-muted-foreground)",
                }}
              >
                Value
              </span>
              <span />
            </EditRow>
            {rows.map((r) => (
              <EditRow key={r.id}>
                <FieldKeyInput
                  value={r.key}
                  onChange={(e) => updateRow(r.id, { key: e.target.value })}
                  placeholder="field name"
                  aria-label="Field name"
                />
                <FieldInput
                  value={r.value}
                  onChange={(e) => updateRow(r.id, { value: e.target.value })}
                  placeholder="value"
                  aria-label={`Value for ${r.key || "field"}`}
                />
                <RemoveFieldBtn
                  type="button"
                  onClick={() => removeRow(r.id)}
                  aria-label={`Remove ${r.key || "field"}`}
                >
                  <Trash2 />
                </RemoveFieldBtn>
              </EditRow>
            ))}
            <div>
              <Button
                size="sm"
                variant="ghost"
                startIcon={<Plus />}
                onClick={addRow}
              >
                Add field
              </Button>
            </div>
          </EditRows>
        ) : (
          <Stack gap={2}>
            <Textarea
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                setError("");
              }}
              rows={10}
              style={{ fontFamily: "monospace", fontSize: 12 }}
              aria-label="Edit extracted data as JSON"
            />
          </Stack>
        )}

        {error && (
          <span style={{ fontSize: 12, color: "var(--ledgr-destructive)" }}>
            {error}
          </span>
        )}

        <Stack direction="row" justify="between" align="center">
          <Button
            size="sm"
            variant="ghost"
            startIcon={
              advanced ? (
                <Table style={{ width: 13, height: 13 }} />
              ) : (
                <Code style={{ width: 13, height: 13 }} />
              )
            }
            onClick={() => {
              if (!advanced) {
                // entering JSON mode — sync current rows into JSON
                const preserved: Record<string, unknown> = {};
                for (const k of RESERVED)
                  if (k in fields) preserved[k] = fields[k];
                const obj: Record<string, unknown> = { ...preserved };
                for (const r of rows) {
                  if (r.key.trim()) obj[r.key.trim()] = coerceValue(r.value);
                }
                setJsonText(JSON.stringify(obj, null, 2));
              } else {
                // leaving JSON mode — parse back into rows if valid
                try {
                  const parsed = JSON.parse(jsonText);
                  setRows(
                    Object.entries(parsed)
                      .filter(([k]) => !RESERVED.includes(k))
                      .map(([k, v]) => ({
                        id: nextRowId(),
                        key: k,
                        value:
                          typeof v === "object" && v !== null
                            ? JSON.stringify(v)
                            : String(v),
                      })),
                  );
                  setError("");
                } catch {
                  setError("Invalid JSON — fix before switching to table.");
                  return;
                }
              }
              setAdvanced((a) => !a);
            }}
          >
            {advanced ? "Table editor" : "Advanced (JSON)"}
          </Button>
          <Stack direction="row" gap={2}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditing(false);
                setError("");
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              startIcon={<Check style={{ width: 13, height: 13 }} />}
              onClick={commit}
            >
              Save
            </Button>
          </Stack>
        </Stack>
      </Stack>
    );
  }

  // ── View mode ──
  if (displayEntries.length === 0) {
    return (
      <Stack gap={2}>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            color: "var(--ledgr-muted-foreground)",
          }}
        >
          No fields extracted yet.
        </p>
        {canEdit && (
          <div>
            <Button
              size="sm"
              variant="outline"
              startIcon={<Plus />}
              onClick={beginEdit}
            >
              Add fields manually
            </Button>
          </div>
        )}
      </Stack>
    );
  }

  return (
    <Stack gap={2}>
      <Stack direction="row" justify="between" align="center">
        <SegmentedControl
          value={dataView}
          onChange={(v) => setDataView(v)}
          size="sm"
          options={[
            {
              value: "table",
              icon: <Table style={{ width: 12, height: 12 }} />,
              label: "Table",
            },
            {
              value: "json",
              icon: <Code style={{ width: 12, height: 12 }} />,
              label: "JSON",
            },
          ]}
        />
        {canEdit && (
          <Button
            size="sm"
            variant="ghost"
            startIcon={<Edit2 />}
            onClick={beginEdit}
          >
            Edit
          </Button>
        )}
      </Stack>

      {dataView === "table" ? (
        <DataTableWrap>
          <DataTable>
            <thead>
              <tr>
                <th className="key">Property</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {displayEntries.map(([k, v]) => (
                <tr key={k}>
                  <td className="key">{k.replace(/_/g, " ")}</td>
                  <td className="val">
                    {typeof v === "object" && v !== null
                      ? JSON.stringify(v)
                      : String(v)}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </DataTableWrap>
      ) : (
        <JsonBox>{JSON.stringify(fields, null, 2)}</JsonBox>
      )}
    </Stack>
  );
}

const DataTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.typography.fontSize.base};

  & th {
    padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[3]}`};
    background: ${({ theme }) => theme.color.muted + "80"};
    font-size: 11px;
    font-weight: 600;
    color: ${({ theme }) => theme.color.mutedForeground};
    text-align: left;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  & td {
    padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }
  & tr:hover td {
    background: ${({ theme }) => theme.color.muted + "30"};
  }
  & .key {
    color: ${({ theme }) => theme.color.mutedForeground};
    font-size: 11px;
    font-weight: 500;
    text-transform: capitalize;
    width: 40%;
  }
  & .val {
    font-size: 14px;
    font-weight: 500;
  }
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

const PanelButton = styled.button<{
  $variant: "outline" | "primary" | "destructive" | "muted";
}>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  border-radius: ${({ theme }) => theme.radii.md};
  cursor: pointer;
  white-space: nowrap; /* prevent button label line-breaks */
  flex-shrink: 0;
  transition: all ${({ theme }) => theme.motion.duration.fast}
    ${({ theme }) => theme.motion.easing.standard};
  text-decoration: none;

  ${({ theme, $variant }) =>
    ({
      outline: css`
        background: transparent;
        color: ${theme.color.foreground};
        border: 1px solid ${theme.color.border};
        &:hover {
          background: ${theme.color.muted};
        }
      `,
      muted: css`
        background: transparent;
        color: ${theme.color.mutedForeground};
        border: 1px solid ${theme.color.border};
        &:hover {
          background: ${theme.color.muted};
          color: ${theme.color.foreground};
        }
      `,
      primary: css`
        background: transparent;
        color: ${theme.color.primary};
        border: 1px solid ${theme.color.primary + "66"};
        &:hover {
          background: ${theme.color.primary + "15"};
        }
      `,
      destructive: css`
        background: transparent;
        color: ${theme.color.destructive};
        border: 1px solid ${theme.color.destructive + "4D"};
        &:hover {
          background: ${theme.color.destructive + "15"};
        }
      `,
    })[$variant]}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  & svg {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
  }

  /* On very narrow viewports (phone, sheet at 100vw), hide text — icons only */
  & .btn-label {
    @media (max-width: 479px) {
      display: none;
    }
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
  &:hover {
    background: ${({ theme }) => theme.color.muted};
    color: ${({ theme }) => theme.color.foreground};
  }
  & svg {
    width: 16px;
    height: 16px;
  }
`;

/* ── Section ────────────────────────────────────────────────────────── */

function Section({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <SectionRoot>
      <SectionHead
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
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
  doc,
  clients,
  canEdit,
  canDelete,
  onClose,
  onDelete,
  onExtract,
  onSaveFields,
  extractPending,
  extractError,
}: {
  doc: Doc;
  clients: Client[];
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onDelete: () => void;
  onExtract: () => void;
  onSaveFields: (f: Record<string, unknown>) => void;
  extractPending: boolean;
  extractError?: string | null;
}) {
  const previewUrl = filePreviewUrl(doc.id);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloadError(null);
    try {
      const blob = await api.download(`/documents/${doc.id}/file`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setDownloadError(
        (err as Error).message ?? "File not available for download",
      );
    }
  };
  const isPdf = doc.mime_type?.includes("pdf");
  const isImage = doc.mime_type?.startsWith("image/");
  const clientName = clients.find((c) => c.id === doc.client_id)?.name;

  const fields = doc.extracted_fields ?? {};
  const displayEntries = Object.entries(fields).filter(
    ([k]) => !["urgent", "urgency_reason", "deadline_date"].includes(k),
  );

  return (
    <Sheet
      open
      onOpenChange={() => onClose()}
      side="right"
      size="42rem"
      hideCloseButton
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <PanelHeader>
          <PanelHeaderLeft>
            <FileIcon mime={doc.mime_type} />
            <PanelTitle>{doc.filename}</PanelTitle>
            <DocClassChip cls={doc.doc_class} />
          </PanelHeaderLeft>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              flexShrink: 0,
              flexWrap: "nowrap",
            }}
          >
            <PanelButton
              type="button"
              $variant="outline"
              onClick={handleDownload}
            >
              <Download />
              <span className="btn-label">Download</span>
            </PanelButton>
            {!doc.ai_summary ? (
              <PanelButton
                type="button"
                $variant="primary"
                disabled={extractPending}
                onClick={onExtract}
              >
                <Sparkles />
                <span className="btn-label">
                  {extractPending ? "Analyzing…" : "Analyze"}
                </span>
              </PanelButton>
            ) : (
              <PanelButton
                type="button"
                $variant="muted"
                disabled={extractPending}
                onClick={onExtract}
              >
                <Brain />
                <span className="btn-label">Re&#8209;analyze</span>
              </PanelButton>
            )}
            {canDelete && (
              <PanelButton
                type="button"
                $variant="destructive"
                onClick={onDelete}
              >
                <Trash2 />
                <span className="btn-label">Delete</span>
              </PanelButton>
            )}
            <CloseBtn
              type="button"
              onClick={onClose}
              aria-label="Close detail panel"
            >
              <X />
            </CloseBtn>
          </div>
        </PanelHeader>

        {(extractError || downloadError) && (
          <div
            style={{
              padding: "6px 16px",
              background: "var(--ledgr-destructive, #dc2626)15",
              borderBottom: "1px solid var(--ledgr-destructive, #dc2626)33",
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              color: "var(--ledgr-destructive, #dc2626)",
            }}
          >
            <AlertCircle style={{ width: 13, height: 13, flexShrink: 0 }} />
            {extractError || downloadError}
          </div>
        )}
        <PropertyStrip>
          {clientName && (
            <span>
              <strong>Client</strong> · {clientName}
            </span>
          )}
          <span>
            <strong>Size</strong> · {sizeStr(doc.size)}
          </span>
          <span>
            <strong>Uploaded</strong> ·{" "}
            {new Date(doc.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          {doc.ai_analyzed_at && (
            <span className="check">
              <CheckCircle2 />
              AI analyzed
            </span>
          )}
        </PropertyStrip>

        <PanelBody>
          <Section title="Preview" icon={<File />} defaultOpen>
            {isPdf ? (
              <PreviewFrame>
                <iframe src={previewUrl} title={doc.filename} />
              </PreviewFrame>
            ) : isImage ? (
              <PreviewImage>
                <img src={previewUrl} alt={doc.filename} />
              </PreviewImage>
            ) : (
              <PreviewFallback>
                <FileText />
                <p
                  style={{
                    margin: 0,
                    fontSize: 14,
                    color: "var(--ledgr-muted-foreground)",
                  }}
                >
                  {doc.mime_type ?? "Unknown format"}
                </p>
                <a
                  className="download"
                  href={previewUrl}
                  download={doc.filename}
                >
                  <Download style={{ width: 16, height: 16 }} />
                  Download to view
                </a>
              </PreviewFallback>
            )}
          </Section>

          <Section
            title="AI Summary"
            icon={<Sparkles style={{ color: "var(--ledgr-primary)" }} />}
            defaultOpen={!!doc.ai_summary}
            badge={
              !doc.ai_summary ? (
                <Badge tone="neutral" size="sm">
                  Not analyzed
                </Badge>
              ) : undefined
            }
          >
            {doc.ai_summary ? (
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
                {doc.ai_summary}
              </p>
            ) : (
              <Stack
                direction="row"
                align="center"
                gap={2}
                style={{
                  fontSize: 14,
                  color: "var(--ledgr-muted-foreground)",
                  padding: "4px 0",
                }}
              >
                <AlertCircle style={{ width: 16, height: 16, flexShrink: 0 }} />
                <span>
                  No AI analysis yet. Click <strong>Analyze</strong> to extract
                  data from this document.
                </span>
              </Stack>
            )}
            <Aside>AI-generated. Verify before use.</Aside>
          </Section>

          <Section
            title="Extracted Data"
            icon={<Table />}
            defaultOpen={displayEntries.length > 0}
            badge={
              displayEntries.length > 0 ? (
                <Badge tone="primary" size="sm">
                  {displayEntries.length} fields
                </Badge>
              ) : undefined
            }
          >
            <ExtractedDataEditor
              fields={fields}
              canEdit={canEdit}
              onSave={onSaveFields}
            />
            <Aside>
              AI-extracted — verify and correct each field before using for
              filing.
            </Aside>
          </Section>
        </PanelBody>
      </div>
    </Sheet>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function DocumentsPage() {
  const [activeTab, setActiveTab] = useState<"documents" | "collection">(
    "documents",
  );
  const [selectedClient, setSelectedClient] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [fyFilter, setFyFilter] = useState<string>("all");
  const [openDoc, setOpenDoc] = useState<Doc | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<Doc | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const canDelete = role === "owner" || role === "maintainer";

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => api.get("/clients"),
  });

  const { data: docs = [], isLoading } = useQuery<Doc[]>({
    queryKey: ["documents", selectedClient, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (selectedClient !== "all") p.set("client_id", selectedClient);
      if (search) p.set("search", search);
      return api.get(`/documents?${p.toString()}`);
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedClient || selectedClient === "all")
        throw new Error("Select a client first");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("client_id", selectedClient);
      return api.upload<Doc>("/documents", fd);
    },
    onSuccess: async (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setAnalyzingId(newDoc.id);
      try {
        await api.post(`/ai/extract-document/${newDoc.id}`);
        queryClient.invalidateQueries({ queryKey: ["documents"] });
        if (openDoc?.id === newDoc.id)
          setOpenDoc((prev) => (prev ? { ...prev, ...newDoc } : null));
      } catch {
        /* non-blocking */
      } finally {
        setAnalyzingId(null);
      }
    },
  });

  const extract = useMutation({
    mutationFn: (docId: string) =>
      api.post<{
        doc_class: string;
        summary: string;
        fields: Record<string, unknown>;
      }>(`/ai/extract-document/${docId}`),
    onMutate: (docId) => setAnalyzingId(docId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["documents"] }),
    onSettled: () => setAnalyzingId(null),
  });

  const updateFields = useMutation({
    mutationFn: ({
      docId,
      fields,
    }: {
      docId: string;
      fields: Record<string, unknown>;
    }) =>
      api.patch<Doc>(`/documents/${docId}/fields`, {
        extracted_fields: fields,
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setOpenDoc((prev) => (prev?.id === updated.id ? updated : prev));
    },
  });

  const deleteDocument = useMutation({
    mutationFn: (docId: string) => api.delete<void>(`/documents/${docId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setDeleteDoc(null);
      setOpenDoc(null);
    },
  });

  const freshOpenDoc = openDoc
    ? (docs.find((d) => d.id === openDoc.id) ?? openDoc)
    : null;
  const filteredDocs = docs.filter(
    (d) => fyFilter === "all" || getDocFY(d.created_at) === fyFilter,
  );
  const fySet = new Set(docs.map((d) => getDocFY(d.created_at)));
  const fys = ["all", ...Array.from(fySet).sort().reverse()];

  // ── Grouped document view ──────────────────────────────────────────
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const downloadDoc = useCallback((doc: Doc, e: React.MouseEvent) => {
    e.stopPropagation();
    api
      .download(`/documents/${doc.id}/file`)
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = doc.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      })
      .catch(() => {});
  }, []);

  const toggleGroup = useCallback((key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // When all clients shown: group by client. When specific client: group by doc_class.
  const docGroups = useMemo(() => {
    if (selectedClient === "all") {
      const map = new Map<
        string,
        {
          key: string;
          title: string;
          initial: string;
          docs: typeof filteredDocs;
        }
      >();
      filteredDocs.forEach((doc) => {
        const client = clients.find((c) => c.id === doc.client_id);
        const name = client?.name ?? "Unknown Client";
        if (!map.has(doc.client_id))
          map.set(doc.client_id, {
            key: doc.client_id,
            title: name,
            initial: name.charAt(0).toUpperCase(),
            docs: [],
          });
        map.get(doc.client_id)!.docs.push(doc);
      });
      return Array.from(map.values()).sort((a, b) =>
        a.title.localeCompare(b.title),
      );
    } else {
      const map = new Map<
        string,
        {
          key: string;
          title: string;
          initial: string;
          docs: typeof filteredDocs;
        }
      >();
      filteredDocs.forEach((doc) => {
        const cls = doc.doc_class ?? "other";
        const label = DOC_CLASS_META[cls]?.label ?? cls.replace(/_/g, " ");
        if (!map.has(cls))
          map.set(cls, {
            key: cls,
            title: label,
            initial: label.charAt(0).toUpperCase(),
            docs: [],
          });
        map.get(cls)!.docs.push(doc);
      });
      return Array.from(map.values()).sort((a, b) =>
        a.title.localeCompare(b.title),
      );
    }
  }, [filteredDocs, selectedClient, clients]);

  return (
    <Shell>
      <PageHeader
        icon={<FileText />}
        eyebrow="Document Database"
        title="Documents"
        subtitle={
          selectedClient !== "all"
            ? `${docs.length} document${docs.length !== 1 ? "s" : ""} for ${clients.find((c) => c.id === selectedClient)?.name ?? "selected client"}`
            : `${docs.length} document${docs.length !== 1 ? "s" : ""} across all clients · PDF, images, spreadsheets & more`
        }
        actions={
          activeTab === "documents" ? (
            <>
              <HeroSelectWrap>
                <Select
                  value={selectedClient}
                  onChange={setSelectedClient}
                  options={[
                    { value: "all", label: "All Clients" },
                    ...clients.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  placeholder="Select client"
                  aria-label="Client filter"
                />
              </HeroSelectWrap>
              <input
                ref={fileRef}
                type="file"
                style={{ display: "none" }}
                accept="*/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) upload.mutate(e.target.files[0]);
                }}
              />
              <Button
                startIcon={<Upload />}
                loading={upload.isPending}
                onClick={() => fileRef.current?.click()}
                disabled={selectedClient === "all" || upload.isPending}
                title={
                  selectedClient === "all"
                    ? "Select a client first"
                    : "Upload document"
                }
              >
                {upload.isPending ? "Uploading…" : "Upload"}
              </Button>
            </>
          ) : undefined
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as typeof activeTab)}
        variant="underline"
      >
        <TabsList>
          <TabsTrigger value="documents">
            <FileText style={{ width: 14, height: 14 }} />
            Documents
          </TabsTrigger>
          <TabsTrigger value="collection">
            <ClipboardList style={{ width: 14, height: 14 }} />
            Collection Tracker
            <Badge tone="primary" size="sm">
              NEW
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="collection">
          <CollectionTracker />
        </TabsContent>

        <TabsContent value="documents">
          <Stack gap={4}>
            {upload.isError && (
              <ErrorBanner>
                <AlertCircle />
                {(upload.error as Error).message}
              </ErrorBanner>
            )}

            <CmdBar>
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search by filename…"
              />
              {docs.length > 0 && (
                <FilterMenu
                  label="Year"
                  value={fyFilter}
                  onChange={setFyFilter}
                  options={fys.map((fy) => ({
                    value: fy,
                    label: fy === "all" ? "All Years" : `FY ${fy}`,
                  }))}
                />
              )}
              <ToolbarSpacer />
              <span
                style={{
                  fontSize: 12,
                  color: "var(--ledgr-muted-foreground)",
                  fontVariantNumeric: "tabular-nums",
                  whiteSpace: "nowrap",
                }}
              >
                {filteredDocs.length}
                {fyFilter !== "all" && filteredDocs.length !== docs.length
                  ? ` of ${docs.length}`
                  : ""}{" "}
                doc{filteredDocs.length !== 1 ? "s" : ""}
              </span>
            </CmdBar>

            {isLoading ? (
              <Stack gap={2}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} height={52} />
                ))}
              </Stack>
            ) : docs.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<FileText />}
                  title="No documents yet"
                  description="Select a client above, then upload any file."
                />
              </Card>
            ) : (
              <Stack gap={2}>
                {docGroups.map((group) => {
                  const isOpen = expandedGroups.has(group.key);
                  const groupAnalyzed = group.docs.filter(
                    (d) => d.ai_analyzed_at,
                  ).length;
                  const allGroupSelected =
                    group.docs.every((d) => selectedIds.has(d.id)) &&
                    group.docs.length > 0;
                  return (
                    <DocGroup key={group.key}>
                      <DocGroupHeader
                        $open={isOpen}
                        onClick={() => toggleGroup(group.key)}
                        type="button"
                      >
                        {/* col 1 — checkbox */}
                        <div
                          onClick={(e: React.MouseEvent) => e.stopPropagation()}
                          style={{ display: "flex", alignItems: "center" }}
                        >
                          <Checkbox
                            checked={allGroupSelected}
                            onChange={() => {
                              const ids = group.docs.map((d) => d.id);
                              if (allGroupSelected) {
                                setSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  ids.forEach((id) => next.delete(id));
                                  return next;
                                });
                              } else {
                                setSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  ids.forEach((id) => next.add(id));
                                  return next;
                                });
                              }
                            }}
                            size="sm"
                            aria-label={`Select all in ${group.title}`}
                          />
                        </div>
                        {/* col 2 — avatar */}
                        <GroupAvatar>{group.initial}</GroupAvatar>
                        {/* col 3 — group name + count inline, no gap in the middle */}
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            minWidth: 0,
                            overflow: "hidden",
                          }}
                        >
                          <GroupTitle>{group.title}</GroupTitle>
                          <Badge
                            tone="neutral"
                            size="sm"
                            style={{ flexShrink: 0 }}
                          >
                            {group.docs.length} doc
                            {group.docs.length !== 1 ? "s" : ""}
                          </Badge>
                        </span>
                        {/* col 4 — empty */}
                        <span />
                        {/* col 5 — empty */}
                        <span />
                        {/* col 6 — empty */}
                        <span />
                        {/* col 7 — analysis status */}
                        <span>
                          {groupAnalyzed === group.docs.length ? (
                            <Badge tone="success" size="sm">
                              <CheckCircle2 style={{ width: 10, height: 10 }} />{" "}
                              All analyzed
                            </Badge>
                          ) : groupAnalyzed > 0 ? (
                            <Badge tone="warning" size="sm">
                              {groupAnalyzed}/{group.docs.length} analyzed
                            </Badge>
                          ) : (
                            <Badge tone="neutral" size="sm">
                              Not analyzed
                            </Badge>
                          )}
                        </span>
                        {/* col 8 — chevron */}
                        <span
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                          }}
                        >
                          {isOpen ? (
                            <ChevronDown className="chevron" />
                          ) : (
                            <ChevronRight className="chevron" />
                          )}
                        </span>
                      </DocGroupHeader>

                      {isOpen && (
                        <DocGroupBody>
                          {/* Column headers — same grid as rows, perfect alignment */}
                          <DocColHeaders>
                            <span />
                            <span />
                            <ColH>Name</ColH>
                            <ColH>Type</ColH>
                            <ColH>Size</ColH>
                            <ColH>Uploaded</ColH>
                            <ColH>AI Status</ColH>
                            <span />
                          </DocColHeaders>

                          {group.docs.map((doc) => {
                            const { Icon: FIcon, color } = fileMeta(
                              doc.mime_type,
                            );
                            const isSelected = selectedIds.has(doc.id);
                            const isAnalyzing = analyzingId === doc.id;

                            return (
                              <DocItemRow
                                key={doc.id}
                                $selected={isSelected}
                                onClick={() => setOpenDoc(doc)}
                              >
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                  }}
                                >
                                  <Checkbox
                                    checked={isSelected}
                                    onChange={() => toggleSelect(doc.id)}
                                    size="sm"
                                    aria-label={`Select ${doc.filename}`}
                                  />
                                </div>

                                <DocIconBubble $color={color}>
                                  <FIcon />
                                </DocIconBubble>

                                <DocItemName title={doc.filename}>
                                  {doc.filename}
                                </DocItemName>

                                <DocCol>
                                  <DocClassChip cls={doc.doc_class} />
                                </DocCol>

                                <DocCol $muted>{sizeStr(doc.size)}</DocCol>

                                <DocCol $muted>
                                  {new Date(doc.created_at).toLocaleDateString(
                                    "en-IN",
                                    {
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric",
                                    },
                                  )}
                                </DocCol>

                                <DocCol>
                                  {doc.ai_analyzed_at ? (
                                    <AIStatus $tone="success">
                                      <CheckCircle2 />
                                      Analyzed
                                    </AIStatus>
                                  ) : isAnalyzing ? (
                                    <AIStatus $tone="primary">
                                      <Sparkles />
                                      Analyzing…
                                    </AIStatus>
                                  ) : (
                                    <AIStatus $tone="muted">
                                      <Clock />
                                      Pending
                                    </AIStatus>
                                  )}
                                </DocCol>

                                <RowActions
                                  className="row-actions"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {!doc.ai_analyzed_at && !isAnalyzing && (
                                    <RowActionBtn
                                      title="Analyze with AI"
                                      onClick={() => extract.mutate(doc.id)}
                                    >
                                      <Sparkles />
                                    </RowActionBtn>
                                  )}
                                  {doc.ai_analyzed_at && (
                                    <RowActionBtn
                                      title="Re-analyze"
                                      onClick={() => extract.mutate(doc.id)}
                                    >
                                      <Brain />
                                    </RowActionBtn>
                                  )}
                                  <RowActionBtn
                                    title="Download"
                                    onClick={(e) => downloadDoc(doc, e)}
                                  >
                                    <Download />
                                  </RowActionBtn>
                                  {canDelete && (
                                    <RowActionBtn
                                      $danger
                                      title="Delete"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteDoc(doc);
                                      }}
                                    >
                                      <Trash2 />
                                    </RowActionBtn>
                                  )}
                                </RowActions>
                              </DocItemRow>
                            );
                          })}
                        </DocGroupBody>
                      )}
                    </DocGroup>
                  );
                })}
              </Stack>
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
                onSaveFields={(fields) =>
                  updateFields.mutate({ docId: freshOpenDoc.id, fields })
                }
                extractPending={
                  extract.isPending && analyzingId === freshOpenDoc.id
                }
                extractError={
                  extract.isError && analyzingId === null
                    ? (extract.error as Error)?.message
                    : null
                }
              />
            )}

            <ConfirmDialog
              open={!!deleteDoc}
              onOpenChange={(o) => !o && setDeleteDoc(null)}
              title={
                <span
                  style={{
                    color: "var(--ledgr-destructive)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Trash2 style={{ width: 18, height: 18 }} />
                  Delete Document
                </span>
              }
              description={
                <>
                  Permanently delete <strong>"{deleteDoc?.filename}"</strong>?
                  This cannot be undone.
                </>
              }
              confirmLabel="Delete"
              destructive
              loading={deleteDocument.isPending}
              onConfirm={() => {
                if (deleteDoc) deleteDocument.mutate(deleteDoc.id);
              }}
            />

            <SelectionToolbar
              selectedDocs={docs.filter((d) => selectedIds.has(d.id))}
              onClear={() => setSelectedIds(new Set())}
            />
          </Stack>
        </TabsContent>
      </Tabs>
    </Shell>
  );
}
