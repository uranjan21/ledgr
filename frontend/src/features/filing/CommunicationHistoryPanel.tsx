import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import styled from 'styled-components';
import { Card, Button } from '@ledgr/ui';
import { MessageSquare, Check, X } from 'lucide-react';
import type { CommunicationLog } from '@/types';

interface CommunicationHistoryPanelProps {
  cycleId: string;
  onMarkResponded?: (logId: string) => void;
}

// ── Styles ────────────────────────────────────────────────────────────────────
const PanelCard = styled(Card)`
  padding: ${({ theme }) => theme.spacing[4]};
`;

const Header = styled.h3`
  font-size: 0.9375rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  margin: 0 0 ${({ theme }) => theme.spacing[3]};
  color: ${({ theme }) => theme.color.foreground};

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.mutedForeground};
  }
`;

const LogList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
  max-height: 320px;
  overflow-y: auto;
`;

const LogEntry = styled.div`
  border-left: 2px solid ${({ theme }) => theme.color.border};
  padding: ${({ theme }) => `${theme.spacing[2]} 0 ${theme.spacing[2]} ${theme.spacing[3]}`};
`;

const LogHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const LogMeta = styled.p`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 4px;
`;

const LogBody = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const StatusIcon = styled.div<{ $responded: boolean }>`
  flex-shrink: 0;
  svg {
    width: 16px;
    height: 16px;
    color: ${({ $responded, theme }) => $responded ? theme.color.success : theme.color.destructive};
  }
`;

const RespondedText = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.success};
  margin: 4px 0 0;
`;

const EmptyText = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const LoadingText = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  padding: ${({ theme }) => theme.spacing[4]};
`;

// ── Component ─────────────────────────────────────────────────────────────────
export function CommunicationHistoryPanel({ cycleId, onMarkResponded }: CommunicationHistoryPanelProps) {
  const { data: logs = [], isLoading } = useQuery<CommunicationLog[]>({
    queryKey: ['communication-logs', cycleId],
    queryFn: () => api.get(`/communication-logs/${cycleId}`),
  });

  if (isLoading) return <LoadingText>Loading…</LoadingText>;

  return (
    <PanelCard>
      <Header>
        <MessageSquare />
        Communication History ({logs.length})
      </Header>

      <LogList>
        {logs.length > 0 ? (
          logs.map((log) => (
            <LogEntry key={log.id}>
              <LogHeader>
                <div style={{ flex: 1 }}>
                  <LogMeta>
                    {log.channel.charAt(0).toUpperCase() + log.channel.slice(1)} • {new Date(log.sent_at).toLocaleDateString()}
                  </LogMeta>
                  <LogBody>{log.message_body}</LogBody>
                </div>
                <StatusIcon $responded={log.response_received}>
                  {log.response_received ? <Check /> : <X />}
                </StatusIcon>
              </LogHeader>

              {log.response_received && log.response_date && (
                <RespondedText>✓ Responded on {new Date(log.response_date).toLocaleDateString()}</RespondedText>
              )}

              {!log.response_received && onMarkResponded && (
                <Button size="sm" variant="outline" style={{ marginTop: 8 }} onClick={() => onMarkResponded(log.id)}>
                  Mark Responded
                </Button>
              )}
            </LogEntry>
          ))
        ) : (
          <EmptyText>No messages sent yet</EmptyText>
        )}
      </LogList>
    </PanelCard>
  );
}
