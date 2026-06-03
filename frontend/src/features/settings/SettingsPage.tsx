/**
 * SettingsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * 7 tabs: Firm / Team / Templates / Reminders / Automation / Offices / Data / Audit
 */
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Card, CardHeader, CardTitle,
  Button, Input, Label, Textarea, Select, Switch,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Dialog, Badge, EmptyState, Skeleton, Avatar,
  PageHeader, Stack,
} from '@ledgr/ui';
import {
  AlertTriangle, Download, Archive, Trash2, Shield, LayoutTemplate,
  Plus, Pencil, Trash, Bell, Zap, ChevronRight, Building2, MapPin, Phone, Hash, Clock, Tag, MessageSquare,
} from 'lucide-react';
import { api } from '@/api/client';
import { PRIORITY_EDIT_OPTIONS } from '@/lib/selectIcons';
import type { Firm, Client, AuditLogEntry } from '@/types';
import { useAuth } from '@/lib/auth';
import { WhatsAppSettings } from './WhatsAppSettings';

/* ── Shell ──────────────────────────────────────────────────────────── */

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

const Muted = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const SectionIntro = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SectionTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
`;

const FormGrid = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols ?? 2}, 1fr);
  gap: ${({ theme }) => theme.spacing[4]};
`;

const FormFull = styled.div`
  grid-column: 1 / -1;
`;

const Limit = styled.div<{ $max?: string }>`
  max-width: ${({ $max }) => $max ?? '32rem'};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const ListRow = styled.div<{ $clickable?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[2]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  border-radius: ${({ theme }) => theme.radii.md};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:last-child { border-bottom: none; }
  &:hover { background: ${({ theme, $clickable }) => $clickable ? theme.color.muted : 'transparent'}; }
`;

const TemplateGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
`;

const TplCard = styled(Card)`
  cursor: default;
  & .actions { opacity: 0; transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard}; }
  &:hover .actions { opacity: 1; }
`;

const IconBtn = styled.button<{ $destructive?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme, $destructive }) => $destructive ? theme.color.destructive : theme.color.mutedForeground};
  cursor: pointer;
  @media (pointer: coarse) { min-width: 40px; min-height: 40px; }
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme, $destructive }) => $destructive ? theme.color.destructive + '15' : theme.color.muted}; color: ${({ theme, $destructive }) => $destructive ? theme.color.destructive : theme.color.foreground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 14px; height: 14px; }
`;

const ToggleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const RuleBlock = styled.div<{ $tone: 'info' | 'success' }>`
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid ${({ theme, $tone }) => ({
    info: theme.color.info + '40',
    success: theme.color.success + '40',
  }[$tone])};
  background: ${({ theme, $tone }) => ({
    info: theme.color.info + '0D',
    success: theme.color.success + '0D',
  }[$tone])};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const RuleLabel = styled.p<{ $tone: 'info' | 'success' }>`
  margin: 0;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme, $tone }) => ({
    info: theme.color.info,
    success: theme.color.success,
  }[$tone])};
`;

const TplMeta = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  margin-top: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};

  & svg { width: 12px; height: 12px; }
  & > span { display: inline-flex; align-items: center; gap: 4px; }
`;

const OfficeRow = styled(Card)<{ $primary: boolean }>`
  ${({ $primary, theme }) => $primary && `
    border-color: ${theme.color.primary + '4D'};
    background: ${theme.color.primary + '08'};
  `}
  & .actions { opacity: 0; transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard}; }
  &:hover .actions { opacity: 1; }
`;

const OfficeIcon = styled.div<{ $primary: boolean }>`
  width: 40px;
  height: 40px;
  border-radius: ${({ theme }) => theme.radii.xl};
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme, $primary }) => $primary ? theme.color.primary + '15' : theme.color.muted};
  color: ${({ theme, $primary }) => $primary ? theme.color.primary : theme.color.mutedForeground};
  & svg { width: 20px; height: 20px; }
`;

const TogglePill = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '40'};
  border-radius: ${({ theme }) => theme.radii.md};
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function SettingsPage() {
  const { role } = useAuth();
  // Deep-linkable tabs (e.g. /settings?tab=whatsapp from the WhatsApp Hub).
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'firm';
  const setTab = (v: string) => setParams(v === 'firm' ? {} : { tab: v }, { replace: true });

  return (
    <Shell>
      <PageHeader
        icon={<Shield />}
        eyebrow="Firm Settings"
        title="Settings"
        subtitle="Manage your firm, team, templates and automations"
      />

      <Tabs value={tab} onValueChange={setTab} variant="underline">
        <TabsList>
          <TabsTrigger value="firm">Firm Profile</TabsTrigger>
          <TabsTrigger value="staff">Team</TabsTrigger>
          <TabsTrigger value="templates"><LayoutTemplate style={{ width: 14, height: 14 }} />Templates</TabsTrigger>
          <TabsTrigger value="reminders"><Bell style={{ width: 14, height: 14 }} />Reminders</TabsTrigger>
          <TabsTrigger value="automation"><Zap style={{ width: 14, height: 14 }} />Automation</TabsTrigger>
          <TabsTrigger value="whatsapp"><MessageSquare style={{ width: 14, height: 14 }} />WhatsApp</TabsTrigger>
          {role === 'owner' && <TabsTrigger value="offices"><Building2 style={{ width: 14, height: 14 }} />Offices</TabsTrigger>}
          <TabsTrigger value="data">Data</TabsTrigger>
          {role === 'owner' && <TabsTrigger value="audit">Audit Log</TabsTrigger>}
        </TabsList>

        <TabsContent value="firm"><FirmSettings /></TabsContent>
        <TabsContent value="staff"><StaffSettings /></TabsContent>
        <TabsContent value="templates"><TaskTemplatesSettings /></TabsContent>
        <TabsContent value="reminders"><ReminderSettings /></TabsContent>
        <TabsContent value="automation"><AutomationSettings /></TabsContent>
        <TabsContent value="whatsapp"><WhatsAppSettings /></TabsContent>
        {role === 'owner' && <TabsContent value="offices"><OfficesSettings /></TabsContent>}
        <TabsContent value="data"><DataManagement /></TabsContent>
        {role === 'owner' && <TabsContent value="audit"><AuditLogView /></TabsContent>}
      </Tabs>
    </Shell>
  );
}

/* ── Firm Profile ───────────────────────────────────────────────────── */

function FirmSettings() {
  const { data: firm } = useQuery<Firm>({ queryKey: ['firm'], queryFn: () => api.get('/settings/firm') });
  const [form, setForm] = useState<Partial<Firm>>({});
  const queryClient = useQueryClient();

  const update = useMutation({
    mutationFn: (data: Partial<Firm>) => api.patch('/settings/firm', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['firm'] }),
  });

  if (!firm) return <Skeleton height={240} />;
  const f = { ...firm, ...form };

  return (
    <Card>
      <CardHeader><CardTitle>Firm Profile</CardTitle></CardHeader>
      <form onSubmit={(e) => { e.preventDefault(); update.mutate(form); }}>
        <Limit>
          <Stack gap={1}><Label>Firm Name</Label><Input value={f.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Stack>
          <Stack gap={1}><Label>CA Name</Label><Input value={f.ca_name} onChange={(e) => setForm({ ...form, ca_name: e.target.value })} /></Stack>
          <Stack gap={1}><Label>Membership No.</Label><Input value={f.membership_no || ''} onChange={(e) => setForm({ ...form, membership_no: e.target.value })} /></Stack>
          <Stack gap={1}><Label>GSTIN</Label><Input value={f.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></Stack>
          <Stack gap={1}><Label>Address</Label><Input value={f.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Stack>
          <Stack gap={1}>
            <Label>Phone</Label>
            <Input type="tel" value={f.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" />
          </Stack>
          <Stack gap={1}>
            <Label>UPI ID (for invoice QR payments)</Label>
            <Input
              value={f.upi_id || ''}
              onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
              placeholder="yourname@upi or yourname@okaxis"
              style={{ fontFamily: 'monospace' }}
            />
            <p style={{ margin: 0, fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>
              When set, a UPI QR code is automatically added to printed invoices so clients can pay via PhonePe, GPay, or Paytm.
            </p>
          </Stack>
          <Stack gap={1}>
            <Label>AI assistant cost policy</Label>
            <Select
              value={f.ai_escalation_mode || 'auto'}
              onChange={(v) => setForm({ ...form, ai_escalation_mode: v as 'auto' | 'ask' })}
              options={[
                { value: 'auto', label: 'Auto — use AI automatically when needed' },
                { value: 'ask', label: 'Ask first — confirm before spending AI credits' },
              ]}
            />
            <p style={{ margin: 0, fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>
              The assistant answers most questions free from your data &amp; built-in FAQ. This controls what happens
              for questions only AI can answer: <strong>Auto</strong> answers immediately; <strong>Ask first</strong> shows
              an “Ask AI” button so you opt in before using credits.
            </p>
          </Stack>
          <div><Button type="submit" loading={update.isPending}>Save Changes</Button></div>
        </Limit>
      </form>
    </Card>
  );
}

/* ── Team ───────────────────────────────────────────────────────────── */

const ROLE_TONES: Record<string, 'accent' | 'info' | 'neutral'> = {
  owner: 'accent', maintainer: 'info', staff: 'neutral',
};

function StaffSettings() {
  const { role: myRole } = useAuth();
  const navigate = useNavigate();
  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; email: string; role: string }>>({
    queryKey: ['staff'], queryFn: () => api.get('/settings/staff'),
  });

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" justify="between" align="center">
          <CardTitle>Team Members</CardTitle>
          {myRole === 'owner' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              style={{ fontSize: 12, color: 'var(--ledgr-primary)', background: 'transparent', border: 'none', cursor: 'pointer' }}
            >
              Manage in Admin →
            </button>
          )}
        </Stack>
      </CardHeader>
      <Stack gap={0}>
        {staff.map((s) => (
          <ListRow
            key={s.id}
            $clickable={myRole === 'owner'}
            onClick={() => myRole === 'owner' && navigate(`/admin/staff/${s.id}`)}
          >
            <Stack direction="row" align="center" gap={3}>
              <Avatar name={s.name} size="sm" />
              <div>
                <SectionTitle>{s.name}</SectionTitle>
                <Muted>{s.email}</Muted>
              </div>
            </Stack>
            <Stack direction="row" align="center" gap={2}>
              <Badge tone={ROLE_TONES[s.role] ?? 'neutral'} size="sm">{s.role}</Badge>
              {myRole === 'owner' && <ChevronRight style={{ width: 14, height: 14, color: 'var(--ledgr-muted)' }} />}
            </Stack>
          </ListRow>
        ))}
      </Stack>
    </Card>
  );
}

/* ── Data Management ────────────────────────────────────────────────── */

function DataManagement() {
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [selected, setSelected] = useState<string>('');
  const [action, setAction] = useState<'archive' | 'delete' | null>(null);
  const [confirm, setConfirm] = useState('');
  const queryClient = useQueryClient();
  const { role } = useAuth();

  const selectedClient = clients.find(c => c.id === selected);

  const exportData = useMutation({ mutationFn: (id: string) => api.post<Record<string, unknown>>(`/settings/clients/${id}/export`) });
  const archiveClient = useMutation({
    mutationFn: (id: string) => api.post(`/settings/clients/${id}/archive`, { client_name_confirm: confirm }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['clients'] }); setAction(null); setConfirm(''); },
  });
  const deleteClient = useMutation({
    mutationFn: (id: string) => api.post(`/settings/clients/${id}/delete`, { client_name_confirm: confirm }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['clients'] }); setAction(null); setConfirm(''); },
  });

  return (
    <Stack gap={4}>
      <Card>
        <CardHeader>
          <CardTitle><Stack direction="row" align="center" gap={2}><Shield style={{ width: 18, height: 18 }} />Client Data Management</Stack></CardTitle>
        </CardHeader>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label>Select Client</Label>
            <div style={{ maxWidth: 320 }}>
              <Select
                value={selected}
                onChange={setSelected}
                options={clients.map(c => ({ value: c.id, label: c.name }))}
                placeholder="Choose client"
              />
            </div>
          </Stack>
          {selected && (
            <Stack direction="row" gap={2}>
              <Button variant="outline" startIcon={<Download />} loading={exportData.isPending} onClick={() => exportData.mutate(selected)}>Export Data</Button>
              <Button variant="outline" startIcon={<Archive />} onClick={() => setAction('archive')}>Archive Client</Button>
              {role === 'owner' && (
                <Button variant="destructive" startIcon={<Trash2 />} onClick={() => setAction('delete')}>Permanently Delete</Button>
              )}
            </Stack>
          )}
          {exportData.data && (
            <div style={{ background: 'var(--ledgr-muted)', padding: 12, borderRadius: 8 }}>
              <SectionTitle>Export ready</SectionTitle>
              <Button
                size="sm"
                variant="link"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(exportData.data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a'); a.href = url; a.download = `client-export-${selected}.json`; a.click();
                }}
              >
                Download JSON
              </Button>
            </div>
          )}
        </Stack>
      </Card>

      <Dialog
        open={!!action}
        onOpenChange={() => { setAction(null); setConfirm(''); }}
        title={
          <Stack direction="row" align="center" gap={2} style={{ color: 'var(--ledgr-destructive)' }}>
            <AlertTriangle style={{ width: 18, height: 18 }} />
            {action === 'archive' ? 'Archive Client' : 'Permanently Delete Client'}
          </Stack>
        }
        description={action === 'archive'
          ? `This will hide "${selectedClient?.name}" from active views. The data is preserved and can be recovered.`
          : `This permanently deletes ALL records for "${selectedClient?.name}" — documents, tasks, deadlines, invoices, history. This CANNOT be undone.`}
        size="md"
      >
        <Stack gap={4}>
          <Stack gap={1}>
            <Label>Type the client name to confirm: <strong>{selectedClient?.name}</strong></Label>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={selectedClient?.name} />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={() => { setAction(null); setConfirm(''); }}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={confirm.toLowerCase() !== selectedClient?.name.toLowerCase()}
              loading={action === 'archive' ? archiveClient.isPending : deleteClient.isPending}
              onClick={() => action === 'archive' ? archiveClient.mutate(selected) : deleteClient.mutate(selected)}
            >
              {action === 'archive' ? 'Archive' : 'Permanently Delete'}
            </Button>
          </Stack>
        </Stack>
      </Dialog>
    </Stack>
  );
}

/* ── Audit Log ──────────────────────────────────────────────────────── */

function AuditLogView() {
  const { data: logs = [] } = useQuery<AuditLogEntry[]>({
    queryKey: ['audit-log'],
    queryFn: () => api.get('/settings/audit-log'),
  });

  return (
    <Card>
      <CardHeader><CardTitle>Audit Log</CardTitle></CardHeader>
      {logs.length === 0 ? (
        <EmptyState icon={<Clock />} title="No audit entries" description="Actions taken by you and your team will appear here." />
      ) : (
        <Stack gap={0}>
          {logs.map((l) => (
            <ListRow key={l.id}>
              <div>
                <SectionTitle>{l.action} — {l.target_type}</SectionTitle>
                <Muted>{l.detail ? JSON.stringify(l.detail) : ''}</Muted>
              </div>
              <Muted>{new Date(l.created_at).toLocaleString()}</Muted>
            </ListRow>
          ))}
        </Stack>
      )}
    </Card>
  );
}

/* ── Task Templates ─────────────────────────────────────────────────── */

interface TaskTemplate {
  id: string;
  name: string;
  description: string | null;
  compliance_type: string | null;
  default_priority: string;
  checklist: Array<{ text: string; done: boolean }>;
  default_tags: string[];
  is_recurring: boolean;
  recurrence_period: string | null;
  created_at: string;
}

const COMPLIANCE_TYPE_OPTIONS = ['GST', 'TDS', 'ITR', 'ROC', 'Audit', 'PF/ESI', 'General'];

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

function TaskTemplatesSettings() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<TaskTemplate | null>(null);

  const { data: templates = [], isLoading } = useQuery<TaskTemplate[]>({
    queryKey: ['task-templates'],
    queryFn: () => api.get('/settings/task-templates'),
  });

  const deleteTemplate = useMutation({
    mutationFn: (id: string) => api.delete(`/settings/task-templates/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['task-templates'] }),
  });

  return (
    <Stack gap={4}>
      <Stack direction="row" justify="between" align="center">
        <SectionIntro>
          <SectionTitle>Task Templates Library</SectionTitle>
          <Muted>Reusable task blueprints for common CA workflows. Apply when creating tasks.</Muted>
        </SectionIntro>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowCreate(true)}>New Template</Button>
      </Stack>

      {isLoading ? (
        <Stack gap={2}>{[1, 2, 3].map(i => <Skeleton key={i} height={64} />)}</Stack>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate />}
          title="No templates yet"
          description='Create templates for recurring tasks like "GST Return Filing", "TDS Quarterly", "Annual ITR" to save time.'
          action={<Button size="sm" variant="outline" startIcon={<Plus />} onClick={() => setShowCreate(true)}>Create First Template</Button>}
        />
      ) : (
        <TemplateGrid>
          {templates.map(tpl => (
            <TplCard key={tpl.id}>
              <Stack direction="row" justify="between" align="start">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" align="center" gap={2} wrap>
                    <strong style={{ fontSize: 14 }}>{tpl.name}</strong>
                    {tpl.compliance_type && <Badge tone="primary" size="sm">{tpl.compliance_type}</Badge>}
                    <Badge tone={PRIORITY_TONE[tpl.default_priority] ?? 'neutral'} size="sm">{tpl.default_priority}</Badge>
                  </Stack>
                  {tpl.description && <Muted style={{ marginTop: 6 }}>{tpl.description}</Muted>}
                  <TplMeta>
                    {tpl.is_recurring && tpl.recurrence_period && <span><Clock />{tpl.recurrence_period}</span>}
                    {tpl.checklist.length > 0 && <span>{tpl.checklist.length} checklist items</span>}
                    {tpl.default_tags.length > 0 && <span><Tag />{tpl.default_tags.join(', ')}</span>}
                  </TplMeta>
                </div>
                <Stack direction="row" gap={1} className="actions">
                  <IconBtn type="button" onClick={() => setEditing(tpl)} aria-label="Edit template"><Pencil /></IconBtn>
                  <IconBtn type="button" $destructive onClick={() => deleteTemplate.mutate(tpl.id)} aria-label="Delete template"><Trash /></IconBtn>
                </Stack>
              </Stack>
            </TplCard>
          ))}
        </TemplateGrid>
      )}

      <TaskTemplateDialog
        open={showCreate || !!editing}
        template={editing}
        onClose={() => { setShowCreate(false); setEditing(null); }}
        onSaved={() => { queryClient.invalidateQueries({ queryKey: ['task-templates'] }); setShowCreate(false); setEditing(null); }}
      />
    </Stack>
  );
}

function TaskTemplateDialog({
  open, template, onClose, onSaved,
}: {
  open: boolean; template: TaskTemplate | null; onClose: () => void; onSaved: () => void;
}) {
  const EMPTY = { name: '', description: '', compliance_type: 'none', default_priority: 'medium', checklist_text: '', default_tags: '' };
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    if (template) {
      setForm({
        name: template.name,
        description: template.description || '',
        compliance_type: template.compliance_type || 'none',
        default_priority: template.default_priority,
        checklist_text: template.checklist.map(c => c.text).join('\n'),
        default_tags: template.default_tags.join(', '),
      });
    } else {
      setForm(EMPTY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, template]);

  const mutation = useMutation({
    mutationFn: (data: typeof form) => {
      const payload = {
        name: data.name,
        description: data.description || null,
        compliance_type: data.compliance_type && data.compliance_type !== 'none' ? data.compliance_type : null,
        default_priority: data.default_priority,
        checklist: data.checklist_text.split('\n').filter(s => s.trim()).map(text => ({ text: text.trim(), done: false })),
        default_tags: data.default_tags.split(',').map(t => t.trim()).filter(Boolean),
      };
      return template
        ? api.patch(`/settings/task-templates/${template.id}`, payload)
        : api.post('/settings/task-templates', payload);
    },
    onSuccess: onSaved,
  });

  const set = (k: keyof typeof EMPTY, v: string) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onClose} title={template ? 'Edit Template' : 'New Task Template'} size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Template Name</Label>
            <Input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. GST Monthly Return Filing" required />
          </Stack>

          <FormGrid>
            <Stack gap={1}>
              <Label>Compliance Type</Label>
              <Select
                value={form.compliance_type}
                onChange={(v) => set('compliance_type', v)}
                options={[{ value: 'none', label: 'None' }, ...COMPLIANCE_TYPE_OPTIONS.map(t => ({ value: t, label: t }))]}
                placeholder="Select type"
              />
            </Stack>
            <Stack gap={1}>
              <Label>Default Priority</Label>
              <Select
                value={form.default_priority}
                onChange={(v) => set('default_priority', v)}
                options={PRIORITY_EDIT_OPTIONS}
              />
            </Stack>
          </FormGrid>

          <Stack gap={1}>
            <Label>Description <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(shown when applying template)</span></Label>
            <Input value={form.description} onChange={e => set('description', e.target.value)} placeholder="What does this task involve?" />
          </Stack>

          <Stack gap={1}>
            <Label>Checklist Items <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(one per line)</span></Label>
            <Textarea
              value={form.checklist_text}
              onChange={e => set('checklist_text', e.target.value)}
              placeholder={'Download GSTR-2B from portal\nReconcile purchase register\nPrepare GSTR-3B working\nFile on GST portal\nCapture ARN'}
              rows={5}
              style={{ fontFamily: 'monospace' }}
            />
          </Stack>

          <Stack gap={1}>
            <Label>Tags <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(comma-separated)</span></Label>
            <Input value={form.default_tags} onChange={e => set('default_tags', e.target.value)} placeholder="gst, monthly, filing" />
          </Stack>

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.name.trim()}>
              {template ? 'Update Template' : 'Create Template'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Reminder Settings ──────────────────────────────────────────────── */

interface ReminderConfig {
  reminder_days_before: number[];
  default_channel: string;
  escalation_after_days: number;
  auto_send_enabled: boolean;
  working_hours_start: string;
  working_hours_end: string;
}

const DEFAULTS: ReminderConfig = {
  reminder_days_before: [7, 3, 1],
  default_channel: 'whatsapp',
  escalation_after_days: 3,
  auto_send_enabled: false,
  working_hours_start: '09:00',
  working_hours_end: '18:00',
};

const CHANNEL_OPTIONS = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email',    label: 'Email' },
  { value: 'both',     label: 'WhatsApp + Email' },
];

function ReminderSettings() {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState<ReminderConfig>(DEFAULTS);
  // local text representation of reminder_days_before for the input
  const [daysText, setDaysText] = useState('7, 3, 1');

  const { data: config } = useQuery<ReminderConfig>({
    queryKey: ['reminder-config'],
    queryFn: () => api.get('/settings/reminders'),
  });

  useEffect(() => {
    if (config) {
      setForm(config);
      setDaysText(config.reminder_days_before.join(', '));
    }
  }, [config]);

  const save = useMutation({
    mutationFn: (data: ReminderConfig) => api.patch('/settings/reminders', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminder-config'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const set = <K extends keyof ReminderConfig>(k: K, v: ReminderConfig[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  const parseDays = (text: string): number[] =>
    text.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n) && n > 0);

  const handleSubmit = () => {
    save.mutate({ ...form, reminder_days_before: parseDays(daysText) });
  };

  return (
    <Limit $max="42rem">
      <SectionIntro>
        <SectionTitle>Smart Reminder Scheduling</SectionTitle>
        <Muted>Configure when and how reminders are sent to clients for upcoming filings.</Muted>
      </SectionIntro>

      <Card>
        <CardHeader><CardTitle style={{ fontSize: 14 }}>Reminder Timing</CardTitle></CardHeader>
        <FormGrid>
          <Stack gap={1}>
            <Label>Reminder days before deadline</Label>
            <Input
              value={daysText}
              onChange={e => setDaysText(e.target.value)}
              placeholder="e.g. 7, 3, 1"
            />
            <Muted>Comma-separated list of days before due date to send reminders (e.g. 7, 3, 1)</Muted>
          </Stack>
          <Stack gap={1}>
            <Label>Escalation after overdue (days)</Label>
            <Input type="number" min={1} max={14} value={form.escalation_after_days}
              onChange={e => set('escalation_after_days', parseInt(e.target.value) || 3)} />
            <Muted>Escalate to owner after this many days past deadline</Muted>
          </Stack>
          <Stack gap={1}>
            <Label>Working hours start</Label>
            <Input type="time" value={form.working_hours_start}
              onChange={e => set('working_hours_start', e.target.value)} />
            <Muted>Reminders only sent after this time</Muted>
          </Stack>
          <Stack gap={1}>
            <Label>Working hours end</Label>
            <Input type="time" value={form.working_hours_end}
              onChange={e => set('working_hours_end', e.target.value)} />
            <Muted>Reminders only sent before this time</Muted>
          </Stack>
        </FormGrid>
      </Card>

      <Card>
        <CardHeader><CardTitle style={{ fontSize: 14 }}>Channels</CardTitle></CardHeader>
        <ToggleRow>
          <div>
            <SectionTitle>Default reminder channel</SectionTitle>
            <Muted>How reminders are sent to clients by default</Muted>
          </div>
          <div style={{ minWidth: 180 }}>
            <Select
              value={form.default_channel}
              onChange={v => set('default_channel', v)}
              options={CHANNEL_OPTIONS}
            />
          </div>
        </ToggleRow>
        <ToggleRow>
          <div>
            <SectionTitle>Auto-send reminders</SectionTitle>
            <Muted>Automatically send reminders without manual approval</Muted>
          </div>
          <Switch checked={form.auto_send_enabled} onChange={e => set('auto_send_enabled', e.target.checked)} />
        </ToggleRow>
      </Card>

      <Stack direction="row" align="center" gap={3}>
        <Button onClick={handleSubmit} loading={save.isPending}>Save Reminder Settings</Button>
        {saved && <span style={{ fontSize: 13, color: 'var(--ledgr-success)', fontWeight: 500 }}>Saved!</span>}
      </Stack>
    </Limit>
  );
}

/* ── Automation ─────────────────────────────────────────────────────── */

interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  condition: string | null;
  action: string;
  is_enabled: boolean;
  created_at: string;
}

const TRIGGER_OPTIONS = [
  { value: 'deadline_approaching', label: 'Deadline approaching' },
  { value: 'filing_overdue',       label: 'Filing becomes overdue' },
  { value: 'task_status_changed',  label: 'Task status changes' },
  { value: 'client_created',       label: 'New client added' },
  { value: 'invoice_unpaid',       label: 'Invoice remains unpaid' },
  { value: 'document_uploaded',    label: 'Document uploaded' },
];

const ACTION_OPTIONS = [
  { value: 'create_task',          label: 'Create a task' },
  { value: 'send_whatsapp',        label: 'Send WhatsApp reminder' },
  { value: 'send_email',           label: 'Send email reminder' },
  { value: 'notify_owner',         label: 'Notify owner' },
  { value: 'generate_invoice',     label: 'Generate invoice draft' },
  { value: 'update_client_status', label: 'Update client status' },
];

function AutomationSettings() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);

  const { data: rules = [] } = useQuery<AutomationRule[]>({
    queryKey: ['automation-rules'],
    queryFn: () => api.get('/settings/automation-rules'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, is_enabled }: { id: string; is_enabled: boolean }) =>
      api.patch(`/settings/automation-rules/${id}`, { is_enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['automation-rules'] }),
  });

  const deleteRule = useMutation({
    mutationFn: (id: string) => api.delete(`/settings/automation-rules/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['automation-rules'] }),
  });

  const getTriggerLabel = (v: string) => TRIGGER_OPTIONS.find(o => o.value === v)?.label || v;
  const getActionLabel  = (v: string) => ACTION_OPTIONS.find(o => o.value === v)?.label || v;

  return (
    <Limit $max="42rem">
      <Stack direction="row" justify="between" align="center">
        <SectionIntro>
          <SectionTitle>Workflow Automation</SectionTitle>
          <Muted>If-this-then-that rules that run automatically in the background.</Muted>
        </SectionIntro>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Rule</Button>
      </Stack>

      {rules.length === 0 ? (
        <EmptyState
          icon={<Zap />}
          title="No automation rules"
          description='Create rules like "When filing is overdue → Create urgent task" or "When client added → Send welcome message".'
          action={<Button size="sm" variant="outline" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Create First Rule</Button>}
        />
      ) : (
        <Stack gap={2}>
          {rules.map(rule => (
            <Card key={rule.id} style={{ opacity: rule.is_enabled ? 1 : 0.6 }}>
              <Stack direction="row" align="center" gap={3}>
                <Switch checked={rule.is_enabled} onChange={() => toggle.mutate({ id: rule.id, is_enabled: !rule.is_enabled })} size="sm" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <SectionTitle>{rule.name}</SectionTitle>
                  <Stack direction="row" align="center" gap={1} wrap style={{ marginTop: 2, fontSize: 12, color: 'var(--ledgr-muted)' }}>
                    <Badge tone="info" size="sm">When</Badge>
                    <span>{getTriggerLabel(rule.trigger)}</span>
                    <ChevronRight style={{ width: 12, height: 12 }} />
                    <Badge tone="success" size="sm">Then</Badge>
                    <span>{getActionLabel(rule.action)}</span>
                  </Stack>
                </div>
                <IconBtn type="button" $destructive onClick={() => deleteRule.mutate(rule.id)} aria-label="Delete rule"><Trash /></IconBtn>
              </Stack>
            </Card>
          ))}
        </Stack>
      )}

      <AddRuleDialog open={showAdd} onClose={() => setShowAdd(false)} onSaved={() => { queryClient.invalidateQueries({ queryKey: ['automation-rules'] }); setShowAdd(false); }} />
    </Limit>
  );
}

function AddRuleDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: '', trigger: '', condition: '', action: '' });
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => { if (open) setForm({ name: '', trigger: '', condition: '', action: '' }); }, [open]);

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/settings/automation-rules', { ...data, is_enabled: true }),
    onSuccess: onSaved,
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="New Automation Rule" size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Rule Name</Label>
            <Input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Auto-task on overdue filing" required />
          </Stack>

          <RuleBlock $tone="info">
            <RuleLabel $tone="info">When (Trigger)</RuleLabel>
            <Select value={form.trigger} onChange={(v) => set('trigger', v)} options={TRIGGER_OPTIONS} placeholder="Select trigger…" />
          </RuleBlock>

          <Stack gap={1}>
            <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>Condition (optional — filter)</Label>
            <Input value={form.condition} onChange={e => set('condition', e.target.value)} placeholder="e.g. client.priority = high, days_overdue > 3" style={{ fontFamily: 'monospace' }} />
          </Stack>

          <RuleBlock $tone="success">
            <RuleLabel $tone="success">Then (Action)</RuleLabel>
            <Select value={form.action} onChange={(v) => set('action', v)} options={ACTION_OPTIONS} placeholder="Select action…" />
          </RuleBlock>

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.name || !form.trigger || !form.action}>Create Rule</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Offices ────────────────────────────────────────────────────────── */

interface Office {
  id: string;
  name: string;
  address: string;
  city: string;
  gstin: string | null;
  phone: string | null;
  is_primary: boolean;
  staff_count?: number;
  client_count?: number;
}

function OfficesSettings() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Office | null>(null);

  const { data: offices = [], isLoading } = useQuery<Office[]>({
    queryKey: ['offices'],
    queryFn: () => api.get('/settings/offices'),
  });

  const deleteOffice = useMutation({
    mutationFn: (id: string) => api.delete(`/settings/offices/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offices'] }),
  });

  const setPrimary = useMutation({
    mutationFn: (id: string) => api.patch(`/settings/offices/${id}`, { is_primary: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['offices'] }),
  });

  return (
    <Limit $max="42rem">
      <Stack direction="row" justify="between" align="center">
        <SectionIntro>
          <SectionTitle>Office Branches</SectionTitle>
          <Muted>Manage multiple office locations. Assign staff and clients to each branch.</Muted>
        </SectionIntro>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Office</Button>
      </Stack>

      {isLoading ? (
        <Stack gap={2}>{[1, 2].map(i => <Skeleton key={i} height={80} />)}</Stack>
      ) : offices.length === 0 ? (
        <EmptyState
          icon={<Building2 />}
          title="No offices configured"
          description="Add your main office, then branches as your practice grows. Assign staff and clients to specific locations."
          action={<Button size="sm" variant="outline" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Main Office</Button>}
        />
      ) : (
        <Stack gap={3}>
          {offices.map(office => (
            <OfficeRow key={office.id} $primary={office.is_primary}>
              <Stack direction="row" align="start" gap={3}>
                <OfficeIcon $primary={office.is_primary}><Building2 /></OfficeIcon>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" align="center" gap={2} wrap>
                    <strong style={{ fontSize: 14 }}>{office.name}</strong>
                    {office.is_primary && <Badge tone="primary" size="sm">Primary</Badge>}
                  </Stack>
                  <Stack direction="row" gap={3} wrap style={{ marginTop: 4, fontSize: 12, color: 'var(--ledgr-muted)' }}>
                    {office.address && <span style={{ display: 'inline-flex', gap: 2, alignItems: 'center' }}><MapPin style={{ width: 12, height: 12 }} />{office.address}{office.city ? `, ${office.city}` : ''}</span>}
                    {office.gstin && <span style={{ display: 'inline-flex', gap: 2, alignItems: 'center', fontFamily: 'monospace' }}><Hash style={{ width: 12, height: 12 }} />{office.gstin}</span>}
                    {office.phone && <span style={{ display: 'inline-flex', gap: 2, alignItems: 'center' }}><Phone style={{ width: 12, height: 12 }} />{office.phone}</span>}
                  </Stack>
                  {(office.staff_count !== undefined || office.client_count !== undefined) && (
                    <Stack direction="row" gap={3} style={{ marginTop: 6, fontSize: 12, color: 'var(--ledgr-muted)' }}>
                      {office.staff_count !== undefined && <span>{office.staff_count} staff</span>}
                      {office.client_count !== undefined && <span>{office.client_count} clients</span>}
                    </Stack>
                  )}
                </div>
                <Stack direction="row" gap={1} align="center" className="actions">
                  {!office.is_primary && (
                    <Button size="sm" variant="ghost" onClick={() => setPrimary.mutate(office.id)}>Set Primary</Button>
                  )}
                  <IconBtn type="button" onClick={() => setEditing(office)} aria-label="Edit office"><Pencil /></IconBtn>
                  {!office.is_primary && (
                    <IconBtn type="button" $destructive onClick={() => deleteOffice.mutate(office.id)} aria-label="Delete office"><Trash /></IconBtn>
                  )}
                </Stack>
              </Stack>
            </OfficeRow>
          ))}
        </Stack>
      )}

      <OfficeDialog
        open={showAdd || !!editing}
        office={editing}
        onClose={() => { setShowAdd(false); setEditing(null); }}
        onSaved={() => { queryClient.invalidateQueries({ queryKey: ['offices'] }); setShowAdd(false); setEditing(null); }}
        isPrimaryExists={offices.some(o => o.is_primary)}
      />
    </Limit>
  );
}

function OfficeDialog({ open, office, onClose, onSaved, isPrimaryExists }: {
  open: boolean;
  office: Office | null;
  onClose: () => void;
  onSaved: () => void;
  isPrimaryExists: boolean;
}) {
  const EMPTY = { name: '', address: '', city: '', gstin: '', phone: '', is_primary: false };
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    if (office) {
      setForm({
        name: office.name,
        address: office.address || '',
        city: office.city || '',
        gstin: office.gstin || '',
        phone: office.phone || '',
        is_primary: office.is_primary,
      });
    } else {
      setForm({ ...EMPTY, is_primary: !isPrimaryExists });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, office, isPrimaryExists]);

  const mutation = useMutation({
    mutationFn: (data: typeof form) => {
      const payload = {
        name: data.name,
        address: data.address || null,
        city: data.city || null,
        gstin: data.gstin || null,
        phone: data.phone || null,
        is_primary: data.is_primary,
      };
      return office
        ? api.patch(`/settings/offices/${office.id}`, payload)
        : api.post('/settings/offices', payload);
    },
    onSuccess: onSaved,
  });

  const set = (k: keyof typeof EMPTY, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onClose} title={office ? 'Edit Office' : 'Add Office Branch'} size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Office Name</Label>
            <Input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Main Office, Mumbai Branch" required />
          </Stack>
          <FormGrid>
            <FormFull><Stack gap={1}><Label>Address</Label><Input value={form.address} onChange={e => set('address', e.target.value)} placeholder="Street / Building / Floor" /></Stack></FormFull>
            <Stack gap={1}><Label>City</Label><Input value={form.city} onChange={e => set('city', e.target.value)} placeholder="Mumbai" /></Stack>
            <Stack gap={1}><Label>Phone</Label><Input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+91 98765 43210" /></Stack>
            <FormFull>
              <Stack gap={1}>
                <Label>GSTIN <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(if different from firm GSTIN)</span></Label>
                <Input value={form.gstin} onChange={e => set('gstin', e.target.value.toUpperCase())} placeholder="22AAAAA0000A1Z5" maxLength={15} style={{ fontFamily: 'monospace' }} />
              </Stack>
            </FormFull>
          </FormGrid>

          <TogglePill>
            <div>
              <SectionTitle>Primary Office</SectionTitle>
              <Muted>Used as the default in invoices and correspondence</Muted>
            </div>
            <Switch checked={form.is_primary} onChange={e => set('is_primary', e.target.checked)} size="sm" />
          </TogglePill>

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.name.trim()}>
              {office ? 'Update Office' : 'Add Office'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
