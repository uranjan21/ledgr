/**
 * AdminPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Owner-only. Tabs: Team · Salary · Payments · Activity Log
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import {
  Card, Button, Input, Label, Select,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Dialog, Tooltip, Avatar, Badge, StatCard,
  EmptyState, Skeleton, Stack, MonthPicker,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
} from '@ledgr/ui';
import {
  Users, IndianRupee, Shield, Trash2, Edit2, Plus,
  ChevronRight, AlertTriangle, Banknote, CheckCircle2, Clock,
  Search, MoreHorizontal, Wallet, PauseCircle,
  UserCog, Activity,
  Building2, CreditCard,
} from 'lucide-react';
import { api } from '@/api/client';
import { STAFF_PAYMENT_STATUS_OPTIONS } from '@/lib/selectIcons';
import { useAuth } from '@/lib/auth';
import type { AuditLogEntry } from '@/types';

/* ── Types ──────────────────────────────────────────────────────────── */

interface StaffMember {
  id: string; name: string; email: string; role: string;
  avatar_url: string | null; created_at: string;
}
interface PaymentRow {
  client_id: string; client_name: string;
  total_billed: number; total_paid: number;
  total_outstanding: number; invoice_count: number;
}
interface SalaryRecord {
  id: string; user_id: string; month: string;
  gross_salary: number; deductions: number; net_salary: number;
  status: string; paid_on: string | null; payment_ref: string | null;
  notes: string | null; employee_name: string | null;
}

/* ── Constants ──────────────────────────────────────────────────────── */

const ROLE_TONE: Record<string, 'accent' | 'info' | 'neutral'> = {
  owner: 'accent', maintainer: 'info', staff: 'neutral',
};

const ROLE_ICON: Record<string, React.ElementType> = {
  owner: Shield, maintainer: UserCog, staff: Users,
};

const SALARY_TONE: Record<string, 'success' | 'warning' | 'destructive'> = {
  paid: 'success', pending: 'warning', on_hold: 'destructive',
};

const SALARY_ICON: Record<string, React.ElementType> = {
  paid: CheckCircle2, pending: Clock, on_hold: PauseCircle,
};

const ACTION_TONE: Record<string, 'success' | 'info' | 'destructive' | 'neutral' | 'primary' | 'warning'> = {
  create: 'success', update: 'info', delete: 'destructive',
  login: 'neutral', file: 'primary', archive: 'warning',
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
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['3xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primaryForeground};
  margin: 0;
  & svg { width: 28px; height: 28px; color: ${({ theme }) => theme.color.accent}; }
`;

const HeroSubtitle = styled.p`
  margin: 4px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const AccessGate = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: ${({ theme }) => theme.spacing[16]} ${({ theme }) => theme.spacing[6]};
  gap: ${({ theme }) => theme.spacing[3]};
  color: ${({ theme }) => theme.color.mutedForeground};
  & svg { width: 48px; height: 48px; opacity: 0.3; }
`;

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const StatGrid3 = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  max-width: 20rem;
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

const TeamGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) { grid-template-columns: 1fr 1fr; }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) { grid-template-columns: repeat(3, 1fr); }
`;

const TeamCard = styled(Card)`
  cursor: pointer;
  & .actions { opacity: 0; transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard}; }
  &:hover .actions { opacity: 1; }
`;

const IconBtn = styled.button<{ $destructive?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: transparent;
  border: none;
  color: ${({ theme, $destructive }) => $destructive ? theme.color.destructive : theme.color.mutedForeground};
  cursor: pointer;
  @media (pointer: coarse) { min-width: 40px; min-height: 40px; }
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover {
    background: ${({ theme, $destructive }) => $destructive ? theme.color.destructive + '15' : theme.color.muted};
    color: ${({ theme, $destructive }) => $destructive ? theme.color.destructive : theme.color.foreground};
  }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 14px; height: 14px; }
`;

const PayPill = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.success + '15'};
  color: ${({ theme }) => theme.color.success};
  border: none;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.success + '25'}; }
  & svg { width: 14px; height: 14px; }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
`;

const Thead = styled.thead`
  background: ${({ theme }) => theme.color.muted + '60'};
`;

const Th = styled.th`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[3]}`};
  text-align: left;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
  & > span { display: inline-flex; align-items: center; gap: 6px; }
  & svg { width: 14px; height: 14px; }
`;

const Tr = styled.tr`
  border-top: 1px solid ${({ theme }) => theme.color.border};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme }) => theme.color.muted + '40'}; }
`;

const Td = styled.td`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[3]}`};
  vertical-align: middle;
`;

const Mono = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
`;

const ProgressBar = styled.div`
  flex: 1;
  height: 8px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
  max-width: 80px;
`;

const ProgressFill = styled.div<{ $pct: number; $tone: 'success' | 'warning' | 'destructive' }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  background: ${({ theme, $tone }) => theme.color[$tone]};
  border-radius: ${({ theme }) => theme.radii.full};
  transition: width ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
`;

const NetSalaryBox = styled.div`
  height: 36px;
  display: flex;
  align-items: center;
  padding: 0 ${({ theme }) => theme.spacing[3]};
  background: ${({ theme }) => theme.color.muted};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.success};
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function AdminPage() {
  const { role } = useAuth();

  if (role !== 'owner') {
    return (
      <Shell>
        <AccessGate>
          <Shield />
          <p style={{ margin: 0 }}>Admin access required</p>
        </AccessGate>
      </Shell>
    );
  }

  return (
    <Shell>
      <Hero>
        <HeroInner>
          <HeroEyebrow>Firm Management</HeroEyebrow>
          <HeroTitle><Building2 />Admin Panel</HeroTitle>
          <HeroSubtitle>Manage your team, track payments, and monitor firm performance</HeroSubtitle>
        </HeroInner>
      </Hero>

      <Tabs defaultValue="team" variant="underline">
        <TabsList>
          <TabsTrigger value="team"><Users style={{ width: 14, height: 14 }} />Team</TabsTrigger>
          <TabsTrigger value="salary"><Banknote style={{ width: 14, height: 14 }} />Salary</TabsTrigger>
          <TabsTrigger value="payments"><CreditCard style={{ width: 14, height: 14 }} />Payments</TabsTrigger>
          <TabsTrigger value="activity"><Activity style={{ width: 14, height: 14 }} />Activity Log</TabsTrigger>
        </TabsList>
        <TabsContent value="team"><TeamTab /></TabsContent>
        <TabsContent value="salary"><SalaryTab /></TabsContent>
        <TabsContent value="payments"><PaymentsTab /></TabsContent>
        <TabsContent value="activity"><ActivityLogTab /></TabsContent>
      </Tabs>
    </Shell>
  );
}

/* ── Salary Tab ─────────────────────────────────────────────────────── */

function SalaryTab() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [filterMonth, setFilterMonth] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({
    queryKey: ['admin-staff'], queryFn: () => api.get('/admin/staff'),
  });
  const { data: records = [] } = useQuery<SalaryRecord[]>({
    queryKey: ['salary', filterMonth],
    queryFn: () => api.get(`/salary${filterMonth ? `?month=${filterMonth}` : ''}`),
  });

  const filteredRecords = records
    .filter(r => filterStatus === 'all' || r.status === filterStatus)
    .filter(r => !searchQuery || r.employee_name?.toLowerCase().includes(searchQuery.toLowerCase()));

  const totalGross = records.reduce((s, r) => s + r.gross_salary, 0);
  const totalNet = records.reduce((s, r) => s + r.net_salary, 0);
  const totalPaid = records.filter(r => r.status === 'paid').reduce((s, r) => s + r.net_salary, 0);
  const totalPending = records.filter(r => r.status === 'pending').reduce((s, r) => s + r.net_salary, 0);

  const markPaid = useMutation({
    mutationFn: (id: string) => api.patch(`/salary/${id}`, { status: 'paid' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary'] }),
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/salary/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary'] }),
  });

  return (
    <Stack gap={5}>
      <StatGrid>
        <StatCard label="Gross Payroll" value={`₹${totalGross.toLocaleString()}`} icon={<Wallet />} />
        <StatCard label="Net Payroll" value={`₹${totalNet.toLocaleString()}`} icon={<Banknote />} tone="info" />
        <StatCard label="Paid" value={`₹${totalPaid.toLocaleString()}`} icon={<CheckCircle2 />} tone="success" />
        <StatCard label="Pending" value={`₹${totalPending.toLocaleString()}`} icon={<Clock />} tone="warning" />
      </StatGrid>

      <Toolbar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search employee..."
            style={{ paddingLeft: 36 }}
            aria-label="Search employee"
          />
        </SearchWrap>
        <div style={{ width: 160 }}>
          <MonthPicker
            value={filterMonth}
            onChange={setFilterMonth}
            placeholder="All months"
            aria-label="Filter by month"
          />
        </div>
        <div style={{ width: 144 }}>
          <Select
            value={filterStatus}
            onChange={setFilterStatus}
            options={STAFF_PAYMENT_STATUS_OPTIONS}
            aria-label="Status filter"
          />
        </div>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)} style={{ marginLeft: 'auto' }}>
          Add Record
        </Button>
      </Toolbar>

      <Card noPadding>
        <div style={{ overflowX: 'auto' }}>
          <Table>
            <Thead>
              <tr>
                {[
                  { label: 'Employee',   Icon: Users },
                  { label: 'Month',      Icon: Clock },
                  { label: 'Gross',      Icon: Wallet },
                  { label: 'Deductions', Icon: null },
                  { label: 'Net',        Icon: Banknote },
                  { label: 'Status',     Icon: null },
                  { label: 'Actions',    Icon: null },
                ].map(({ label, Icon }) => (
                  <Th key={label}>
                    <span>
                      {Icon && <Icon />}
                      {label}
                    </span>
                  </Th>
                ))}
              </tr>
            </Thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <Td colSpan={7}>
                    <EmptyState
                      icon={<Banknote />}
                      title="No salary records"
                      description="Add a salary record to start tracking payroll."
                    />
                  </Td>
                </tr>
              ) : filteredRecords.map(r => {
                const StatusIcon = SALARY_ICON[r.status] || Clock;
                return (
                  <Tr key={r.id}>
                    <Td>
                      <Stack direction="row" align="center" gap={2}>
                        <Avatar name={r.employee_name ?? '?'} size="sm" />
                        <strong>{r.employee_name || '—'}</strong>
                      </Stack>
                    </Td>
                    <Td><Mono>{r.month}</Mono></Td>
                    <Td>₹{r.gross_salary.toLocaleString()}</Td>
                    <Td style={{ color: 'var(--ledgr-muted)' }}>₹{r.deductions.toLocaleString()}</Td>
                    <Td style={{ fontWeight: 600 }}>₹{r.net_salary.toLocaleString()}</Td>
                    <Td>
                      <Badge tone={SALARY_TONE[r.status] ?? 'neutral'} size="sm" dot>
                        <StatusIcon style={{ width: 12, height: 12 }} />
                        {r.status === 'on_hold' ? 'On Hold' : r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      </Badge>
                    </Td>
                    <Td>
                      <Stack direction="row" align="center" gap={1}>
                        {r.status === 'pending' && (
                          <Tooltip content="Mark as paid">
                            <PayPill type="button" onClick={() => markPaid.mutate(r.id)}>
                              <CheckCircle2 />Pay
                            </PayPill>
                          </Tooltip>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger>
                            <button
                              type="button"
                              aria-label="More actions"
                              style={{
                                padding: 6,
                                borderRadius: 6,
                                background: 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--ledgr-muted, #6b7280)',
                              }}
                            >
                              <MoreHorizontal style={{ width: 16, height: 16 }} />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {r.status !== 'paid' && (
                              <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: r.id, status: 'paid' })}>
                                <CheckCircle2 />Mark Paid
                              </DropdownMenuItem>
                            )}
                            {r.status !== 'pending' && (
                              <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: r.id, status: 'pending' })}>
                                <Clock />Mark Pending
                              </DropdownMenuItem>
                            )}
                            {r.status !== 'on_hold' && (
                              <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: r.id, status: 'on_hold' })}>
                                <PauseCircle />Put On Hold
                              </DropdownMenuItem>
                            )}
                            {r.paid_on && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem disabled>
                                  <Clock />Paid on {r.paid_on}
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </Stack>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      </Card>

      {showAdd && <AddSalaryDialog staff={staff} onClose={() => setShowAdd(false)} />}
    </Stack>
  );
}

function AddSalaryDialog({ staff, onClose }: { staff: Array<{ id: string; name: string }>; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    user_id: '', month: new Date().toISOString().slice(0, 7),
    gross_salary: 0, deductions: 0, notes: '',
  });
  const mutation = useMutation({
    mutationFn: () => api.post('/salary', { ...form, gross_salary: Number(form.gross_salary), deductions: Number(form.deductions) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['salary'] }); onClose(); },
  });
  const net = Number(form.gross_salary) - Number(form.deductions);

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><Banknote style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />Add Salary Record</Stack>}
      size="md"
    >
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Employee</Label>
            <Select
              value={form.user_id}
              onChange={(v) => setForm(p => ({ ...p, user_id: v }))}
              options={staff.map(s => ({ value: s.id, label: s.name }))}
              placeholder="Select employee"
            />
          </Stack>
          <FormGrid>
            <Stack gap={1}>
              <Label required>Month</Label>
              <MonthPicker
                value={form.month}
                onChange={(v) => setForm(p => ({ ...p, month: v }))}
                required
                aria-label="Salary month"
              />
            </Stack>
            <Stack gap={1}>
              <Label>Gross Salary (₹)</Label>
              <Input
                type="number"
                value={form.gross_salary || ''}
                onChange={e => setForm(p => ({ ...p, gross_salary: +e.target.value }))}
                placeholder="0"
              />
            </Stack>
          </FormGrid>
          <FormGrid>
            <Stack gap={1}>
              <Label>Deductions (₹)</Label>
              <Input
                type="number"
                value={form.deductions || ''}
                onChange={e => setForm(p => ({ ...p, deductions: +e.target.value }))}
                placeholder="0"
              />
            </Stack>
            <Stack gap={1}>
              <Label>Net Salary</Label>
              <NetSalaryBox>₹{net.toLocaleString()}</NetSalaryBox>
            </Stack>
          </FormGrid>
          <Stack gap={1}>
            <Label>Notes (optional)</Label>
            <Input value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Any additional notes..." />
          </Stack>
          {mutation.isError && (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-destructive)' }}>
              {(mutation.error as Error).message}
            </p>
          )}
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.user_id}>Add Record</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Team Tab ───────────────────────────────────────────────────────── */

function TeamTab() {
  const [showAdd, setShowAdd] = useState(false);
  const [editUser, setEditUser] = useState<StaffMember | null>(null);
  const [deleteUser, setDeleteUser] = useState<StaffMember | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: staff = [] } = useQuery<StaffMember[]>({
    queryKey: ['admin-staff'],
    queryFn: () => api.get('/admin/staff'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete<void>(`/admin/staff/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); setDeleteUser(null); },
  });

  return (
    <Stack gap={4}>
      <Stack direction="row" justify="between" align="center">
        <Stack direction="row" align="center" gap={2}>
          <Users style={{ width: 16, height: 16, color: 'var(--ledgr-muted)' }} />
          <span style={{ fontSize: 14, color: 'var(--ledgr-muted)' }}>{staff.length} team members</span>
        </Stack>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Member</Button>
      </Stack>

      <TeamGrid>
        {staff.map(u => {
          const RoleIcon = ROLE_ICON[u.role] || Users;
          return (
            <TeamCard key={u.id} interactive onClick={() => navigate(`/admin/staff/${u.id}`)}>
              <Stack direction="row" justify="between" align="start">
                <Stack direction="row" align="center" gap={3}>
                  <Avatar name={u.name} size="md" />
                  <div>
                    <strong style={{ fontSize: 14 }}>{u.name}</strong>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{u.email}</p>
                  </div>
                </Stack>
                <Badge tone={ROLE_TONE[u.role] ?? 'neutral'} size="sm">
                  <RoleIcon style={{ width: 12, height: 12 }} />{u.role}
                </Badge>
              </Stack>
              <Stack direction="row" justify="between" align="center" style={{ marginTop: 16 }}>
                <span style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>
                  Joined {new Date(u.created_at).toLocaleDateString()}
                </span>
                <Stack direction="row" gap={1} className="actions" onClick={(e) => e.stopPropagation()}>
                  <Tooltip content="Edit member">
                    <IconBtn type="button" onClick={() => setEditUser(u)} aria-label="Edit member"><Edit2 /></IconBtn>
                  </Tooltip>
                  <Tooltip content="Remove member">
                    <IconBtn type="button" $destructive onClick={() => setDeleteUser(u)} aria-label="Remove member"><Trash2 /></IconBtn>
                  </Tooltip>
                  <ChevronRight style={{ width: 16, height: 16, color: 'var(--ledgr-muted)', alignSelf: 'center' }} />
                </Stack>
              </Stack>
            </TeamCard>
          );
        })}
      </TeamGrid>

      {showAdd && <AddStaffDialog onClose={() => setShowAdd(false)} />}
      {editUser && <EditStaffDialog user={editUser} onClose={() => setEditUser(null)} />}

      <Dialog
        open={!!deleteUser}
        onOpenChange={() => setDeleteUser(null)}
        title={<Stack direction="row" align="center" gap={2} style={{ color: 'var(--ledgr-destructive)' }}><AlertTriangle style={{ width: 18, height: 18 }} />Remove Team Member</Stack>}
        description={`Remove "${deleteUser?.name}" from the firm? Their data (tasks, documents) will remain but they won't be able to log in.`}
        size="sm"
      >
        <Stack direction="row" justify="end" gap={2}>
          <Button variant="outline" onClick={() => setDeleteUser(null)}>Cancel</Button>
          <Button
            variant="destructive"
            loading={deleteMutation.isPending}
            onClick={() => deleteUser && deleteMutation.mutate(deleteUser.id)}
          >
            Remove
          </Button>
        </Stack>
      </Dialog>
    </Stack>
  );
}

const ROLE_OPTIONS = [
  { value: 'staff',      label: 'Staff / Employee' },
  { value: 'maintainer', label: 'Maintainer (Senior Staff)' },
  { value: 'owner',      label: 'Owner / Admin' },
];

function AddStaffDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff' });
  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/admin/staff', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); onClose(); },
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><Users style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />Add Team Member</Stack>}
      size="md"
    >
      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <Stack gap={1}><Label required>Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} required /></Stack>
          <Stack gap={1}><Label required>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required /></Stack>
          <Stack gap={1}><Label required>Password</Label><Input type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} /></Stack>
          <Stack gap={1}>
            <Label>Role</Label>
            <Select
              value={form.role}
              onChange={(v) => setForm(p => ({ ...p, role: v }))}
              options={ROLE_OPTIONS}
            />
          </Stack>
          {mutation.isError && <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-destructive)' }}>{(mutation.error as Error).message}</p>}
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Add Member</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

function EditStaffDialog({ user, onClose }: { user: StaffMember; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: user.name, role: user.role });
  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.patch(`/admin/staff/${user.id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); onClose(); },
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><Edit2 style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />Edit {user.name}</Stack>}
      size="md"
    >
      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <Stack gap={1}><Label>Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} /></Stack>
          <Stack gap={1}>
            <Label>Role</Label>
            <Select
              value={form.role}
              onChange={(v) => setForm(p => ({ ...p, role: v }))}
              options={ROLE_OPTIONS}
            />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Payments Tab ───────────────────────────────────────────────────── */

function PaymentsTab() {
  const { data: payments = [] } = useQuery<PaymentRow[]>({
    queryKey: ['admin-payments'],
    queryFn: () => api.get('/admin/payments'),
  });

  const totalBilled = payments.reduce((s, p) => s + p.total_billed, 0);
  const totalPaid = payments.reduce((s, p) => s + p.total_paid, 0);
  const totalOutstanding = payments.reduce((s, p) => s + p.total_outstanding, 0);

  return (
    <Stack gap={5}>
      <StatGrid3>
        <StatCard label="Total Billed" value={`₹${totalBilled.toLocaleString()}`} icon={<IndianRupee />} />
        <StatCard label="Collected"    value={`₹${totalPaid.toLocaleString()}`} icon={<CheckCircle2 />} tone="success" />
        <StatCard label="Outstanding"  value={`₹${totalOutstanding.toLocaleString()}`} icon={<Clock />} tone="warning" />
      </StatGrid3>

      <Card noPadding>
        <div style={{ overflowX: 'auto' }}>
          <Table>
            <Thead>
              <tr>
                <Th>Client</Th>
                <Th>Invoices</Th>
                <Th>Billed</Th>
                <Th>Paid</Th>
                <Th>Outstanding</Th>
                <Th>Collection Rate</Th>
              </tr>
            </Thead>
            <tbody>
              {payments.length === 0 ? (
                <tr><Td colSpan={6}><EmptyState icon={<CreditCard />} title="No client payments" description="Invoice activity will appear here once you create invoices." /></Td></tr>
              ) : payments.map(row => {
                const rate = row.total_billed > 0 ? Math.round((row.total_paid / row.total_billed) * 100) : 0;
                const tone = rate >= 80 ? 'success' : rate >= 50 ? 'warning' : 'destructive';
                return (
                  <Tr key={row.client_id}>
                    <Td>
                      <Stack direction="row" align="center" gap={2}>
                        <Avatar name={row.client_name} size="sm" />
                        <strong>{row.client_name}</strong>
                      </Stack>
                    </Td>
                    <Td style={{ color: 'var(--ledgr-muted)' }}>{row.invoice_count}</Td>
                    <Td>₹{row.total_billed.toLocaleString()}</Td>
                    <Td style={{ color: 'var(--ledgr-success)', fontWeight: 500 }}>₹{row.total_paid.toLocaleString()}</Td>
                    <Td style={{ color: 'var(--ledgr-warning)', fontWeight: 500 }}>₹{row.total_outstanding.toLocaleString()}</Td>
                    <Td>
                      <Stack direction="row" align="center" gap={2}>
                        <ProgressBar><ProgressFill $pct={rate} $tone={tone} /></ProgressBar>
                        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ledgr-muted)', width: 32 }}>{rate}%</span>
                      </Stack>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      </Card>
    </Stack>
  );
}

/* ── Activity Log Tab ───────────────────────────────────────────────── */

function ActivityLogTab() {
  const { data: logs = [], isLoading } = useQuery<AuditLogEntry[]>({
    queryKey: ['audit-logs'],
    queryFn: () => api.get('/timeline/summary/consolidated'),
    retry: false,
  });

  if (isLoading) {
    return <Stack gap={2}>{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} height={48} />)}</Stack>;
  }

  if (!logs.length) {
    return (
      <EmptyState
        icon={<Activity />}
        title="No activity recorded yet"
        description="As your team works, actions will appear here as a timeline."
      />
    );
  }

  return (
    <Card noPadding>
      <div style={{ overflowX: 'auto' }}>
        <Table>
          <Thead>
            <tr>
              <Th>Action</Th>
              <Th>Type</Th>
              <Th>Detail</Th>
              <Th>When</Th>
            </tr>
          </Thead>
          <tbody>
            {logs.map(log => (
              <Tr key={log.id}>
                <Td>
                  <Badge tone={ACTION_TONE[log.action] ?? 'neutral'} size="sm">{log.action}</Badge>
                </Td>
                <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)', textTransform: 'capitalize' }}>
                  {log.target_type?.replace(/_/g, ' ')}
                </Td>
                <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)', maxWidth: '24rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {log.detail ? JSON.stringify(log.detail).slice(0, 80) : '—'}
                </Td>
                <Td style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>
                  {new Date(log.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
    </Card>
  );
}
