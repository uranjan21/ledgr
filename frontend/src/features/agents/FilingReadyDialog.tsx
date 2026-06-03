/**
 * FilingReadyDialog — the filing-readiness agent's worklist.
 *
 * Lists GST cycles whose documents are all in and are ready to file, so they
 * don't sit silently waiting. Deterministic, zero AI cost. Each row links the
 * CA straight to that client's filing context.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Dialog, Badge, Spinner, EmptyState } from '@ledgr/ui';
import { CheckCircle2, FileCheck, ArrowRight } from 'lucide-react';
import { api } from '@/api/client';

interface ReadyItem {
  cycle_id: string;
  client_id: string;
  client_name: string;
  return_type: string;
  period: string;
  status: string;
  in_progress: boolean;
  assignee: string | null;
}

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

const Left = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  min-width: 0;
  & > svg { width: 18px; height: 18px; color: ${({ theme }) => theme.color.success}; flex-shrink: 0; }
`;

const Meta = styled.div`
  min-width: 0;
  & strong { font-size: ${({ theme }) => theme.typography.fontSize.sm}; display: block; }
  & span { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const GoLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;
  white-space: nowrap;
  &:hover { text-decoration: underline; }
  & svg { width: 13px; height: 13px; }
`;

export function FilingReadyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isLoading } = useQuery<{ items: ReadyItem[]; count: number }>({
    queryKey: ['agent-filing-ready'],
    queryFn: () => api.get('/agents/filing-ready'),
    enabled: open,
  });

  const items = data?.items ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      size="md"
      title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FileCheck size={18} /> Ready to File <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--ledgr-muted-foreground)' }}>· documents complete</span></span>}
    >
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><Spinner size="lg" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="Nothing waiting" description="No cycles are sitting ready to file right now." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
          {items.map(i => (
            <Row key={i.cycle_id}>
              <Left>
                <CheckCircle2 />
                <Meta>
                  <strong>{i.client_name}</strong>
                  <span>{i.return_type} · {i.period}{i.assignee ? ` · ${i.assignee}` : ''}</span>
                </Meta>
              </Left>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Badge tone={i.in_progress ? 'warning' : 'success'} size="sm">
                  {i.in_progress ? 'In progress' : 'Ready'}
                </Badge>
                <GoLink to={`/filing?tab=gst`} onClick={onClose}>
                  Open <ArrowRight />
                </GoLink>
              </div>
            </Row>
          ))}
        </div>
      )}
    </Dialog>
  );
}
