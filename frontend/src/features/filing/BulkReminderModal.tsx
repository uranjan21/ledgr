import { useState } from 'react';
import styled from 'styled-components';
import { Dialog, Button, Select, Stack } from '@ledgr/ui';
import type { GSTFilingCycle, ReminderTemplate } from '@/types';

interface BulkReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  cycles: GSTFilingCycle[];
  templates: ReminderTemplate[];
  onSend: (templateId: string, customMessage: string) => void;
  isLoading?: boolean;
}

// ── Styles ────────────────────────────────────────────────────────────────────
const Label = styled.label`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  display: block;
  margin-bottom: ${({ theme }) => theme.spacing[2]};
`;

const StyledTextarea = styled.textarea`
  width: 100%;
  min-height: 96px;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
  font-size: 0.875rem;
  font-family: inherit;
  line-height: 1.5;
  resize: vertical;
  outline: none;
  box-sizing: border-box;

  &::placeholder {
    color: ${({ theme }) => theme.color.mutedForeground};
  }

  &:focus {
    border-color: ${({ theme }) => theme.color.primary};
    box-shadow: 0 0 0 2px ${({ theme }) => theme.color.primary}30;
  }
`;

const Preview = styled.div`
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: ${({ theme }) => theme.spacing[3]};
`;

const PreviewLabel = styled.p`
  font-size: 0.75rem;
  font-weight: 600;
  color: #15803d;
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
`;

const PreviewBody = styled.div`
  background: #fff;
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.foreground};
  white-space: pre-wrap;
`;

const SummaryBanner = styled.div`
  background: ${({ theme }) => theme.color.info}10;
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.info};
`;

// ── Component ─────────────────────────────────────────────────────────────────
export function BulkReminderModal({
  isOpen,
  onClose,
  cycles,
  templates,
  onSend,
  isLoading = false,
}: BulkReminderModalProps) {
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [customMessage, setCustomMessage] = useState('');

  const template = templates.find(t => t.id === selectedTemplate);
  const preview = template && cycles[0]
    ? template.body_template
        .replace('{client_name}', cycles[0]?.client_name || 'Client Name')
        .replace('{period}',      cycles[0]?.period      || 'Jan 2026')
        .replace('{frequency}',   cycles[0]?.frequency   || 'Monthly')
        .replace('{return_type}', cycles[0]?.return_type || 'GST Return')
    : '';

  const handleSend = () => {
    onSend(selectedTemplate, customMessage);
    setSelectedTemplate('');
    setCustomMessage('');
  };

  return (
    <Dialog open={isOpen} onClose={onClose} title="Send Bulk Reminders" size="lg">
      <Stack gap="md">
        <div>
          <Label>Select Template</Label>
          <Select
            value={selectedTemplate}
            onChange={setSelectedTemplate}
            placeholder="Choose a template…"
            options={templates.map(t => ({ value: t.id, label: `${t.name} (${t.channel})` }))}
          />
        </div>

        <div>
          <Label>Or Customize Message</Label>
          <StyledTextarea
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            placeholder="Leave empty to use template. Supports {client_name}, {period}, {frequency}, {return_type}"
          />
        </div>

        {preview && (
          <Preview>
            <PreviewLabel>Preview (WhatsApp)</PreviewLabel>
            <PreviewBody>{preview}</PreviewBody>
          </Preview>
        )}

        <SummaryBanner>
          Will send to <strong>{cycles.length}</strong> {cycles.length === 1 ? 'client' : 'clients'}
        </SummaryBanner>

        <Stack direction="row" gap="sm" justify="flex-end">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button
            onClick={handleSend}
            disabled={(!selectedTemplate && !customMessage) || isLoading}
            loading={isLoading}
          >
            Send to {cycles.length} Clients
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  );
}
