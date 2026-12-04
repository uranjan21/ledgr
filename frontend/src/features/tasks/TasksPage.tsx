/**
 * TasksPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Kanban + Table + Backlog + Templates views, detail panel, create dialog.
 */
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor,
  useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Card, Button, Input, Label, Textarea,
  Select, Checkbox, Switch, Dialog, Sheet, Separator,
  Badge, EmptyState, Stack,
  SegmentedControl, DatePicker, PageHeader,
} from '@ledgr/ui';
import {
  Plus, AlertTriangle, Sparkles, GripVertical, LayoutGrid, List,
  Calendar, User2, Tag, Check, CheckSquare,
  LayoutTemplate, RefreshCw, Clock, ChevronRight, Receipt as ReceiptIcon,
} from 'lucide-react';
import { api } from '@/api/client';
import { useFeatures } from '@/lib/features';
import { RECURRENCE_OPTIONS } from '@/lib/selectIcons';
import type { Task, Client } from '@/types';
import { useAuth } from '@/lib/auth';

/* ── Templates ──────────────────────────────────────────────────────── */

interface TaskTemplate {
  id: string;
  name: string;
  description: string | null;
  compliance_type: string | null;
  default_priority: string;
  default_duration_days: number | null;
  checklist: Array<{ text: string; done: boolean }>;
  tags: string[];
}

const BUILTIN_TEMPLATES: Omit<TaskTemplate, 'id'>[] = [
  {
    name: 'GST Monthly Return (GSTR-3B)',
    description: 'Monthly GST outward summary and tax payment filing',
    compliance_type: 'GST', default_priority: 'high', default_duration_days: 5,
    tags: ['gst', 'monthly', 'filing'],
    checklist: [
      { text: 'Download GSTR-2B from GST portal', done: false },
      { text: 'Reconcile purchase register with GSTR-2B', done: false },
      { text: 'Prepare GSTR-3B working (output/input tax)', done: false },
      { text: 'Get client approval on tax liability', done: false },
      { text: 'File GSTR-3B on GST portal', done: false },
      { text: 'Capture ARN and share with client', done: false },
    ],
  },
  {
    name: 'TDS Quarterly Return',
    description: 'TDS deduction and payment return for the quarter',
    compliance_type: 'TDS', default_priority: 'high', default_duration_days: 7,
    tags: ['tds', 'quarterly', 'filing'],
    checklist: [
      { text: 'Collect TDS deduction details from client', done: false },
      { text: 'Verify challan payments (Form 26QB/26QC)', done: false },
      { text: 'Prepare 26Q / 27Q data', done: false },
      { text: 'Validate with FVU tool', done: false },
      { text: 'File on TRACES/TIN portal', done: false },
      { text: 'Download acknowledgement and share', done: false },
    ],
  },
  {
    name: 'Annual ITR Filing',
    description: 'Income Tax Return filing for the financial year',
    compliance_type: 'ITR', default_priority: 'high', default_duration_days: 14,
    tags: ['itr', 'annual', 'income-tax'],
    checklist: [
      { text: 'Collect Form 26AS / AIS', done: false },
      { text: 'Collect bank statements, P&L, balance sheet', done: false },
      { text: 'Verify TDS credits in 26AS', done: false },
      { text: 'Prepare ITR computation', done: false },
      { text: 'Get client sign-off on tax liability', done: false },
      { text: 'File ITR on Income Tax portal', done: false },
      { text: 'E-verify and download acknowledgement', done: false },
    ],
  },
  {
    name: 'ROC Annual Filing',
    description: 'Annual return and financials filing with MCA/ROC',
    compliance_type: 'ROC', default_priority: 'med', default_duration_days: 21,
    tags: ['roc', 'mca', 'annual', 'company'],
    checklist: [
      { text: 'Prepare / audit financial statements', done: false },
      { text: 'Board meeting and resolution for adoption', done: false },
      { text: 'File MGT-7A (Annual Return) on MCA portal', done: false },
      { text: 'File AOC-4 (Financial Statements)', done: false },
      { text: 'Pay ROC fees and download SRN', done: false },
    ],
  },
  {
    name: 'GST Annual Return (GSTR-9)',
    description: 'Annual GST return reconciliation and filing',
    compliance_type: 'GST', default_priority: 'med', default_duration_days: 10,
    tags: ['gst', 'annual', 'gstr-9'],
    checklist: [
      { text: 'Reconcile monthly GSTR-3B vs GSTR-1', done: false },
      { text: 'Identify and resolve mismatches', done: false },
      { text: 'Prepare GSTR-9 working', done: false },
      { text: 'Review with client and get approval', done: false },
      { text: 'File GSTR-9 on GST portal', done: false },
    ],
  },
  {
    name: 'Advance Tax Computation',
    description: 'Quarterly advance tax estimation and payment challan',
    compliance_type: 'ITR', default_priority: 'med', default_duration_days: 5,
    tags: ['advance-tax', 'quarterly', 'income-tax'],
    checklist: [
      { text: 'Collect YTD income and expense data', done: false },
      { text: 'Compute estimated annual income', done: false },
      { text: 'Calculate advance tax liability', done: false },
      { text: 'Share computation and get client approval', done: false },
      { text: 'Pay advance tax via Challan 280', done: false },
      { text: 'Capture challan details for records', done: false },
    ],
  },
];

/* ── Constants ──────────────────────────────────────────────────────── */

const STATUS_COLS = [
  { key: 'todo',           label: 'To Do',            accent: 'neutral'     as const },
  { key: 'in_progress',    label: 'In Progress',       accent: 'info'        as const },
  { key: 'in_review',      label: 'In Review',         accent: 'primary'     as const },
  { key: 'waiting_client', label: 'Waiting on Client', accent: 'warning'     as const },
  { key: 'done',           label: 'Done',              accent: 'success'     as const },
];
const STATUS_OPTS = STATUS_COLS.map(c => ({ value: c.key, label: c.label }));
const STATUS_TONE: Record<string, 'neutral' | 'info' | 'primary' | 'warning' | 'success'> = {
  todo: 'neutral', in_progress: 'info', in_review: 'primary', waiting_client: 'warning', done: 'success',
};

const PRIORITIES = [
  { value: 'urgent', label: 'Urgent', tone: 'destructive' as const },
  { value: 'high',   label: 'High',   tone: 'warning'     as const },
  { value: 'med',    label: 'Medium', tone: 'info'        as const },
  { value: 'low',    label: 'Low',    tone: 'neutral'     as const },
];

// RECURRENCE_OPTIONS imported from @/lib/selectIcons

const COMPLIANCE_TONE: Record<string, 'warning' | 'info' | 'success' | 'primary' | 'accent' | 'destructive' | 'neutral'> = {
  GST: 'warning', TDS: 'info', ITR: 'success', ROC: 'primary', Audit: 'accent',
  'PF/ESI': 'destructive', General: 'neutral', Adhoc: 'accent',
};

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

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
`;

const MyToggle = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme, $active }) => $active ? theme.color.primary + '4D' : theme.color.border};
  background: ${({ theme, $active }) => $active ? theme.color.primary + '15' : theme.color.card};
  color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.mutedForeground};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme, $active }) => $active ? theme.color.primary + '15' : theme.color.muted}; }
  & svg { width: 12px; height: 12px; }
`;

const KanbanRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[3]};
  overflow-x: auto;
  padding-bottom: ${({ theme }) => theme.spacing[2]};

  @media (min-width: ${({ theme }) => theme.breakpoint.xl}) {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    overflow-x: visible;
  }
`;

const Column = styled.div<{ $tone: 'neutral' | 'info' | 'primary' | 'warning' | 'success' }>`
  background: ${({ theme, $tone }) => ({
    neutral: theme.color.muted + '60',
    info:    theme.color.info + '0F',
    primary: theme.color.primary + '0F',
    warning: theme.color.warning + '15',
    success: theme.color.success + '0F',
  }[$tone])};
  border-radius: ${({ theme }) => theme.radii.lg};
  flex-shrink: 0;
  width: 280px;

  @media (min-width: ${({ theme }) => theme.breakpoint.xl}) {
    width: auto;
  }
`;

const ColHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[3]} ${theme.spacing[2]}`};
`;

const ColTitle = styled.h3`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.foreground + 'CC'};
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
`;

const ColDot = styled.span<{ $tone: 'neutral' | 'info' | 'primary' | 'warning' | 'success' }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ theme, $tone }) => ({
    neutral: theme.color.mutedForeground,
    info:    theme.color.info,
    primary: theme.color.primary,
    warning: theme.color.warning,
    success: theme.color.success,
  }[$tone])};
`;

const ColCount = styled.span<{ $hasItems: boolean }>`
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $hasItems }) => $hasItems ? theme.color.card : 'transparent'};
  color: ${({ theme, $hasItems }) => $hasItems ? theme.color.foreground : theme.color.mutedForeground};
`;

const ColBody = styled.div`
  padding: 0 ${({ theme }) => theme.spacing[2]} ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const DropZone = styled.div<{ $empty: boolean }>`
  margin-top: ${({ theme }) => theme.spacing[2]};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 2px dashed ${({ theme, $empty }) => $empty ? theme.color.border : 'transparent'};
  min-height: ${({ $empty }) => $empty ? '64px' : '4px'};
`;

const TaskCardRoot = styled.div<{ $dragging: boolean }>`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  cursor: pointer;
  opacity: ${({ $dragging }) => $dragging ? 0.5 : 1};
  transition: box-shadow ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              border-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover {
    box-shadow: ${({ theme }) => theme.shadow.md};
    border-color: ${({ theme }) => theme.color.primary + '33'};
  }

  & .drag-handle {
    opacity: 0;
    transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  }
  &:hover .drag-handle { opacity: 1; }
`;

const DragHandle = styled.div`
  height: 20px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  touch-action: none;
  border-top-left-radius: ${({ theme }) => theme.radii.lg};
  border-top-right-radius: ${({ theme }) => theme.radii.lg};
  & svg {
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.mutedForeground + '80'};
    transform: rotate(90deg);
  }
`;

const TaskBody = styled.div`
  padding: 0 ${({ theme }) => theme.spacing[3]} ${({ theme }) => theme.spacing[3]};
  margin-top: -4px;
`;

const TaskTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const TaskClient = styled.p`
  margin: 4px 0 0;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const TaskMetaRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  flex-wrap: wrap;
`;

const DateChip = styled.span<{ $tone: 'neutral' | 'destructive' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme, $tone }) => ({
    neutral: 'transparent',
    destructive: theme.color.destructive + '40',
    warning: theme.color.warning + '40',
  }[$tone])};
  background: ${({ theme, $tone }) => ({
    neutral: theme.color.muted + '60',
    destructive: theme.color.destructive + '15',
    warning: theme.color.warning + '15',
  }[$tone])};
  color: ${({ theme, $tone }) => ({
    neutral: theme.color.mutedForeground,
    destructive: theme.color.destructive,
    warning: theme.color.warning,
  }[$tone])};
  & svg { width: 10px; height: 10px; }
`;

const TagChip = styled.span`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.primary + '12'};
  color: ${({ theme }) => theme.color.primary + 'B3'};
`;

const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
`;

const Th = styled.th`
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  text-align: left;
  background: ${({ theme }) => theme.color.muted + '80'};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const Td = styled.td`
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
`;

const TrRow = styled.tr`
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme }) => theme.color.muted + '40'}; }
`;

const RowTitleBtn = styled.button`
  background: transparent;
  border: none;
  padding: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.foreground};
  cursor: pointer;
  text-align: left;

  &:hover { color: ${({ theme }) => theme.color.primary}; text-decoration: underline; text-underline-offset: 2px; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const TplGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) { grid-template-columns: 1fr 1fr; }
  @media (min-width: ${({ theme }) => theme.breakpoint.xl}) { grid-template-columns: repeat(3, 1fr); }
`;

const TplCard = styled(Card)`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const PriorityDot = styled.span<{ $priority: string }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ theme, $priority }) => ({
    urgent: theme.color.destructive,
    high:   theme.color.warning,
    med:    theme.color.info,
    medium: theme.color.info,
    low:    theme.color.success,
  }[$priority] ?? theme.color.mutedForeground)};
`;

const ChecklistPreview = styled.div`
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const ChecklistLine = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  & svg {
    width: 12px;
    height: 12px;
    margin-top: 2px;
    flex-shrink: 0;
    color: ${({ theme }) => theme.color.primary + '66'};
  }
  & span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const AssigneeChip = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  border: 1px solid ${({ theme, $active }) => $active ? theme.color.primary : theme.color.border};
  background: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.card};
  color: ${({ theme, $active }) => $active ? theme.color.primaryForeground : theme.color.mutedForeground};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { border-color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.primary + '80'}; }
  & svg { width: 10px; height: 10px; }
`;

const PanelTitleInput = styled(Input)`
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  border: 0;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  border-radius: 0;
  padding: ${({ theme }) => `${theme.spacing[1]} 0`};
  background: transparent;

  &:focus-within {
    border-color: ${({ theme }) => theme.color.primary};
    box-shadow: none;
  }
`;

const ChecklistItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
`;

const RecurringBlock = styled.div`
  background: ${({ theme }) => theme.color.muted + '40'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const ChecklistBox = styled.div`
  background: ${({ theme }) => theme.color.muted + '40'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[2]};
  max-height: 7rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const AIPlanCard = styled(Card)`
  border-color: ${({ theme }) => theme.color.primary + '33'};
  background: ${({ theme }) => theme.color.primary + '08'};
`;

const PlanRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const PlanRank = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primary};
  flex-shrink: 0;
`;

/* ── PriorityChip ───────────────────────────────────────────────────── */

function PriorityChip({ priority }: { priority: string }) {
  const p = PRIORITIES.find(x => x.value === priority);
  return <Badge tone={p?.tone ?? 'neutral'} dot size="sm">{p?.label ?? priority}</Badge>;
}

/* ── TaskCard ───────────────────────────────────────────────────────── */

function TaskCard({
  task, onClick, onStatusChange,
}: {
  task: Task;
  onClick: () => void;
  onStatusChange?: (id: string, status: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = task.due_date ? new Date(task.due_date) : null;
  const isOverdue = !!(due && due < today && task.status !== 'done');
  const isDueToday = !!(due && due.getTime() === today.getTime());
  const doneItems = (task.checklist || []).filter((c: { done: boolean }) => c.done).length;
  const totalItems = (task.checklist || []).length;
  const visibleTags = (task.tags || []).slice(0, 2);
  const extraTags = (task.tags || []).length - visibleTags.length;

  return (
    <TaskCardRoot ref={setNodeRef} style={style} $dragging={isDragging} onClick={onClick}>
      <DragHandle
        className="drag-handle"
        {...attributes} {...listeners}
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical />
      </DragHandle>

      <TaskBody>
        <TaskTitle>{task.title}</TaskTitle>
        {task.client_name && <TaskClient>{task.client_name}</TaskClient>}

        <TaskMetaRow>
          <PriorityChip priority={task.priority} />
          {task.due_date && (
            <DateChip $tone={isOverdue ? 'destructive' : isDueToday ? 'warning' : 'neutral'}>
              <Calendar />
              {task.due_date.slice(5)}
            </DateChip>
          )}
          {totalItems > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 10, color: 'var(--ledgr-muted)' }}>
              <Check style={{ width: 10, height: 10 }} />{doneItems}/{totalItems}
            </span>
          )}
          {visibleTags.map((tag: string) => tag === 'adhoc'
            ? <Badge key={tag} tone="accent" size="sm">Ad-hoc</Badge>
            : <TagChip key={tag}>{tag}</TagChip>)}
          {extraTags > 0 && <span style={{ fontSize: 10, color: 'var(--ledgr-muted)' }}>+{extraTags}</span>}
        </TaskMetaRow>

        {onStatusChange && (
          <div style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
            <Badge tone={STATUS_TONE[task.status] ?? 'neutral'} size="sm" dot>
              {STATUS_OPTS.find(s => s.value === task.status)?.label ?? task.status}
            </Badge>
          </div>
        )}
      </TaskBody>
    </TaskCardRoot>
  );
}

/* ── TaskDetailPanel ────────────────────────────────────────────────── */

function TaskDetailPanel({
  task, clients, staff, onClose,
}: {
  task: Task;
  clients: Client[];
  staff: Array<{ id: string; name: string; role: string }>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { role: currentUserRole } = useAuth();
  const [form, setForm] = useState({ ...task });

  const availableStatuses = STATUS_OPTS.filter(s => currentUserRole === 'staff' ? s.value !== 'done' : true);

  const update = useMutation({
    mutationFn: (data: Partial<Task>) => api.patch<Task>(`/tasks/${task.id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tasks'] }); },
  });

  const set = (key: keyof Task, value: unknown) => {
    setForm(prev => ({ ...prev, [key]: value }));
    update.mutate({ [key]: value });
  };

  const toggleAssignee = (userId: string) => {
    const current = form.assignee_ids || [];
    const next = current.includes(userId) ? current.filter(id => id !== userId) : [...current, userId];
    set('assignee_ids', next);
  };

  return (
    <Sheet open onOpenChange={() => onClose()} side="right" size="448px" title="Task Details">
      <Stack gap={4}>
        <PanelTitleInput
          value={form.title}
          onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
          onBlur={() => update.mutate({ title: form.title })}
        />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Stack gap={1}>
            <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Status</Label>
            <Select
              value={form.status}
              onChange={(v) => set('status', v)}
              options={availableStatuses}
              size="sm"
              aria-label="Status"
            />
          </Stack>
          <Stack gap={1}>
            <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Priority</Label>
            <Select
              value={form.priority}
              onChange={(v) => set('priority', v)}
              options={PRIORITIES.map(p => ({ value: p.value, label: p.label }))}
              size="sm"
              aria-label="Priority"
            />
          </Stack>
          <Stack gap={1}>
            <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Due Date</Label>
            <DatePicker
              value={form.due_date || ''}
              onChange={(v) => set('due_date', v || null)}
              aria-label="Due date"
            />
          </Stack>
          <Stack gap={1}>
            <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Client</Label>
            <Select
              value={form.client_id || '__none__'}
              onChange={(v) => set('client_id', v === '__none__' ? null : v)}
              options={[{ value: '__none__', label: 'None' }, ...clients.map(c => ({ value: c.id, label: c.name }))]}
              size="sm"
              aria-label="Client"
            />
          </Stack>
        </div>

        <Separator />

        <Stack gap={2}>
          <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <User2 style={{ width: 12, height: 12 }} />Assignees
          </Label>
          <Stack direction="row" gap={1} wrap>
            {staff.map(u => {
              const assigned = (form.assignee_ids || []).includes(u.id);
              return (
                <AssigneeChip key={u.id} type="button" $active={assigned} onClick={() => toggleAssignee(u.id)}>
                  {assigned && <Check />}{u.name}
                </AssigneeChip>
              );
            })}
          </Stack>
        </Stack>

        <Stack gap={1}>
          <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Tag style={{ width: 12, height: 12 }} />Tags
          </Label>
          <Input
            placeholder="comma,separated,tags"
            value={(form.tags || []).join(', ')}
            onChange={(e) => setForm(p => ({ ...p, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) }))}
            onBlur={() => update.mutate({ tags: form.tags })}
            size="sm"
          />
        </Stack>

        {form.client_id && form.is_billable && !form.billed_invoice_id && (
          <Button
            variant="outline"
            startIcon={<ReceiptIcon />}
            onClick={() => navigate(`/billing?client=${form.client_id}&title=${encodeURIComponent(form.title)}`)}
          >
            Bill Client for This Task
          </Button>
        )}

        <Separator />

        <Stack gap={1}>
          <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Description</Label>
          <Textarea
            placeholder="Add description..."
            value={form.description || ''}
            onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))}
            onBlur={() => update.mutate({ description: form.description })}
            rows={4}
          />
        </Stack>

        <Stack gap={1}>
          <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Checklist</Label>
          {(form.checklist || []).map((item, i) => (
            <ChecklistItem key={i}>
              <Checkbox
                checked={item.done}
                onChange={(e) => {
                  const updated = form.checklist.map((c, ci) => ci === i ? { ...c, done: e.target.checked } : c);
                  set('checklist', updated);
                }}
                size="sm"
              />
              <span style={{ textDecoration: item.done ? 'line-through' : 'none', color: item.done ? 'var(--ledgr-muted)' : 'inherit' }}>
                {item.text}
              </span>
            </ChecklistItem>
          ))}
          <Button
            variant="link"
            size="sm"
            onClick={() => set('checklist', [...(form.checklist || []), { text: 'New item', done: false }])}
          >
            + Add checklist item
          </Button>
        </Stack>
      </Stack>
    </Sheet>
  );
}

/* ── TaskTable ──────────────────────────────────────────────────────── */

function TaskTable({
  tasks, onRowClick, onStatusChange,
}: {
  tasks: Task[];
  onRowClick: (t: Task) => void;
  onStatusChange?: (id: string, status: string) => void;
}) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Task</Th>
            <Th>Status</Th>
            <Th>Priority</Th>
            <Th>Client</Th>
            <Th>Project</Th>
            <Th>Due Date</Th>
          </tr>
        </thead>
        <tbody>
          {tasks.map(task => (
            <TrRow key={task.id}>
              <Td>
                <RowTitleBtn type="button" onClick={() => onRowClick(task)}>{task.title}</RowTitleBtn>
                {task.tags?.length > 0 && (
                  <Stack direction="row" gap={1} wrap style={{ marginTop: 4 }}>
                    {task.tags.map((t: string) => <TagChip key={t}>{t}</TagChip>)}
                  </Stack>
                )}
              </Td>
              <Td onClick={e => e.stopPropagation()}>
                <div style={{ width: 140 }}>
                  <Select
                    value={task.status}
                    onChange={(v) => onStatusChange?.(task.id, v)}
                    options={STATUS_OPTS}
                    size="sm"
                    aria-label="Task status"
                  />
                </div>
              </Td>
              <Td><PriorityChip priority={task.priority} /></Td>
              <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{task.client_name || '—'}</Td>
              <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{task.project_name || '—'}</Td>
              <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{task.due_date || '—'}</Td>
            </TrRow>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/* ── TemplatesView ──────────────────────────────────────────────────── */

function TemplatesView({
  clients, projects, staff, onTaskCreated,
}: {
  clients: Client[];
  projects: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; name: string }>;
  onTaskCreated: () => void;
}) {
  const [prefill, setPrefill] = useState<Partial<{
    title: string; description: string; priority: string;
    due_date: string; checklist_items: Array<{ text: string; done: boolean }>;
    tags: string[];
  }> | null>(null);

  const { data: savedTemplates = [] } = useQuery<TaskTemplate[]>({
    queryKey: ['task-templates'],
    queryFn: () => api.get('/settings/task-templates'),
  });

  const allTemplates = [
    ...BUILTIN_TEMPLATES.map((t, i) => ({ ...t, id: `builtin-${i}`, _builtin: true })),
    ...savedTemplates.map(t => ({ ...t, _builtin: false })),
  ];

  const handleUse = (tpl: (typeof allTemplates)[number]) => {
    const today = new Date();
    const dueDate = tpl.default_duration_days
      ? new Date(today.getTime() + tpl.default_duration_days * 86400000).toISOString().split('T')[0]
      : '';
    setPrefill({
      title: tpl.name,
      description: tpl.description || '',
      priority: tpl.default_priority === 'high' ? 'high'
              : tpl.default_priority === 'medium' || tpl.default_priority === 'med' ? 'med'
              : 'low',
      due_date: dueDate,
      checklist_items: tpl.checklist,
      tags: tpl.tags,
    });
  };

  return (
    <Stack gap={5}>
      <div>
        <strong>Compliance Task Templates</strong>
        <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted)' }}>
          Ready-made checklists for common CA filings. Click "Use Template" to create a task pre-filled with the right checklist.
          Add custom templates in <span style={{ color: 'var(--ledgr-primary)', fontWeight: 500 }}>Settings → Templates</span>.
        </p>
      </div>

      <TplGrid>
        {allTemplates.map(tpl => (
          <TplCard key={tpl.id}>
            <Stack direction="row" justify="between" align="start" style={{ marginBottom: 8 }}>
              <Stack gap={1} style={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" gap={1} wrap>
                  {tpl.compliance_type && <Badge tone={COMPLIANCE_TONE[tpl.compliance_type] ?? 'neutral'} size="sm">{tpl.compliance_type}</Badge>}
                  {!tpl._builtin && <Badge tone="primary" size="sm">Custom</Badge>}
                </Stack>
                <strong style={{ fontSize: 14, lineHeight: 1.3 }}>{tpl.name}</strong>
              </Stack>
              <PriorityDot $priority={tpl.default_priority} />
            </Stack>

            {tpl.description && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: 8 }}>
                {tpl.description}
              </p>
            )}

            <Stack direction="row" gap={3} style={{ fontSize: 12, color: 'var(--ledgr-muted)', marginBottom: 12 }}>
              {tpl.default_duration_days && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <Clock style={{ width: 12, height: 12 }} />{tpl.default_duration_days}d
                </span>
              )}
              {tpl.checklist.length > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <Check style={{ width: 12, height: 12 }} />{tpl.checklist.length} steps
                </span>
              )}
            </Stack>

            {tpl.checklist.length > 0 && (
              <ChecklistPreview>
                {tpl.checklist.slice(0, 3).map((item, i) => (
                  <ChecklistLine key={i}>
                    <ChevronRight />
                    <span>{item.text}</span>
                  </ChecklistLine>
                ))}
                {tpl.checklist.length > 3 && (
                  <p style={{ margin: 0, fontSize: 10, color: 'var(--ledgr-muted)', paddingLeft: 16 }}>
                    +{tpl.checklist.length - 3} more steps
                  </p>
                )}
              </ChecklistPreview>
            )}

            <div style={{ marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--ledgr-border)' }}>
              <Button variant="outline" size="sm" fullWidth startIcon={<Plus />} onClick={() => handleUse(tpl)}>
                Use Template
              </Button>
            </div>
          </TplCard>
        ))}
      </TplGrid>

      {prefill && (
        <CreateTaskDialog
          open={!!prefill}
          onClose={() => setPrefill(null)}
          clients={clients}
          projects={projects}
          staff={staff}
          prefill={prefill}
          onCreated={() => { setPrefill(null); onTaskCreated(); }}
        />
      )}
    </Stack>
  );
}

/* ── Main Page ──────────────────────────────────────────────────────── */

export function TasksPage() {
  const [view, setView] = useState<'kanban' | 'table' | 'backlog' | 'templates'>('kanban');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [filterProject, setFilterProject] = useState<string>('all');
  const queryClient = useQueryClient();
  const { role, userId } = useAuth();
  const { ai } = useFeatures();
  const [myTasksOnly, setMyTasksOnly] = useState(role === 'staff');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor));

  const { data: tasks = [] } = useQuery<Task[]>({ queryKey: ['tasks'], queryFn: () => api.get('/tasks') });
  const { data: backlogTasks = [] } = useQuery<Task[]>({ queryKey: ['tasks-backlog'], queryFn: () => api.get('/tasks?backlog=true') });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const { data: projects = [] } = useQuery<Array<{ id: string; name: string; color: string }>>({ queryKey: ['projects'], queryFn: () => api.get('/tasks/projects') });
  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({ queryKey: ['staff'], queryFn: () => api.get('/settings/staff') });
  const { data: backlogPlan, refetch: fetchPlan, isFetching: planLoading } = useQuery({
    queryKey: ['backlog-plan'],
    queryFn: () => api.get<{ summary: string; plan: Array<{ rank: number; title: string; client: string; reason: string; estimated_effort: string }>; total_penalty_risk: string }>('/ai/backlog-plan'),
    enabled: false, retry: false,
  });

  const updateTask = useMutation({
    mutationFn: ({ id, ...data }: Partial<Task> & { id: string }) => api.patch<Task>(`/tasks/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const colKey = STATUS_COLS.find(c => c.key === String(over.id))?.key;
    if (colKey) {
      if (colKey === 'done' && role === 'staff') return;
      updateTask.mutate({ id: String(active.id), status: colKey });
    }
  };

  const userFilteredTasks = myTasksOnly && userId
    ? tasks.filter(t => (t.assignee_ids || []).includes(userId) || t.assignee_id === userId)
    : tasks;
  const filteredTasks = filterProject === 'all' ? userFilteredTasks : userFilteredTasks.filter(t => t.project_id === filterProject);

  return (
    <Shell>
      <PageHeader
        icon={<CheckSquare />}
        eyebrow="Work Management"
        title="Tasks"
        subtitle={
          <>
            {tasks.length} total
            {backlogTasks.length > 0 && (
              <span style={{ color: 'var(--ledgr-destructive)', fontWeight: 500 }}> · {backlogTasks.length} overdue</span>
            )}
          </>
        }
        actions={view !== 'templates' ? (
          <Button size="sm" startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Task</Button>
        ) : undefined}
      />

      <Toolbar>
        <SegmentedControl
          value={view}
          onChange={(v) => setView(v as typeof view)}
          size="sm"
          aria-label="View"
          options={[
            { value: 'kanban',    icon: <LayoutGrid style={{ width: 14, height: 14 }} />,    label: 'Board' },
            { value: 'table',     icon: <List style={{ width: 14, height: 14 }} />,          label: 'Table' },
            {
              value: 'backlog',
              icon: <AlertTriangle style={{ width: 14, height: 14 }} />,
              label: 'Backlog',
              badge: backlogTasks.length > 0 ? <Badge tone="destructive" size="sm">{backlogTasks.length}</Badge> : undefined,
            },
            { value: 'templates', icon: <LayoutTemplate style={{ width: 14, height: 14 }} />, label: 'Templates' },
          ]}
        />

        <MyToggle type="button" $active={myTasksOnly} onClick={() => setMyTasksOnly(prev => !prev)}>
          <User2 />{myTasksOnly ? 'My Tasks' : 'All Tasks'}
        </MyToggle>

        {projects.length > 0 && (
          <div style={{ minWidth: 140, maxWidth: 200 }}>
            <Select
              value={filterProject}
              onChange={setFilterProject}
              options={[
                { value: 'all', label: 'All Projects' },
                ...projects.map(p => ({ value: p.id, label: p.name })),
              ]}
              size="sm"
              aria-label="Project filter"
            />
          </div>
        )}
      </Toolbar>

      {view === 'kanban' && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <KanbanRow>
            {STATUS_COLS.map(col => {
              const colTasks = filteredTasks.filter(t => t.status === col.key);
              return (
                <Column key={col.key} $tone={col.accent}>
                  <ColHeader>
                    <ColTitle>
                      <ColDot $tone={col.accent} />
                      {col.label}
                    </ColTitle>
                    <ColCount $hasItems={colTasks.length > 0}>{colTasks.length}</ColCount>
                  </ColHeader>
                  <ColBody>
                    <SortableContext items={colTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                      {colTasks.map(task => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onClick={() => setSelectedTask(task)}
                          onStatusChange={(id, status) => updateTask.mutate({ id, status })}
                        />
                      ))}
                    </SortableContext>
                    <DropZone id={col.key} $empty={colTasks.length === 0} />
                  </ColBody>
                </Column>
              );
            })}
          </KanbanRow>
        </DndContext>
      )}

      {view === 'table' && (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={<CheckSquare />}
            title="No tasks"
            description="No tasks match your current filters."
            action={<Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Task</Button>}
          />
        ) : (
          <TaskTable
            tasks={filteredTasks}
            onRowClick={setSelectedTask}
            onStatusChange={(id, status) => updateTask.mutate({ id, status })}
          />
        )
      )}

      {view === 'backlog' && (
        <Stack gap={4}>
          <Stack direction="row" justify="between" align="center">
            <strong style={{ color: 'var(--ledgr-destructive)' }}>Overdue Tasks</strong>
            {/* The planner is an AI feature, off for this release. The backlog
                list itself is not — it stays, just without the plan button. */}
            {ai && (
              <Button variant="outline" size="sm" loading={planLoading} startIcon={<Sparkles />} onClick={() => fetchPlan()}>
                AI Catch-up Plan
              </Button>
            )}
          </Stack>
          {backlogPlan && (
            <AIPlanCard>
              <Stack gap={3}>
                <strong style={{ fontSize: 14 }}>{backlogPlan.summary}</strong>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-destructive)', fontWeight: 600 }}>
                  Estimated daily penalty: {backlogPlan.total_penalty_risk}
                </p>
                {backlogPlan.plan.map(item => (
                  <PlanRow key={item.rank}>
                    <PlanRank>#{item.rank}</PlanRank>
                    <div>
                      <strong style={{ fontSize: 14 }}>{item.title}</strong>
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{item.client} · {item.reason}</p>
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>Effort: {item.estimated_effort}</p>
                    </div>
                  </PlanRow>
                ))}
                <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)', fontStyle: 'italic' }}>
                  AI-generated. Review priorities before acting.
                </p>
              </Stack>
            </AIPlanCard>
          )}
          {backlogTasks.length === 0 ? (
            <EmptyState icon={<CheckSquare />} title="No overdue tasks" description="Excellent — your firm is on top of all tasks." />
          ) : (
            <TaskTable
              tasks={backlogTasks}
              onRowClick={setSelectedTask}
              onStatusChange={(id, status) => updateTask.mutate({ id, status })}
            />
          )}
        </Stack>
      )}

      {view === 'templates' && (
        <TemplatesView
          clients={clients}
          projects={projects}
          staff={staff}
          onTaskCreated={() => { setView('kanban'); queryClient.invalidateQueries({ queryKey: ['tasks'] }); }}
        />
      )}

      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          clients={clients}
          staff={staff}
          onClose={() => setSelectedTask(null)}
        />
      )}

      <CreateTaskDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        clients={clients}
        projects={projects}
        staff={staff}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['tasks'] })}
      />
    </Shell>
  );
}

/* ── CreateTaskDialog ───────────────────────────────────────────────── */

function CreateTaskDialog({
  open, onClose, clients, projects, staff, prefill, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  clients: Client[];
  projects: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; name: string }>;
  prefill?: Partial<{
    title: string; description: string; priority: string;
    due_date: string; checklist_items: Array<{ text: string; done: boolean }>;
    tags: string[];
  }> | null;
  onCreated?: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: prefill?.title || '',
    description: prefill?.description || '',
    priority: prefill?.priority || 'med',
    due_date: prefill?.due_date || '',
    client_id: '',
    project_id: '',
    assignee_ids: [] as string[],
    is_recurring: false,
    recurrence_period: 'monthly',
    is_adhoc: false,
    checklist: prefill?.checklist_items || [] as Array<{ text: string; done: boolean }>,
    tags: prefill?.tags || [] as string[],
  });

  useEffect(() => {
    if (prefill) {
      setForm(f => ({
        ...f,
        title:       prefill.title       || f.title,
        description: prefill.description || f.description,
        priority:    prefill.priority    || f.priority,
        due_date:    prefill.due_date    || f.due_date,
        checklist:   prefill.checklist_items || f.checklist,
        tags:        prefill.tags        || f.tags,
      }));
    }
  }, [prefill]);

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/tasks', {
      title: data.title,
      description: data.description || null,
      priority: data.priority,
      due_date: data.due_date || null,
      client_id: data.client_id || null,
      project_id: data.project_id || null,
      assignee_ids: data.assignee_ids,
      is_recurring: data.is_recurring,
      recurrence_period: data.is_recurring ? data.recurrence_period : null,
      checklist: data.checklist,
      tags: data.is_adhoc && !data.tags.includes('adhoc') ? [...data.tags, 'adhoc'] : data.tags,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onCreated?.();
      onClose();
      setForm({
        title: '', description: '', priority: 'med', due_date: '',
        client_id: '', project_id: '', assignee_ids: [],
        is_recurring: false, recurrence_period: 'monthly', is_adhoc: false,
        checklist: [], tags: [],
      });
    },
  });

  const toggleAssignee = (id: string) => setForm(p => ({
    ...p,
    assignee_ids: p.assignee_ids.includes(id) ? p.assignee_ids.filter(x => x !== id) : [...p.assignee_ids, id],
  }));

  const fromPrefill = !!prefill;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={fromPrefill ? 'New Task from Template' : 'Create Task'}
      description={fromPrefill ? 'Pre-filled from template — review and assign to a client before creating.' : undefined}
      size="md"
    >
      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={3}>
          <Input
            placeholder="Task title"
            value={form.title}
            onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
            required
          />
          <Textarea
            placeholder="Description (optional)"
            value={form.description}
            onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))}
            rows={3}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Priority</Label>
              <Select
                value={form.priority}
                onChange={(v) => setForm(p => ({ ...p, priority: v }))}
                options={PRIORITIES.map(p => ({ value: p.value, label: p.label }))}
              />
            </Stack>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Due Date</Label>
              <DatePicker value={form.due_date} onChange={(v) => setForm(p => ({ ...p, due_date: v }))} aria-label="Due date" />
            </Stack>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Client</Label>
              <Select
                value={form.client_id || '__none__'}
                onChange={(v) => setForm(p => ({ ...p, client_id: v === '__none__' ? '' : v }))}
                options={[{ value: '__none__', label: 'None' }, ...clients.map(c => ({ value: c.id, label: c.name }))]}
              />
            </Stack>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Project</Label>
              <Select
                value={form.project_id || '__none__'}
                onChange={(v) => setForm(p => ({ ...p, project_id: v === '__none__' ? '' : v }))}
                options={[{ value: '__none__', label: 'None' }, ...projects.map(p => ({ value: p.id, label: p.name }))]}
              />
            </Stack>
          </div>

          <RecurringBlock>
            <Stack direction="row" justify="between" align="center">
              <Stack direction="row" align="center" gap={2}>
                <RefreshCw style={{ width: 14, height: 14, color: 'var(--ledgr-primary)' }} />
                <Label style={{ fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>Recurring Task</Label>
              </Stack>
              <Switch
                checked={form.is_recurring}
                onChange={(e) => setForm(p => ({ ...p, is_recurring: e.target.checked }))}
                size="sm"
              />
            </Stack>
            {form.is_recurring && (
              <Stack gap={1}>
                <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Repeat every</Label>
                <Select
                  value={form.recurrence_period}
                  onChange={(v) => setForm(p => ({ ...p, recurrence_period: v }))}
                  options={RECURRENCE_OPTIONS}
                />
                <p style={{ margin: 0, fontSize: 10, color: 'var(--ledgr-muted)' }}>
                  A new task will be auto-created when this one is marked Done.
                </p>
              </Stack>
            )}
          </RecurringBlock>

          <RecurringBlock>
            <Stack direction="row" justify="between" align="center">
              <Stack direction="row" align="center" gap={2}>
                <Sparkles style={{ width: 14, height: 14, color: 'var(--ledgr-accent)' }} />
                <Label style={{ fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>Ad-hoc Task</Label>
              </Stack>
              <Switch
                checked={form.is_adhoc}
                onChange={(e) => setForm(p => ({ ...p, is_adhoc: e.target.checked }))}
                size="sm"
              />
            </Stack>
            {form.is_adhoc && (
              <p style={{ margin: 0, fontSize: 10, color: 'var(--ledgr-muted)' }}>
                A one-off request outside the regular compliance calendar — tagged "Ad-hoc" so it's easy to spot and bill separately.
              </p>
            )}
          </RecurringBlock>

          {form.checklist.length > 0 && (
            <Stack gap={1}>
              <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>
                Checklist ({form.checklist.length} items from template)
              </Label>
              <ChecklistBox>
                {form.checklist.map((item, i) => (
                  <ChecklistLine key={i}>
                    <Check />
                    <span>{item.text}</span>
                  </ChecklistLine>
                ))}
              </ChecklistBox>
            </Stack>
          )}

          <Stack gap={1}>
            <Label style={{ fontSize: 11 }}>Assignees</Label>
            <Stack direction="row" gap={1} wrap>
              {staff.map(u => {
                const assigned = form.assignee_ids.includes(u.id);
                return (
                  <AssigneeChip type="button" key={u.id} $active={assigned} onClick={() => toggleAssignee(u.id)}>
                    {assigned && <Check />}{u.name}
                  </AssigneeChip>
                );
              })}
            </Stack>
          </Stack>

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" loading={mutation.isPending} disabled={!form.title.trim()}>Create Task</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
