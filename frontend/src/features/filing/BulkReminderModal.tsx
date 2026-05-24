import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { GSTFilingCycle, ReminderTemplate } from '@/types';

interface BulkReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  cycles: GSTFilingCycle[];
  templates: ReminderTemplate[];
  onSend: (templateId: string, customMessage: string) => void;
  isLoading?: boolean;
}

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
        .replace('{period}', cycles[0]?.period || 'Jan 2026')
        .replace('{frequency}', cycles[0]?.frequency || 'Monthly')
        .replace('{return_type}', cycles[0]?.return_type || 'GST Return')
    : '';

  const handleSend = () => {
    onSend(selectedTemplate, customMessage);
    setSelectedTemplate('');
    setCustomMessage('');
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Send Bulk Reminders</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Template Selection */}
          <div>
            <label className="text-sm font-semibold block mb-2">Select Template</label>
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a template..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} ({t.channel})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Custom Message Override */}
          <div>
            <label className="text-sm font-semibold block mb-2">Or Customize Message</label>
            <Textarea
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Leave empty to use template. Supports {client_name}, {period}, {frequency}, {return_type}"
              className="min-h-24"
            />
          </div>

          {/* Preview */}
          {preview && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-xs text-green-700 font-semibold mb-2">Preview (WhatsApp)</p>
              <div className="bg-white rounded p-3 text-sm text-gray-800 whitespace-pre-wrap">
                {preview}
              </div>
            </div>
          )}

          {/* Summary */}
          <div className="bg-blue-50 p-3 rounded">
            <p className="text-sm text-blue-700">
              Will send to <strong>{cycles.length}</strong> {cycles.length === 1 ? 'client' : 'clients'}
            </p>
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-end">
            <Button variant="outline" onClick={onClose} disabled={isLoading}>Cancel</Button>
            <Button
              onClick={handleSend}
              disabled={!selectedTemplate && !customMessage || isLoading}
              loading={isLoading}
            >
              Send to {cycles.length} Clients
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
