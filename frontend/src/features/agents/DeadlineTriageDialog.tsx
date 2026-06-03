/**
 * DeadlineTriageDialog — the deadline-triage agent's risk-ranked worklist.
 *
 * Ranks upcoming & overdue filings by a deterministic risk score (urgency,
 * penalty exposure, client value) so the CA tackles the right deadline first —
 * and suggests an owner based on current team workload. Zero AI cost. Each row
 * is tinted by its risk band so the worklist can be triaged at a glance.
 */
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { Dialog, Badge, Spinner, EmptyState } from '@ledgr/ui';
import { ListChecks, CheckCircle2, AlertTriangle, Clock, UserCheck } from 'lucide-react';
import { api } from '@/api/client';

interface TriageItem {
  client_id: string;
  client_name: string;
  kind: string;
  title: string;
  due_date: string;
  days_left: number;
  urgency: number;
  penalty: number;
  client_value: number;
  risk_score: number;
  risk_band: 'critical' | 'high' | 'medium';
  suggested_assignee: string | null;
  reason: string;
}

interface TriageResponse {
  items: TriageItem[];
  counts: { total: number; critical: number; high: number; overdue: number; today: number };
  workload: Array<{ user_name: string; current_load: number; assigned_from_triage: number }>;
}

const BAND_TONE: Record<string, 'destructive' | 'warning' | 'neutral'> = {
  critical: 'destructive', high: 'warning', medium: 'neutral',
};

const BAND_COLOR: Record<string, string> = {
  critical: 'var(--ledgr-destructive)',
  high: 'var(--ledgr-warning)',
  medium: 'var(--ledgr-muted-foreground)',
};

const SummaryBar = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
  margin-bottom: ${({ theme }) => theme.spacing[3]};
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.card};
`;

const Left = styled.div<{ $band: string }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  min-width: 0;
  & > svg { width: 18px; height: 18px; color: ${({ $band }) => BAND_COLOR[$band]}; flex-shrink: 0; }
`;

const Meta = styled.div`
  min-width: 0;
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; display: block; }
  & .title { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.foreground}; }
  & .reason { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const Right = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: ${({ theme }) => theme.spacing[1]};
  flex-shrink: 0;
`;

const Assignee = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
  & svg { width: 13px; height: 13px; }
`;

const WorkloadFooter = styled.p`
  margin: ${({ theme }) => `${theme.spacing[3]} 0 0`};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

export function DeadlineTriageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useQuery<TriageResponse>({
    queryKey: ['agent-deadline-triage'],
    queryFn: () => api.get('/agents/deadline-triage'),
    enabled: open,
  });

  const items = data?.items ?? [];
  const counts = data?.counts;
  const workload = data?.workload ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="lg"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ListChecks size={18} /> Deadline Triage <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· risk-ranked · zero AI cost</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="No deadlines to triage" description="Nothing urgent in the window." />
      ) : (
        <>
          {counts && (
            <SummaryBar>
              <Badge tone="destructive" size="sm">{counts.critical} critical</Badge>
              <Badge tone="warning" size="sm">{counts.high} high</Badge>
              <Badge tone="neutral" size="sm">{counts.overdue} overdue</Badge>
              <Badge tone="neutral" size="sm">{counts.today} due today</Badge>
            </SummaryBar>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
            {items.map((it, i) => (
              <Row key={`${it.client_id}:${it.kind}:${it.due_date}:${i}`}>
                <Left $band={it.risk_band}>
                  {it.risk_band === 'critical' ? <AlertTriangle /> : <Clock />}
                  <Meta>
                    <strong>{it.client_name}</strong>
                    <span className="title">{it.title}</span>
                    <div className="reason">{it.reason}</div>
                  </Meta>
                </Left>
                <Right>
                  <Badge tone={BAND_TONE[it.risk_band]} size="sm">{it.risk_band}</Badge>
                  {it.suggested_assignee && (
                    <Assignee><UserCheck /> → {it.suggested_assignee}</Assignee>
                  )}
                </Right>
              </Row>
            ))}
          </div>
          {workload.length > 0 && (
            <WorkloadFooter>
              Workload: {workload.map(w => `${w.user_name} (${w.current_load}+${w.assigned_from_triage})`).join(' · ')}
            </WorkloadFooter>
          )}
        </>
      )}
    </Dialog>
  );
}
