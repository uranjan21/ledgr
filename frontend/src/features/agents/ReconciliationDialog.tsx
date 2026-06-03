/**
 * ReconciliationDialog — the GST reconciliation agent's worklist.
 *
 * Reconciles each client/period's sales register against its purchase register —
 * output tax vs input ITC, net GST payable, effective rate — and surfaces
 * deterministic mismatch flags tinted by severity. Zero AI cost. Lets the CA
 * spot a period that doesn't add up before it's filed.
 */
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { Dialog, Badge, Spinner, EmptyState } from '@ledgr/ui';
import { GitCompare, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '@/api/client';
import { fmtINR } from '@/lib/format';

interface ReconFlag {
  severity: 'high' | 'medium' | 'low';
  category: string;
  message: string;
}

interface ReconPeriod {
  client_id: string;
  client_name: string;
  period: string;
  has_sales: boolean;
  has_purchase: boolean;
  sales_taxable: number;
  output_tax: number;
  purchase_taxable: number;
  input_itc: number;
  net_gst_payable: number;
  effective_rate: number;
  flags: ReconFlag[];
}

interface ReconResponse {
  periods: ReconPeriod[];
  counts: {
    periods: number;
    flagged_periods: number;
    high: number;
    medium: number;
    low: number;
  };
}

const SEVERITY_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };

const SEVERITY_TONE: Record<string, 'destructive' | 'warning' | 'neutral'> = {
  high: 'destructive', medium: 'warning', low: 'neutral',
};

const SEVERITY_COLOR: Record<string, string> = {
  high: 'var(--ledgr-destructive)',
  medium: 'var(--ledgr-warning)',
  low: 'var(--ledgr-muted-foreground)',
};

/** Highest-severity label among a period's flags (or null if reconciled). */
function topSeverity(flags: ReconFlag[]): 'high' | 'medium' | 'low' | null {
  if (flags.length === 0) return null;
  return flags.reduce<'high' | 'medium' | 'low'>(
    (acc, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[acc] ? f.severity : acc),
    'low',
  );
}

const SummaryBar = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
  margin-bottom: ${({ theme }) => theme.spacing[3]};
`;

const Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.card};
`;

const RowHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  min-width: 0;
`;

const Meta = styled.div`
  min-width: 0;
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; }
  & .period { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const Figures = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};
`;

const Figure = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  & .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: ${({ theme }) => theme.color.mutedForeground}; }
  & .val { font-size: ${({ theme }) => theme.typography.fontSize.sm}; font-variant-numeric: tabular-nums; color: ${({ theme }) => theme.color.foreground}; }
`;

const NetFigure = styled(Figure)<{ $payable: boolean }>`
  & .val {
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    color: ${({ theme, $payable }) => ($payable ? theme.color.destructive : theme.color.success)};
  }
`;

const SubLine = styled.div`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-variant-numeric: tabular-nums;
`;

const FlagList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
  padding-top: ${({ theme }) => theme.spacing[1]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
`;

const FlagRow = styled.div<{ $severity: string }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.foreground};
  & > svg { width: 13px; height: 13px; flex-shrink: 0; color: ${({ $severity }) => SEVERITY_COLOR[$severity]}; }
`;

export function ReconciliationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useQuery<ReconResponse>({
    queryKey: ['agent-reconciliation'],
    queryFn: () => api.get('/agents/reconciliation'),
    enabled: open,
  });

  const periods = data?.periods ?? [];
  const counts = data?.counts;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="lg"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><GitCompare size={18} /> GST Reconciliation <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· sales vs purchase · zero AI cost</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : periods.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="Nothing to reconcile" description="No sales/purchase registers found for this period." />
      ) : (
        <>
          {counts && (
            <SummaryBar>
              {counts.high > 0 && <Badge tone="destructive" size="sm">{counts.high} high</Badge>}
              {counts.medium > 0 && <Badge tone="warning" size="sm">{counts.medium} medium</Badge>}
              <Badge tone="neutral" size="sm">{counts.flagged_periods} of {counts.periods} flagged</Badge>
            </SummaryBar>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
            {periods.map(p => {
              const sev = topSeverity(p.flags);
              const payable = p.net_gst_payable > 0;
              return (
                <Row key={`${p.client_id}:${p.period}`}>
                  <RowHeader>
                    <Meta>
                      <strong>{p.client_name}</strong>
                      <span className="period"> · {p.period}</span>
                    </Meta>
                    {sev
                      ? <Badge tone={SEVERITY_TONE[sev]} size="sm">{sev}</Badge>
                      : <Badge tone="success" size="sm">reconciled</Badge>}
                  </RowHeader>

                  <Figures>
                    <Figure>
                      <span className="lbl">Output tax</span>
                      <span className="val">{fmtINR(p.output_tax)}</span>
                    </Figure>
                    <Figure>
                      <span className="lbl">Input ITC</span>
                      <span className="val">{fmtINR(p.input_itc)}</span>
                    </Figure>
                    <NetFigure $payable={payable}>
                      <span className="lbl">Net GST payable</span>
                      <span className="val">{fmtINR(p.net_gst_payable)}</span>
                    </NetFigure>
                  </Figures>

                  <SubLine>
                    Sales taxable {fmtINR(p.sales_taxable)} · effective rate {p.effective_rate}%
                  </SubLine>

                  {p.flags.length > 0 && (
                    <FlagList>
                      {p.flags.map((f, i) => (
                        <FlagRow key={`${f.category}:${i}`} $severity={f.severity}>
                          <AlertTriangle />
                          {f.message}
                        </FlagRow>
                      ))}
                    </FlagList>
                  )}
                </Row>
              );
            })}
          </div>
        </>
      )}
    </Dialog>
  );
}
