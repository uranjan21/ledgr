/**
 * PaymentRecoveryDialog — the receivables-recovery agent's review surface.
 *
 * Deterministically ages every client's outstanding invoices (zero AI cost),
 * picks an escalation stage per bucket, and drafts a ready-to-send chase. The
 * CA reviews, edits if needed, and one-click approves to WhatsApp. Nothing is
 * sent automatically.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { Dialog, Badge, Button, Spinner, EmptyState } from '@ledgr/ui';
import { IndianRupee, CheckCircle2, MessageSquare, Copy, SkipForward } from 'lucide-react';
import { api } from '@/api/client';
import { openWhatsApp, fmtINR } from '@/lib/format';

type Bucket = 'current' | '0-30' | '31-60' | '61-90' | '90+';

interface RecoveryInvoice {
  number: string;
  total: number;
  due_on: string | null;
  days_overdue: number;
}

interface RecoveryItem {
  client_id: string;
  client_name: string;
  client_mobile: string | null;
  outstanding: number;
  invoice_count: number;
  overdue_count: number;
  oldest_due_days: number;
  bucket: Bucket;
  stage: 'due' | 'friendly' | 'firm' | 'final';
  is_chronic: boolean;
  invoices: RecoveryInvoice[];
  message: string;
}

interface RecoverySummary {
  total_outstanding: number;
  overdue_outstanding: number;
  client_count: number;
  chronic_count: number;
  buckets: Record<Bucket, number>;
}

const BUCKET_ORDER: Bucket[] = ['current', '0-30', '31-60', '61-90', '90+'];

/** Bucket → Badge tone for the per-row bucket badge. */
const BUCKET_TONE: Record<Bucket, 'destructive' | 'warning' | 'neutral'> = {
  'current': 'neutral',
  '0-30': 'neutral',
  '31-60': 'warning',
  '61-90': 'destructive',
  '90+': 'destructive',
};

/** Bucket → tint for the aging-bar chips. */
const BUCKET_TINT: Record<Bucket, 'destructive' | 'warning' | 'neutral'> = {
  'current': 'neutral',
  '0-30': 'neutral',
  '31-60': 'warning',
  '61-90': 'warning',
  '90+': 'destructive',
};

const TINT_COLOR: Record<'destructive' | 'warning' | 'neutral', string> = {
  destructive: 'var(--ledgr-destructive)',
  warning: 'var(--ledgr-warning)',
  neutral: 'var(--ledgr-muted-foreground)',
};

/* ── Summary ────────────────────────────────────────────────────────── */

const Summary = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
  margin-bottom: ${({ theme }) => theme.spacing[3]};
`;

const TotalRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
`;

const TotalAmount = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.foreground};
`;

const TotalLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const AgingBar = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
`;

const AgingChip = styled.div<{ $tint: 'destructive' | 'warning' | 'neutral' }>`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[2]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ $tint }) => TINT_COLOR[$tint]}33;
  background: ${({ $tint }) => TINT_COLOR[$tint]}12;

  & .label {
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: ${({ $tint }) => TINT_COLOR[$tint]};
  }
  & .amount {
    font-size: ${({ theme }) => theme.typography.fontSize.xs};
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    font-variant-numeric: tabular-nums;
    color: ${({ theme }) => theme.color.foreground};
  }
`;

/* ── Row ────────────────────────────────────────────────────────────── */

const Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => theme.spacing[3]};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.card};
`;

const RowHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const RowTitle = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  min-width: 0;
  flex-wrap: wrap;
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; }
`;

const RowMeta = styled.div`
  text-align: right;
  flex-shrink: 0;
  & .amount {
    font-size: ${({ theme }) => theme.typography.fontSize.sm};
    font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
    font-variant-numeric: tabular-nums;
    color: ${({ theme }) => theme.color.foreground};
  }
  & .sub {
    font-size: ${({ theme }) => theme.typography.fontSize.xs};
    color: ${({ theme }) => theme.color.mutedForeground};
  }
`;

const MsgArea = styled.textarea`
  width: 100%;
  resize: vertical;
  min-height: 78px;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  line-height: 1.55;
  color: ${({ theme }) => theme.color.foreground};
  background: ${({ theme }) => theme.color.muted + '55'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[2]};
  outline: none;
  &:focus { border-color: ${({ theme }) => theme.color.primary}; }
`;

const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  justify-content: flex-end;
`;

function RecoveryRow({ item, onDone }: { item: RecoveryItem; onDone: (id: string) => void }) {
  const [msg, setMsg] = useState(item.message);
  const [done, setDone] = useState(false);

  const finish = () => { setDone(true); onDone(item.client_id); };

  const approve = () => {
    if (item.client_mobile) openWhatsApp(item.client_mobile, msg);
    finish();
  };

  if (done) return null;

  return (
    <Row>
      <RowHead>
        <RowTitle>
          <strong>{item.client_name}</strong>
          <Badge tone={BUCKET_TONE[item.bucket]} size="sm">{item.bucket}</Badge>
          {item.is_chronic && <Badge tone="destructive" size="sm">chronic</Badge>}
        </RowTitle>
        <RowMeta>
          <div className="amount">{fmtINR(item.outstanding)}</div>
          <div className="sub">{item.overdue_count} overdue of {item.invoice_count}</div>
        </RowMeta>
      </RowHead>
      <MsgArea value={msg} onChange={e => setMsg(e.target.value)} />
      <Actions>
        <Button size="sm" variant="ghost" startIcon={<SkipForward size={13} />} onClick={finish}>
          Skip
        </Button>
        {item.client_mobile ? (
          <Button size="sm" startIcon={<MessageSquare size={13} />} onClick={approve}>
            Approve &amp; open WhatsApp
          </Button>
        ) : (
          <Button size="sm" variant="outline" startIcon={<Copy size={13} />} onClick={() => { navigator.clipboard?.writeText(msg); finish(); }}>
            Copy
          </Button>
        )}
      </Actions>
    </Row>
  );
}

export function PaymentRecoveryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const { data, isLoading } = useQuery<{ items: RecoveryItem[]; summary: RecoverySummary }>({
    queryKey: ['agent-payment-recovery'],
    queryFn: () => api.get('/agents/payment-recovery'),
    enabled: open,
  });

  const items = (data?.items ?? []).filter(i => !skipped.has(i.client_id));
  const summary = data?.summary;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="lg"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><IndianRupee size={18} /> Payment Recovery <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· receivables aging · zero AI cost</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="All paid up" description="No outstanding receivables." />
      ) : (
        <>
          {summary && (
            <Summary>
              <TotalRow>
                <TotalAmount>{fmtINR(summary.total_outstanding)}</TotalAmount>
                <TotalLabel>outstanding · {fmtINR(summary.overdue_outstanding)} overdue</TotalLabel>
                {summary.chronic_count > 0 && <Badge tone="destructive" size="sm">{summary.chronic_count} chronic</Badge>}
              </TotalRow>
              <AgingBar>
                {BUCKET_ORDER.map(b => (
                  <AgingChip key={b} $tint={BUCKET_TINT[b]}>
                    <span className="label">{b}</span>
                    <span className="amount">{fmtINR(summary.buckets[b] ?? 0)}</span>
                  </AgingChip>
                ))}
              </AgingBar>
            </Summary>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '55vh', overflowY: 'auto' }}>
            {items.map(item => (
              <RecoveryRow key={item.client_id} item={item} onDone={(id) => setSkipped(prev => new Set(prev).add(id))} />
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
