/**
 * RiskWatchdogDialog — the compliance & data-integrity watchdog's worklist.
 *
 * Surfaces deterministic risk flags across the firm's client data — missing
 * GSTINs, overdue filings, stale contact details, unbilled work — so problems
 * don't go unnoticed. Deterministic, zero AI cost. Each flag is tinted by
 * severity so the CA can triage at a glance.
 */
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { Dialog, Badge, Spinner, EmptyState } from '@ledgr/ui';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { api } from '@/api/client';

interface Flag {
  severity: 'high' | 'medium' | 'low';
  category: string;
  client_id: string | null;
  client_name: string | null;
  title: string;
  detail: string;
}

const SEVERITY_TONE: Record<string, 'destructive' | 'warning' | 'neutral'> = {
  high: 'destructive', medium: 'warning', low: 'neutral',
};

const SEVERITY_COLOR: Record<string, string> = {
  high: 'var(--ledgr-destructive)',
  medium: 'var(--ledgr-warning)',
  low: 'var(--ledgr-muted-foreground)',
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

const Left = styled.div<{ $severity: string }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  min-width: 0;
  & > svg { width: 18px; height: 18px; color: ${({ $severity }) => SEVERITY_COLOR[$severity]}; flex-shrink: 0; }
`;

const Meta = styled.div`
  min-width: 0;
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; display: block; }
  & .title { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.foreground}; }
  & .detail { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

export function RiskWatchdogDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useQuery<{ flags: Flag[]; counts: Record<string, number> }>({
    queryKey: ['agent-risk-flags'],
    queryFn: () => api.get('/agents/risk-flags'),
    enabled: open,
  });

  const flags = data?.flags ?? [];
  const counts = data?.counts;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="md"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><AlertTriangle size={18} /> Risk Watch <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· compliance &amp; data checks · zero AI cost</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : flags.length === 0 ? (
        <EmptyState icon={<ShieldCheck />} title="No risks detected" description="Your client data looks clean." />
      ) : (
        <>
          {counts && (
            <SummaryBar>
              {counts.high > 0 && <Badge tone="destructive" size="sm">{counts.high} high</Badge>}
              {counts.medium > 0 && <Badge tone="warning" size="sm">{counts.medium} medium</Badge>}
              {counts.low > 0 && <Badge tone="neutral" size="sm">{counts.low} low</Badge>}
            </SummaryBar>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
            {flags.map((f, i) => (
              <Row key={`${f.category}:${f.client_id ?? 'firm'}:${i}`}>
                <Left $severity={f.severity}>
                  <AlertTriangle />
                  <Meta>
                    <strong>{f.client_name ?? 'Firm-wide'}</strong>
                    <span className="title">{f.title}</span>
                    <div className="detail">{f.detail}</div>
                  </Meta>
                </Left>
                <Badge tone={SEVERITY_TONE[f.severity]} size="sm">{f.severity}</Badge>
              </Row>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
