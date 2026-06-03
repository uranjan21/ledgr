/**
 * SmartRemindersDialog — the reminder agent's review surface.
 *
 * The agent (deterministic, zero AI cost) detects who needs chasing — clients
 * with documents still pending and clients with unpaid invoices — picks the
 * right escalation stage, and drafts a ready-to-send message. The CA reviews,
 * edits if needed, and one-click approves. Nothing is sent automatically.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import { Dialog, Badge, Button, Spinner, EmptyState } from '@ledgr/ui';
import { MessageSquare, FileText, IndianRupee, Check, SkipForward } from 'lucide-react';
import { api } from '@/api/client';
import { openWhatsApp } from '@/lib/format';

interface Suggestion {
  type: 'document' | 'payment';
  ref_id: string;
  client_id: string;
  client_name: string;
  client_mobile: string | null;
  channel: string;
  stage: string;
  urgency: 'high' | 'medium' | 'low';
  reason: string;
  context: string;
  message: string;
}

const URGENCY_TONE: Record<string, 'destructive' | 'warning' | 'neutral'> = {
  high: 'destructive', medium: 'warning', low: 'neutral',
};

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
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; }
  & svg { width: 15px; height: 15px; color: ${({ theme }) => theme.color.mutedForeground}; flex-shrink: 0; }
`;

const Reason = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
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

const SummaryBar = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
  margin-bottom: ${({ theme }) => theme.spacing[3]};
`;

function SuggestionRow({ s, onDone }: { s: Suggestion; onDone: (id: string) => void }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState(s.message);
  const [done, setDone] = useState(false);

  const markSent = useMutation({
    mutationFn: () => api.post('/agents/reminder-suggestions/mark-sent', { type: s.type, ref_id: s.ref_id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gst-filing'] });
      qc.invalidateQueries({ queryKey: ['agent-reminders'] });
    },
  });

  const approve = () => {
    if (s.client_mobile) openWhatsApp(s.client_mobile, msg);
    markSent.mutate();
    setDone(true);
    onDone(`${s.type}:${s.ref_id}`);
  };

  if (done) return null;

  return (
    <Row>
      <RowHead>
        <RowTitle>
          {s.type === 'document' ? <FileText /> : <IndianRupee />}
          <strong>{s.client_name}</strong>
          <Badge tone={URGENCY_TONE[s.urgency]} size="sm">{s.urgency}</Badge>
        </RowTitle>
        <span style={{ fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>{s.context}</span>
      </RowHead>
      <Reason>{s.reason}</Reason>
      <MsgArea value={msg} onChange={e => setMsg(e.target.value)} />
      <Actions>
        <Button size="sm" variant="ghost" startIcon={<SkipForward size={13} />} onClick={() => { setDone(true); onDone(`${s.type}:${s.ref_id}`); }}>
          Skip
        </Button>
        {s.client_mobile ? (
          <Button size="sm" startIcon={<MessageSquare size={13} />} onClick={approve}>
            Approve &amp; open WhatsApp
          </Button>
        ) : (
          <Button size="sm" variant="outline" startIcon={<Check size={13} />} onClick={() => { navigator.clipboard?.writeText(msg); approve(); }}>
            Copy (no mobile)
          </Button>
        )}
      </Actions>
    </Row>
  );
}

export function SmartRemindersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const { data, isLoading } = useQuery<{ suggestions: Suggestion[]; counts: Record<string, number> }>({
    queryKey: ['agent-reminders'],
    queryFn: () => api.get('/agents/reminder-suggestions'),
    enabled: open,
  });

  const suggestions = (data?.suggestions ?? []).filter(s => !skipped.has(`${s.type}:${s.ref_id}`));
  const counts = data?.counts;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="lg"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>🤖 Smart Reminders <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· drafted from your data, zero AI cost</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : suggestions.length === 0 ? (
        <EmptyState icon={<Check />} title="All clear" description="No clients need chasing right now." />
      ) : (
        <>
          {counts && (
            <SummaryBar>
              <Badge tone="destructive" size="sm">{counts.high} urgent</Badge>
              <Badge tone="neutral" size="sm">{counts.document} document chases</Badge>
              <Badge tone="neutral" size="sm">{counts.payment} payment reminders</Badge>
            </SummaryBar>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '60vh', overflowY: 'auto' }}>
            {suggestions.map(s => (
              <SuggestionRow key={`${s.type}:${s.ref_id}`} s={s} onDone={(id) => setSkipped(prev => new Set(prev).add(id))} />
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
