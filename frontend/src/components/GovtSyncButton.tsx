import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Tooltip, Badge } from '@ledgr/ui';
import { RefreshCw, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import styled from 'styled-components';
import { api } from '@/api/client';
import type { ComplianceEvent } from '@/types';

const SyncContainer = styled.div`
  display: flex;
  align-items: center;
  gap: var(--ledgr-space-2);
  margin-top: var(--ledgr-space-2);
`;

const SyncMessage = styled.div`
  font-size: var(--ledgr-text-xs);
  color: var(--ledgr-color-slate-500);
  max-width: 150px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

interface GovtSyncButtonProps {
  event: ComplianceEvent;
  queryKeysToInvalidate?: string[][];
}

export function GovtSyncButton({ event, queryKeysToInvalidate = [['compliance']] }: GovtSyncButtonProps) {
  const queryClient = useQueryClient();

  const syncMutation = useMutation({
    mutationFn: () => api.post(`/compliance/events/${event.id}/sync`),
    onSuccess: () => {
      queryKeysToInvalidate.forEach(key => queryClient.invalidateQueries({ queryKey: key }));
    }
  });

  const getSyncBadge = () => {
    if (!event.govt_sync_status) return null;
    
    switch (event.govt_sync_status.toUpperCase()) {
      case 'FILED':
        return <Badge tone="success" size="sm"><CheckCircle2 style={{ width: 12, height: 12 }} />Portal: FILED</Badge>;
      case 'PENDING':
        return <Badge tone="warning" size="sm"><Clock style={{ width: 12, height: 12 }} />Portal: PENDING</Badge>;
      case 'ERROR':
        return <Badge tone="destructive" size="sm"><AlertCircle style={{ width: 12, height: 12 }} />Portal: ERROR</Badge>;
      default:
        return <Badge tone="neutral" size="sm">Portal: {event.govt_sync_status}</Badge>;
    }
  };

  return (
    <SyncContainer>
      {getSyncBadge()}
      
      <Tooltip content="Live sync with Government Portal">
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => syncMutation.mutate()} 
          loading={syncMutation.isPending}
          style={{ padding: '0 var(--ledgr-space-1)', height: '24px' }}
        >
          <RefreshCw style={{ width: 14, height: 14, color: 'var(--ledgr-color-slate-400)' }} />
        </Button>
      </Tooltip>

      {event.govt_sync_message && (
        <Tooltip content={event.govt_sync_message}>
          <SyncMessage>{event.govt_sync_message}</SyncMessage>
        </Tooltip>
      )}
    </SyncContainer>
  );
}
