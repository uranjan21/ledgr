import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MessageSquare, Check, X } from 'lucide-react';
import type { CommunicationLog } from '@/types';

interface CommunicationHistoryPanelProps {
  cycleId: string;
  onMarkResponded?: (logId: string) => void;
}

export function CommunicationHistoryPanel({
  cycleId,
  onMarkResponded,
}: CommunicationHistoryPanelProps) {
  const { data: logs = [], isLoading } = useQuery<CommunicationLog[]>({
    queryKey: ['communication-logs', cycleId],
    queryFn: () => api.get(`/communication-logs/${cycleId}`),
  });

  if (isLoading) return <div className="p-4 text-sm text-muted-foreground">Loading...</div>;

  return (
    <Card className="p-4">
      <h3 className="font-semibold flex items-center gap-2 mb-3">
        <MessageSquare className="w-4 h-4" />
        Communication History ({logs?.length || 0})
      </h3>

      <div className="space-y-3 max-h-80 overflow-y-auto">
        {logs && logs.length > 0 ? (
          logs.map((log) => (
            <div key={log.id} className="border-l-2 border-gray-300 pl-3 py-2 text-sm">
              <div className="flex justify-between items-start gap-2">
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    {log.channel.charAt(0).toUpperCase() + log.channel.slice(1)} • {new Date(log.sent_at).toLocaleDateString()}
                  </p>
                  <p className="text-gray-600 text-xs mt-1 line-clamp-2">{log.message_body}</p>
                </div>
                <div className="flex-shrink-0">
                  {log.response_received ? (
                    <Check className="w-4 h-4 text-green-600" />
                  ) : (
                    <X className="w-4 h-4 text-red-600" />
                  )}
                </div>
              </div>

              {log.response_received && log.response_date && (
                <p className="text-xs text-green-600 mt-1">
                  ✓ Responded on {new Date(log.response_date).toLocaleDateString()}
                </p>
              )}

              {!log.response_received && onMarkResponded && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 text-xs h-7"
                  onClick={() => onMarkResponded(log.id)}
                >
                  Mark Responded
                </Button>
              )}
            </div>
          ))
        ) : (
          <p className="text-gray-500 text-sm">No messages sent yet</p>
        )}
      </div>
    </Card>
  );
}
