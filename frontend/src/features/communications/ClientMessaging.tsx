/**
 * ClientMessaging — fully migrated to @ledgr/ui.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled, { css } from 'styled-components';
import { Button, Input, Label, Textarea, Dialog, Select, Badge, EmptyState, Stack } from '@ledgr/ui';
import {
  Mail, MessageSquare, Smartphone, Sparkles, Send, Edit2,
  CheckCircle2, Plus, Copy, Check,
} from 'lucide-react';
import { api } from '@/api/client';

interface ClientMessage {
  id: string; client_id: string; client_name: string | null;
  channel: string; trigger: string; subject: string | null; body: string;
  status: string; sent_at: string | null; ai_generated: boolean;
  context_note: string | null; created_at: string;
}

const TRIGGERS = [
  { value: 'work_done',         label: 'Work Completed' },
  { value: 'payment_reminder',  label: 'Payment Reminder' },
  { value: 'doc_request',       label: 'Document Request' },
  { value: 'custom',            label: 'Custom Message' },
];

const CHANNELS = [
  { value: 'email',    label: 'Email',    Icon: Mail },
  { value: 'whatsapp', label: 'WhatsApp', Icon: MessageSquare },
  { value: 'sms',      label: 'SMS',      Icon: Smartphone },
];

const CHANNEL_TONE: Record<string, 'info' | 'success' | 'primary'> = {
  email: 'info', whatsapp: 'success', sms: 'primary',
};

/* ── Styled ─────────────────────────────────────────────────────────── */

const MsgCard = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
  transition: box-shadow ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { box-shadow: ${({ theme }) => theme.shadow.xs}; }
`;

const MsgBody = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: pre-wrap;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const ContextNote = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-style: italic;
  color: ${({ theme }) => theme.color.mutedForeground};
  background: ${({ theme }) => theme.color.muted + '60'};
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
`;

const SmallBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: transparent;
  color: ${({ theme }) => theme.color.foreground};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 12px; height: 12px; }
  & .check { color: ${({ theme }) => theme.color.success}; }
`;

const PrimaryBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.primaryHover}; }
  & svg { width: 12px; height: 12px; }
`;

const PreviewBox = styled.div<{ $channel: string }>`
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  ${({ theme, $channel }) => $channel === 'email' ? css`
    background: ${theme.color.info + '0F'};
    border: 1px solid ${theme.color.info + '33'};
  ` : $channel === 'whatsapp' ? css`
    background: #dcf8c6;
    border: 1px solid #b6e092;
  ` : css`
    background: ${theme.color.muted};
    border: 1px solid ${theme.color.border};
  `}

  & .subject { font-weight: 600; margin: 0 0 8px; font-size: 12px; }
  & .body { white-space: pre-wrap; line-height: 1.6; margin: 0; }
  & .time { text-align: right; font-size: 10px; margin: 4px 0 0; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const WarnNote = styled.div`
  background: ${({ theme }) => theme.color.warning + '15'};
  border: 1px solid ${({ theme }) => theme.color.warning + '40'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.warning};
`;

const SectionHeading = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── MessageCard ────────────────────────────────────────────────────── */

function MessageCard({ msg, onMarkSent, onEdit }: {
  msg: ClientMessage;
  onMarkSent: (id: string) => void;
  onEdit: (msg: ClientMessage) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const text = msg.channel === 'email' && msg.subject ? `${msg.subject}\n\n${msg.body}` : msg.body;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const Ch = CHANNELS.find(c => c.value === msg.channel)?.Icon || Mail;
  const triggerLabel = TRIGGERS.find(t => t.value === msg.trigger)?.label || msg.trigger;

  return (
    <MsgCard>
      <Stack direction="row" justify="between" align="start" gap={2}>
        <Stack direction="row" align="center" gap={2} wrap>
          <Badge tone={CHANNEL_TONE[msg.channel] ?? 'neutral'} size="sm">
            <Ch style={{ width: 12, height: 12 }} />
            {msg.channel.charAt(0).toUpperCase() + msg.channel.slice(1)}
          </Badge>
          <span style={{ fontSize: 12, color: 'var(--ledgr-muted, #6b7280)' }}>{triggerLabel}</span>
          {msg.ai_generated && (
            <Badge tone="primary" size="sm">
              <Sparkles style={{ width: 10, height: 10 }} />AI Draft
            </Badge>
          )}
        </Stack>
        <Badge tone={msg.status === 'sent' ? 'success' : 'neutral'} size="sm">
          {msg.status === 'sent' ? <><CheckCircle2 style={{ width: 12, height: 12 }} />Sent</> : 'Draft'}
        </Badge>
      </Stack>

      {msg.subject && <strong style={{ fontSize: 14 }}>{msg.subject}</strong>}

      <MsgBody>{msg.body}</MsgBody>

      {msg.context_note && <ContextNote>Context: {msg.context_note}</ContextNote>}

      <Stack direction="row" justify="between" align="center">
        <span style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>
          {new Date(msg.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          {msg.sent_at && ` · Sent ${new Date(msg.sent_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
        </span>
        <Stack direction="row" gap={1}>
          <SmallBtn type="button" onClick={copy}>
            {copied ? <><Check className="check" />Copied</> : <><Copy />Copy</>}
          </SmallBtn>
          {msg.status === 'draft' && (
            <>
              <SmallBtn type="button" onClick={() => onEdit(msg)}><Edit2 />Edit</SmallBtn>
              <PrimaryBtn type="button" onClick={() => onMarkSent(msg.id)}><Send />Mark Sent</PrimaryBtn>
            </>
          )}
        </Stack>
      </Stack>
    </MsgCard>
  );
}

/* ── ComposeDialog ──────────────────────────────────────────────────── */

interface ComposeDialogProps {
  clientId: string;
  clientName: string;
  editMsg?: ClientMessage | null;
  onClose: () => void;
}

function ComposeDialog({ clientId, clientName, editMsg, onClose }: ComposeDialogProps) {
  const qc = useQueryClient();
  const isEdit = !!editMsg;

  const [channel, setChannel] = useState(editMsg?.channel || 'email');
  const [trigger, setTrigger] = useState(editMsg?.trigger || 'work_done');
  const [subject, setSubject] = useState(editMsg?.subject || '');
  const [body, setBody] = useState(editMsg?.body || '');
  const [context, setContext] = useState(editMsg?.context_note || '');
  const [drafting, setDrafting] = useState(false);

  const saveDraft = useMutation({
    mutationFn: () => isEdit
      ? api.patch(`/messages/${editMsg!.id}`, { subject, body })
      : api.post('/messages', { client_id: clientId, channel, trigger, subject, body, context_note: context }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['messages', clientId] }); onClose(); },
  });

  const aiDraft = useMutation({
    mutationFn: () => api.post<ClientMessage>('/messages/draft', { client_id: clientId, trigger, channel, context }),
    onSuccess: (data) => {
      setSubject(data.subject || '');
      setBody(data.body);
      setDrafting(false);
      qc.invalidateQueries({ queryKey: ['messages', clientId] });
    },
    onError: () => setDrafting(false),
  });

  const handleAIDraft = () => { setDrafting(true); aiDraft.mutate(); };

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><Mail style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />{isEdit ? 'Edit Message' : `New Message — ${clientName}`}</Stack>}
      size="lg"
    >
      <Stack gap={4}>
        {!isEdit && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Channel</Label>
              <Select
                value={channel}
                onChange={setChannel}
                options={CHANNELS.map(c => ({ value: c.value, label: c.label }))}
              />
            </Stack>
            <Stack gap={1}>
              <Label style={{ fontSize: 11 }}>Message Type</Label>
              <Select
                value={trigger}
                onChange={setTrigger}
                options={TRIGGERS}
              />
            </Stack>
          </div>
        )}

        {!isEdit && (
          <Stack gap={1}>
            <Label style={{ fontSize: 11 }}>Context for AI (optional)</Label>
            <Input
              value={context}
              onChange={e => setContext(e.target.value)}
              placeholder="e.g. GSTR-3B for April filed, tax ₹12,400 paid · or: Invoice #INV-2026-003 ₹17,700 due"
            />
          </Stack>
        )}

        {channel === 'email' && (
          <Stack gap={1}>
            <Label style={{ fontSize: 11 }}>Subject</Label>
            <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Email subject" />
          </Stack>
        )}

        <Stack gap={1}>
          <Stack direction="row" justify="between" align="center">
            <Label style={{ fontSize: 11 }}>Message Body</Label>
            {!isEdit && (
              <button
                type="button"
                onClick={handleAIDraft}
                disabled={drafting || aiDraft.isPending}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  fontSize: 12, color: 'var(--ledgr-primary)',
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  textDecoration: drafting || aiDraft.isPending ? 'none' : 'none',
                  opacity: drafting || aiDraft.isPending ? 0.5 : 1,
                }}
              >
                <Sparkles style={{ width: 12, height: 12, animation: drafting ? 'ledgr-spin 0.6s linear infinite' : 'none' }} />
                {drafting ? 'AI drafting…' : 'AI Draft'}
              </button>
            )}
          </Stack>
          <Textarea
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Write your message here, or click AI Draft to generate one…"
            rows={6}
          />
          {(channel === 'whatsapp' || channel === 'sms') && (
            <p style={{ margin: 0, fontSize: 11, color: channel === 'sms' && body.length > 160 ? 'var(--ledgr-destructive)' : 'var(--ledgr-muted)' }}>
              {channel === 'whatsapp' && `${body.length} chars`}
              {channel === 'sms' && `${body.length}/160 chars`}
            </p>
          )}
        </Stack>

        {body.trim() && (
          <Stack gap={1}>
            <Stack direction="row" align="center" gap={1}>
              <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Preview</Label>
              <Badge tone={CHANNEL_TONE[channel] ?? 'neutral'} size="sm">
                {channel === 'email' ? 'Email' : channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}
              </Badge>
            </Stack>
            <PreviewBox $channel={channel}>
              {channel === 'email' && subject && <p className="subject">Subject: {subject}</p>}
              <p className="body">{body}</p>
              <p className="time">{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
            </PreviewBox>
          </Stack>
        )}

        <WarnNote>
          ⚠️ This message is saved as a draft. Mark it as "Sent" after you actually send it via email/WhatsApp/SMS to track the communication.
        </WarnNote>

        <Stack direction="row" justify="end" gap={2}>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" loading={saveDraft.isPending} disabled={!body.trim()} onClick={() => saveDraft.mutate()}>
            {isEdit ? 'Save Changes' : 'Save Draft'}
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  );
}

/* ── Main exported ──────────────────────────────────────────────────── */

export function ClientMessaging({ clientId, clientName }: { clientId: string; clientName: string }) {
  const qc = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [editMsg, setEditMsg] = useState<ClientMessage | null>(null);

  const { data: messages = [], isLoading } = useQuery<ClientMessage[]>({
    queryKey: ['messages', clientId],
    queryFn: () => api.get(`/messages?client_id=${clientId}`),
  });

  const markSent = useMutation({
    mutationFn: (id: string) => api.patch(`/messages/${id}`, { status: 'sent' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messages', clientId] }),
  });

  const drafts = messages.filter(m => m.status === 'draft');
  const sent = messages.filter(m => m.status === 'sent');

  return (
    <Stack gap={4}>
      <Stack direction="row" justify="between" align="center">
        <Stack direction="row" align="center" gap={2}>
          {drafts.length > 0 && <Badge tone="warning" outline size="sm">{drafts.length} draft{drafts.length !== 1 ? 's' : ''}</Badge>}
          {sent.length > 0 && <Badge tone="success" outline size="sm">{sent.length} sent</Badge>}
        </Stack>
        <Button size="sm" startIcon={<Plus />} onClick={() => setComposing(true)}>New Message</Button>
      </Stack>

      {isLoading ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ledgr-muted)' }}>Loading messages…</p>
      ) : messages.length === 0 ? (
        <EmptyState
          icon={<Mail />}
          title="No messages yet"
          description="Create a draft to notify or remind this client."
        />
      ) : (
        <Stack gap={3}>
          {drafts.length > 0 && (
            <>
              <SectionHeading>Drafts</SectionHeading>
              {drafts.map(m => (
                <MessageCard key={m.id} msg={m} onMarkSent={id => markSent.mutate(id)} onEdit={setEditMsg} />
              ))}
            </>
          )}
          {sent.length > 0 && (
            <>
              <SectionHeading style={{ marginTop: 16 }}>Sent</SectionHeading>
              {sent.map(m => (
                <MessageCard key={m.id} msg={m} onMarkSent={id => markSent.mutate(id)} onEdit={setEditMsg} />
              ))}
            </>
          )}
        </Stack>
      )}

      {(composing || editMsg) && (
        <ComposeDialog
          clientId={clientId}
          clientName={clientName}
          editMsg={editMsg}
          onClose={() => { setComposing(false); setEditMsg(null); }}
        />
      )}
    </Stack>
  );
}
