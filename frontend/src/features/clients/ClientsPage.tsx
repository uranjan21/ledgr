/**
 * ClientsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Includes 5-step onboarding wizard.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  Card, Button, Input, Label, Select,
  Dialog, PageHeader, EmptyState, Skeleton, Stack, Badge,
} from '@ledgr/ui';
import {
  Plus, Search, Building2, User as UserIcon, Phone, Mail, CheckCircle2,
  ChevronRight, ChevronLeft, Info, FileCheck, Receipt, BarChart2, FileText,
  ShieldCheck, Users, AlertCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import type { Client } from '@/types';

/* ── Constants ──────────────────────────────────────────────────────── */

const CLIENT_TYPES: Record<string, string> = {
  individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
  llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
};

const FREQ_LABEL: Record<string, string> = { monthly: 'Monthly', quarterly: 'Quarterly', annually: 'Annual' };

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

const WIZARD_STEPS = [
  { id: 1, title: 'Basic Info',  desc: 'Name, type & priority' },
  { id: 2, title: 'Tax IDs',     desc: 'PAN, GSTIN, CIN' },
  { id: 3, title: 'Contact',     desc: 'Email, phone, address' },
  { id: 4, title: 'Compliance',  desc: 'GST, TDS, ROC, ITR' },
  { id: 5, title: 'Billing',     desc: 'Fees & frequency' },
];

const EMPTY_FORM = {
  name: '', client_type: 'individual', priority: 'medium',
  pan: '', gstin: '', cin: '',
  email: '', phone: '', mobile: '', address: '',
  gst_applicable: false, gst_frequency: '',
  tds_applicable: false, roc_applicable: false,
  audit_applicable: false, itr_type: '',
  billing_amount: '', billing_frequency: '', service_description: '',
};

/* ── Layout ─────────────────────────────────────────────────────────── */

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

const FilterBar = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-direction: row;
    flex-wrap: wrap;
  }
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  min-width: 12rem;
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

const FilterCluster = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
`;

const ClientGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const CardLink = styled(Link)`
  text-decoration: none;
  color: inherit;
  display: block;
`;

const ClientHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  gap: ${({ theme }) => theme.spacing[2]};
`;

const ClientIcon = styled.div`
  width: 40px;
  height: 40px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary + '15'};
  color: ${({ theme }) => theme.color.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 20px; height: 20px; }
`;

const ClientName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  line-height: 1.2;
`;

const ClientSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const ContactList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin-bottom: ${({ theme }) => theme.spacing[3]};

  & > div { display: flex; align-items: center; gap: 6px; overflow: hidden; }
  & svg { width: 12px; height: 12px; flex-shrink: 0; }
  & .mono { font-family: ${({ theme }) => theme.typography.fontFamily.mono}; }
`;

const TagRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

/* ── Wizard chrome ──────────────────────────────────────────────────── */

const WizardHeader = styled.div`
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[6]} 0`};
`;

const WizardDesc = styled.p`
  margin: 2px 0 ${({ theme }) => theme.spacing[5]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const WizardBody = styled.div`
  padding: 0 ${({ theme }) => theme.spacing[6]};
  overflow-y: auto;
  min-height: 300px;
  max-height: calc(80vh - 220px);
`;

const WizardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[6]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '40'};
`;

const StepRow = styled.div`
  display: flex;
  align-items: flex-start;
  width: 100%;
  margin-bottom: ${({ theme }) => theme.spacing[7]};
`;

const StepCol = styled.div`
  display: flex;
  align-items: flex-start;
  flex: 1;
  min-width: 0;
`;

const StepInner = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
`;

const StepCircle = styled.div<{ $state: 'past' | 'current' | 'future' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.full};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  user-select: none;
  transition: all ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};

  background: ${({ theme, $state }) =>
    $state === 'future' ? theme.color.muted : theme.color.primary};
  color: ${({ theme, $state }) =>
    $state === 'future' ? theme.color.mutedForeground : theme.color.primaryForeground};
  ${({ theme, $state }) => $state === 'current' && `
    box-shadow: 0 0 0 3px ${theme.color.primary + '4D'}, 0 0 0 4px ${theme.color.background};
  `}
  & svg { width: 14px; height: 14px; }
`;

const StepLabel = styled.span<{ $state: 'past' | 'current' | 'future' }>`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-align: center;
  line-height: 1.2;
  max-width: 52px;
  margin-top: 6px;
  color: ${({ theme, $state }) =>
    $state === 'current' ? theme.color.primary :
    $state === 'past'    ? theme.color.foreground + 'B3' :
                           theme.color.mutedForeground};
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
`;

const StepConnector = styled.div<{ $past: boolean }>`
  flex: 1;
  height: 1px;
  margin: 16px 6px 0;
  background: ${({ theme, $past }) => $past ? theme.color.primary : theme.color.border};
  transition: background ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
`;

const Tip = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.muted + '50'};
  border: 1px solid ${({ theme }) => theme.color.border + '99'};
  border-radius: ${({ theme }) => theme.radii.md};

  & svg { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; margin-top: 2px; flex-shrink: 0; }
  & p { margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; line-height: 1.6; }
`;

const ComplianceRow = styled.div<{ $active: boolean }>`
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: 14px;
  cursor: pointer;
  user-select: none;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.color.primary : theme.color.border};
  background: ${({ theme, $active }) =>
    $active ? theme.color.primary + '0F' : theme.color.card};
  box-shadow: ${({ theme, $active }) => ($active ? theme.shadow.xs : 'none')};

  &:hover {
    border-color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.primary + '66'};
    background: ${({ theme, $active }) => $active ? theme.color.primary + '0F' : theme.color.muted + '30'};
  }
  &:active { transform: scale(0.99); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const ComplianceHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const CheckBox = styled.div<{ $active: boolean }>`
  width: 20px;
  height: 20px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 2px solid ${({ theme, $active }) => $active ? theme.color.primary : theme.color.mutedForeground + '66'};
  background: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.background};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  & svg { width: 12px; height: 12px; color: white; stroke-width: 3; }
`;

const ComplianceIcon = styled.div<{ $active: boolean }>`
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme, $active }) => $active ? theme.color.primary + '26' : theme.color.muted};
  color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.mutedForeground};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 14px; height: 14px; }
`;

const ComplianceNested = styled.div`
  margin-top: ${({ theme }) => theme.spacing[3]};
  margin-left: 56px;
`;

const Summary = styled.div`
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid ${({ theme }) => theme.color.primary + '33'};
  background: ${({ theme }) => theme.color.primary + '0A'};
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const SummaryEyebrow = styled.p`
  margin: 0;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.primary};
`;

const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 24px;
  row-gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
`;

const DotProgress = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const Dot = styled.span<{ $state: 'past' | 'current' | 'future' }>`
  height: 6px;
  width: ${({ $state }) => $state === 'current' ? '16px' : '6px'};
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $state }) =>
    $state === 'current' ? theme.color.primary :
    $state === 'past'    ? theme.color.primary + '66' :
                           theme.color.border};
  transition: all ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function ClientsPage() {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [freqFilter, setFreqFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [showCreate, setShowCreate] = useState(false);

  const { data: clients = [], isLoading, isError, refetch } = useQuery<Client[]>({
    queryKey: ['clients', search],
    queryFn: () => api.get(`/clients?search=${search}`),
  });

  const filtered = clients.filter(c => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    if (freqFilter !== 'all' && c.gst_frequency !== freqFilter) return false;
    return true;
  });

  return (
    <Shell>
      <PageHeader
        icon={<Building2 />}
        eyebrow="Client Management"
        title="Clients"
        subtitle={`${filtered.length} of ${clients.length} clients`}
        actions={<Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Client</Button>}
      />

      <FilterBar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            placeholder="Search clients…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 40 }}
            aria-label="Search clients"
          />
        </SearchWrap>
        <FilterCluster>
          <div style={{ width: 128 }}>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all',        label: 'All statuses' },
                { value: 'active',     label: 'Active' },
                { value: 'dormant',    label: 'Dormant' },
                { value: 'offboarded', label: 'Offboarded' },
              ]}
              aria-label="Status filter"
            />
          </div>
          <div style={{ width: 128 }}>
            <Select
              value={priorityFilter}
              onChange={setPriorityFilter}
              options={[
                { value: 'all',    label: 'All priority' },
                { value: 'high',   label: 'High' },
                { value: 'medium', label: 'Medium' },
                { value: 'low',    label: 'Low' },
              ]}
              aria-label="Priority filter"
            />
          </div>
          <div style={{ width: 144 }}>
            <Select
              value={freqFilter}
              onChange={setFreqFilter}
              options={[
                { value: 'all',       label: 'All frequencies' },
                { value: 'monthly',   label: 'Monthly GST' },
                { value: 'quarterly', label: 'Quarterly GST' },
                { value: 'annually',  label: 'Annual GST' },
              ]}
              aria-label="GST frequency filter"
            />
          </div>
        </FilterCluster>
      </FilterBar>

      {isLoading ? (
        <Stack gap={3}>{[1, 2, 3, 4].map(i => <Skeleton key={i} height={120} />)}</Stack>
      ) : isError ? (
        <EmptyState
          icon={<AlertCircle />}
          title="Couldn't load clients"
          description="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={clients.length === 0 ? 'No clients yet' : 'No matches'}
          description={clients.length === 0
            ? 'Add your first client to begin tracking compliance, tasks, and billing.'
            : 'Try adjusting your search or filters.'}
          action={clients.length === 0
            ? <Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Client</Button>
            : undefined}
        />
      ) : (
        <ClientGrid>
          {filtered.map(client => (
            <CardLink key={client.id} to={`/clients/${client.id}`}>
              <Card interactive>
                <ClientHead>
                  <Stack direction="row" align="center" gap={3} style={{ minWidth: 0, flex: 1 }}>
                    <ClientIcon>
                      {client.client_type === 'individual' ? <UserIcon /> : <Building2 />}
                    </ClientIcon>
                    <div style={{ minWidth: 0 }}>
                      <ClientName>{client.name}</ClientName>
                      <ClientSub>{CLIENT_TYPES[client.client_type]}</ClientSub>
                    </div>
                  </Stack>
                  <Stack direction="row" gap={1} align="center">
                    <Badge tone={client.status === 'active' ? 'success' : 'neutral'} size="sm">
                      {client.status.charAt(0).toUpperCase() + client.status.slice(1)}
                    </Badge>
                    {client.priority && PRIORITY_TONE[client.priority] && (
                      <Badge tone={PRIORITY_TONE[client.priority]} size="sm" dot>
                        {client.priority.charAt(0).toUpperCase() + client.priority.slice(1)}
                      </Badge>
                    )}
                  </Stack>
                </ClientHead>

                <ContactList>
                  {(client.mobile || client.phone) && <div><Phone />{client.mobile || client.phone}</div>}
                  {client.email && <div><Mail /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{client.email}</span></div>}
                  {client.pan && <div>PAN: <span className="mono">{client.pan}</span></div>}
                  {client.gstin && <div>GSTIN: <span className="mono">{client.gstin}</span></div>}
                </ContactList>

                <TagRow>
                  {client.gst_frequency && <Badge tone="primary" size="sm">GST {FREQ_LABEL[client.gst_frequency]}</Badge>}
                  {client.billing_amount && (
                    <Badge tone="success" size="sm">
                      ₹{client.billing_amount.toLocaleString()}/{client.billing_frequency?.[0] ?? 'm'}
                    </Badge>
                  )}
                  {client.compliance_profile?.gst_applicable && !client.gst_frequency && <Badge tone="neutral" outline size="sm">GST</Badge>}
                  {client.compliance_profile?.tds_applicable && <Badge tone="neutral" outline size="sm">TDS</Badge>}
                  {client.compliance_profile?.roc_applicable && <Badge tone="neutral" outline size="sm">ROC</Badge>}
                </TagRow>
              </Card>
            </CardLink>
          ))}
        </ClientGrid>
      )}

      <CreateClientDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </Shell>
  );
}

/* ── Step indicator ─────────────────────────────────────────────────── */

function StepIndicator({ current }: { current: number }) {
  return (
    <StepRow>
      {WIZARD_STEPS.map((step, idx) => {
        const state = current > step.id ? 'past' : current === step.id ? 'current' : 'future';
        return (
          <StepCol key={step.id}>
            <StepInner>
              <StepCircle $state={state}>
                {state === 'past' ? <CheckCircle2 /> : <span>{step.id}</span>}
              </StepCircle>
              <StepLabel $state={state}>{step.title}</StepLabel>
            </StepInner>
            {idx < WIZARD_STEPS.length - 1 && <StepConnector $past={current > step.id} />}
          </StepCol>
        );
      })}
    </StepRow>
  );
}

/* ── Compliance toggle card ─────────────────────────────────────────── */

function ComplianceCard({
  active, onClick, icon: Icon, title, subtitle, badge, children,
}: {
  active: boolean; onClick: () => void;
  icon: React.ElementType; title: string; subtitle?: string;
  badge?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <ComplianceRow
      role="button"
      tabIndex={0}
      aria-pressed={active}
      $active={active}
      onClick={onClick}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onClick(); } }}
    >
      <ComplianceHead>
        <CheckBox $active={active}>{active && <CheckCircle2 />}</CheckBox>
        <ComplianceIcon $active={active}><Icon /></ComplianceIcon>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" align="center" gap={2}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
            {badge}
          </Stack>
          {subtitle && <ClientSub style={{ marginTop: 2 }}>{subtitle}</ClientSub>}
        </div>
      </ComplianceHead>
      {children && <ComplianceNested onClick={e => e.stopPropagation()}>{children}</ComplianceNested>}
    </ComplianceRow>
  );
}

/* ── Wizard dialog ──────────────────────────────────────────────────── */

function CreateClientDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);

  const set = (k: keyof typeof EMPTY_FORM, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/clients', {
      name: data.name,
      client_type: data.client_type,
      priority: data.priority,
      pan: data.pan || null,
      gstin: data.gstin || null,
      cin: data.cin || null,
      email: data.email || null,
      phone: data.phone || null,
      mobile: data.mobile || null,
      address: data.address || null,
      gst_frequency: data.gst_frequency || null,
      billing_amount: data.billing_amount ? parseFloat(data.billing_amount) : null,
      billing_frequency: data.billing_frequency || null,
      compliance_profile: {
        gst_applicable: data.gst_applicable || !!data.gstin,
        gst_scheme: null,
        tds_applicable: data.tds_applicable,
        roc_applicable: data.roc_applicable,
        audit_applicable: data.audit_applicable,
        itr_type: data.itr_type || null,
        notes: null,
      },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onClose();
      setStep(1);
      setForm(EMPTY_FORM);
    },
  });

  const handleClose = () => { onClose(); setStep(1); setForm(EMPTY_FORM); };
  const canNext = () => step === 1 ? !!form.name.trim() : true;

  const complianceTags = [
    (form.gst_applicable || !!form.gstin) && { label: 'GST',     tone: 'info'        as const },
    form.tds_applicable                   && { label: 'TDS',     tone: 'primary'     as const },
    form.roc_applicable                   && { label: 'ROC',     tone: 'warning'     as const },
    form.itr_type                         && { label: form.itr_type, tone: 'success' as const },
    form.audit_applicable                 && { label: 'Audit',   tone: 'destructive' as const },
  ].filter(Boolean) as { label: string; tone: 'info' | 'primary' | 'warning' | 'success' | 'destructive' }[];

  return (
    <Dialog open={open} onOpenChange={handleClose} size="lg" hideCloseButton>
      <div>
        <WizardHeader>
          <strong style={{ fontSize: 16 }}>New Client</strong>
          <WizardDesc>{WIZARD_STEPS[step - 1].desc}</WizardDesc>
          <StepIndicator current={step} />
        </WizardHeader>

        <WizardBody>
          {step === 1 && (
            <Stack gap={4}>
              <Stack gap={1}>
                <Label required>Client / Business Name</Label>
                <Input
                  autoFocus
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  placeholder="e.g. Ramesh Kumar or Acme Pvt Ltd"
                  size="lg"
                />
              </Stack>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>Entity Type</Label>
                  <Select
                    value={form.client_type}
                    onChange={(v) => set('client_type', v)}
                    options={Object.entries(CLIENT_TYPES).map(([k, v]) => ({ value: k, label: v }))}
                    size="lg"
                  />
                </Stack>
                <Stack gap={1}>
                  <Label>Priority</Label>
                  <Select
                    value={form.priority}
                    onChange={(v) => set('priority', v)}
                    options={(['high', 'medium', 'low'] as const).map(p => ({
                      value: p,
                      label: p.charAt(0).toUpperCase() + p.slice(1),
                    }))}
                    size="lg"
                  />
                </Stack>
              </div>
              <Tip>
                <Info />
                <p>Priority determines reminder urgency and dashboard visibility. Set High for large or complex clients.</p>
              </Tip>
            </Stack>
          )}

          {step === 2 && (
            <Stack gap={4}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>PAN</Label>
                  <Input value={form.pan} onChange={e => set('pan', e.target.value.toUpperCase())} maxLength={10} placeholder="ABCDE1234F" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
                  <ClientSub>10-character alphanumeric</ClientSub>
                </Stack>
                <Stack gap={1}>
                  <Label>Primary GSTIN</Label>
                  <Input value={form.gstin} onChange={e => set('gstin', e.target.value.toUpperCase())} maxLength={15} placeholder="22ABCDE1234F1Z5" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
                  <ClientSub>15-character GST number</ClientSub>
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>CIN <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(companies only)</span></Label>
                <Input value={form.cin} onChange={e => set('cin', e.target.value.toUpperCase())} maxLength={21} placeholder="U74999MH2020PTC123456" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
              </Stack>
              <Tip>
                <Info />
                <p>GSTIN auto-enables GST compliance in Step 4. Additional GSTINs can be added after creation from the client profile.</p>
              </Tip>
            </Stack>
          )}

          {step === 3 && (
            <Stack gap={4}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="client@example.com" size="lg" />
                </Stack>
                <Stack gap={1}>
                  <Stack direction="row" align="center" gap={2}>
                    <Label>Mobile</Label>
                    <Badge tone="success" size="sm">WhatsApp</Badge>
                  </Stack>
                  <Input value={form.mobile} onChange={e => set('mobile', e.target.value)} placeholder="+91 98765 43210" size="lg" />
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>Alternate Phone <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(optional)</span></Label>
                <Input value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="Landline or alternate number" size="lg" />
              </Stack>
              <Stack gap={1}>
                <Label>Address</Label>
                <Input value={form.address} onChange={e => set('address', e.target.value)} placeholder="Office / residential address" size="lg" />
              </Stack>
            </Stack>
          )}

          {step === 4 && (
            <Stack gap={2}>
              <ClientSub>Select applicable compliance obligations — these drive automatic deadline generation.</ClientSub>

              <ComplianceCard
                active={form.gst_applicable || !!form.gstin}
                onClick={() => !form.gstin && set('gst_applicable', !form.gst_applicable)}
                icon={BarChart2}
                title="GST Filing"
                subtitle={!(form.gst_applicable || !!form.gstin) ? 'GSTR-1, GSTR-3B, GSTR-9' : undefined}
                badge={form.gstin ? <Badge tone="neutral" outline size="sm">GSTIN detected</Badge> : undefined}
              >
                {(form.gst_applicable || !!form.gstin) && (
                  <Stack gap={1}>
                    <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Filing Frequency</Label>
                    <Select
                      value={form.gst_frequency}
                      onChange={(v) => set('gst_frequency', v)}
                      options={[
                        { value: 'monthly',   label: 'Monthly — GSTR-3B + GSTR-1' },
                        { value: 'quarterly', label: 'Quarterly — QRMP scheme' },
                        { value: 'annually',  label: 'Annually — GSTR-9 only' },
                      ]}
                      placeholder="Select frequency"
                      size="sm"
                    />
                  </Stack>
                )}
              </ComplianceCard>

              <ComplianceCard active={form.tds_applicable} onClick={() => set('tds_applicable', !form.tds_applicable)} icon={FileText} title="TDS / TCS Returns" subtitle="24Q, 26Q quarterly deduction filings" />
              <ComplianceCard active={form.roc_applicable} onClick={() => set('roc_applicable', !form.roc_applicable)} icon={ShieldCheck} title="ROC / MCA Filings" subtitle="MGT-7, AOC-4 annual company returns" />

              <ComplianceCard
                active={!!form.itr_type}
                onClick={() => set('itr_type', form.itr_type ? '' : 'ITR-3')}
                icon={FileCheck}
                title="Income Tax Return"
                subtitle={!form.itr_type ? 'Annual ITR filing' : undefined}
              >
                {form.itr_type && (
                  <Stack gap={1}>
                    <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>ITR Form Type</Label>
                    <Select
                      value={form.itr_type}
                      onChange={(v) => set('itr_type', v)}
                      options={[
                        { value: 'ITR-1', label: 'ITR-1 — Sahaj (Salaried)' },
                        { value: 'ITR-2', label: 'ITR-2 — Capital gains' },
                        { value: 'ITR-3', label: 'ITR-3 — Business / Profession' },
                        { value: 'ITR-4', label: 'ITR-4 — Sugam (Presumptive)' },
                        { value: 'ITR-5', label: 'ITR-5 — Partnership / LLP' },
                        { value: 'ITR-6', label: 'ITR-6 — Company' },
                        { value: 'ITR-7', label: 'ITR-7 — Trusts / Section 8' },
                      ]}
                      size="sm"
                    />
                  </Stack>
                )}
              </ComplianceCard>

              <ComplianceCard active={form.audit_applicable} onClick={() => set('audit_applicable', !form.audit_applicable)} icon={Receipt} title="Tax Audit" subtitle="Form 3CA / 3CB / 3CD statutory audit" />
            </Stack>
          )}

          {step === 5 && (
            <Stack gap={4}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>Recurring Fee (₹)</Label>
                  <Input type="number" value={form.billing_amount} onChange={e => set('billing_amount', e.target.value)} placeholder="e.g. 2000" size="lg" />
                </Stack>
                <Stack gap={1}>
                  <Label>Billing Frequency</Label>
                  <Select
                    value={form.billing_frequency}
                    onChange={(v) => set('billing_frequency', v)}
                    options={[
                      { value: 'monthly',   label: 'Monthly' },
                      { value: 'quarterly', label: 'Quarterly' },
                      { value: 'annually',  label: 'Annually' },
                    ]}
                    placeholder="Select frequency"
                    size="lg"
                  />
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>Services Description <span style={{ fontSize: 11, color: 'var(--ledgr-muted)', fontWeight: 400 }}>(invoice line item)</span></Label>
                <Input value={form.service_description} onChange={e => set('service_description', e.target.value)} placeholder="e.g. GST Filing, Book-keeping, ITR" size="lg" />
              </Stack>

              <Summary>
                <SummaryEyebrow>Review Summary</SummaryEyebrow>
                <Stack direction="row" justify="between" align="start" gap={4}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{form.name || '—'}</strong>
                    <ClientSub style={{ marginTop: 2 }}>{CLIENT_TYPES[form.client_type]}</ClientSub>
                  </div>
                  {form.priority && (
                    <Badge tone={PRIORITY_TONE[form.priority] ?? 'neutral'} dot size="sm">
                      {form.priority.charAt(0).toUpperCase() + form.priority.slice(1)}
                    </Badge>
                  )}
                </Stack>
                <SummaryGrid>
                  <div>
                    <ClientSub>PAN</ClientSub>
                    <strong style={{ fontFamily: 'monospace' }}>{form.pan || '—'}</strong>
                  </div>
                  <div>
                    <ClientSub>GSTIN</ClientSub>
                    <strong style={{ fontFamily: 'monospace' }}>{form.gstin || '—'}</strong>
                  </div>
                  {form.mobile && (
                    <div>
                      <ClientSub>Mobile</ClientSub>
                      <strong>{form.mobile}</strong>
                    </div>
                  )}
                  {form.billing_amount && (
                    <div>
                      <ClientSub>Retainer</ClientSub>
                      <strong style={{ color: 'var(--ledgr-primary)' }}>
                        ₹{parseInt(form.billing_amount).toLocaleString()}
                        {form.billing_frequency && `/${form.billing_frequency[0]}`}
                      </strong>
                    </div>
                  )}
                </SummaryGrid>
                {complianceTags.length > 0 && (
                  <div>
                    <ClientSub style={{ marginBottom: 6 }}>Compliance</ClientSub>
                    <Stack direction="row" gap={1} wrap>
                      {complianceTags.map(t => <Badge key={t.label} tone={t.tone} size="sm">{t.label}</Badge>)}
                    </Stack>
                  </div>
                )}
              </Summary>
            </Stack>
          )}
        </WizardBody>

        <WizardFooter>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            startIcon={step === 1 ? undefined : <ChevronLeft />}
            onClick={step === 1 ? handleClose : () => setStep(s => s - 1)}
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </Button>

          <Stack direction="row" align="center" gap={3}>
            <DotProgress>
              {WIZARD_STEPS.map(s => {
                const state = s.id === step ? 'current' : s.id < step ? 'past' : 'future';
                return <Dot key={s.id} $state={state} />;
              })}
            </DotProgress>

            {step < WIZARD_STEPS.length ? (
              <Button type="button" size="sm" endIcon={<ChevronRight />} onClick={() => setStep(s => s + 1)} disabled={!canNext()}>
                Continue
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                startIcon={!mutation.isPending ? <CheckCircle2 /> : undefined}
                loading={mutation.isPending}
                onClick={() => mutation.mutate(form)}
                disabled={!form.name.trim()}
              >
                {mutation.isPending ? 'Creating…' : 'Create Client'}
              </Button>
            )}
          </Stack>
        </WizardFooter>
      </div>
    </Dialog>
  );
}
