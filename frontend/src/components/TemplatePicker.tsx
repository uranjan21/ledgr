/**
 * TemplatePicker — pick a saved professional template instead of writing (or
 * AI-drafting) routine client messages from scratch. Zero AI cost.
 *
 * Two modes:
 *  - raw (default): returns the template body WITH {placeholders} intact — use
 *    when the backend fills them per-client (e.g. bulk reminders).
 *  - render: pass `renderFor` ids and the picker calls the backend render
 *    endpoint to return ready-to-send text with placeholders filled.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Select, toast } from '@ledgr/ui';
import { api } from '@/api/client';

interface Template {
  id: string;
  name: string;
  category: string;
  channel: string;
  body_template: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  doc_request: 'Document request',
  doc_followup: 'Follow-up',
  doc_final: 'Final notice',
  filing_done: 'Filing done',
  payment_due: 'Payment due',
  payment_overdue: 'Payment overdue',
  onboarding: 'Onboarding',
  greeting: 'Greeting',
  general: 'General',
};

export function TemplatePicker({
  category,
  renderFor,
  onPick,
  placeholder = 'Use a template…',
}: {
  category?: string;
  renderFor?: { clientId?: string; cycleId?: string; invoiceId?: string };
  onPick: (text: string) => void;
  placeholder?: string;
}) {
  const [busy, setBusy] = useState(false);
  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ['reminder-templates', category ?? 'all'],
    queryFn: () => api.get(`/reminder-templates${category ? `?category=${category}` : ''}`),
  });

  const options = templates.map(t => ({
    value: t.id,
    label: `${CATEGORY_LABEL[t.category] ?? t.category} · ${t.name}`,
  }));

  const handlePick = async (id: string) => {
    const tpl = templates.find(t => t.id === id);
    if (!tpl) return;
    if (!renderFor) {
      onPick(tpl.body_template);
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ text: string }>(`/reminder-templates/${id}/render`, {
        client_id: renderFor.clientId,
        cycle_id: renderFor.cycleId,
        invoice_id: renderFor.invoiceId,
      });
      onPick(res.text);
    } catch {
      toast.error('Could not load template');
      onPick(tpl.body_template); // fall back to raw body
    } finally {
      setBusy(false);
    }
  };

  return (
    <Select
      value=""
      onChange={handlePick}
      options={options}
      placeholder={busy ? 'Loading…' : placeholder}
      size="sm"
      disabled={busy || options.length === 0}
    />
  );
}
