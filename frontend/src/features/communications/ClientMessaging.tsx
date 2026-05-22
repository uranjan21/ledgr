/**
 * ClientMessaging — draft, review, and log client communications.
 * Can be embedded in the ClientDetailPage or used standalone.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Mail, MessageSquare, Smartphone, Sparkles, Send, Edit2,
  CheckCircle2, Plus, Copy, Check,
} from 'lucide-react';

interface ClientMessage {
  id: string; client_id: string; client_name: string | null;
  channel: string; trigger: string; subject: string | null; body: string;
  status: string; sent_at: string | null; ai_generated: boolean;
  context_note: string | null; created_at: string;
}

const TRIGGERS = [
  { value: 'work_done',         label: '✅ Work Completed',       desc: 'Notify client their filing/work is done' },
  { value: 'payment_reminder',  label: '💳 Payment Reminder',     desc: 'Chase outstanding invoice or fees' },
  { value: 'doc_request',       label: '📎 Document Request',     desc: 'Ask client to share required documents' },
  { value: 'custom',            label: '✉️ Custom Message',       desc: 'Write your own message' },
];
const CHANNELS = [
  { value: 'email',    label: 'Email',    icon: Mail },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { value: 'sms',      label: 'SMS',      icon: Smartphone },
];
const CHANNEL_COLORS: Record<string, string> = {
  email: 'bg-blue-100 text-blue-700', whatsapp: 'bg-green-100 text-green-700', sms: 'bg-purple-100 text-purple-700',
};
const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600', sent: 'bg-green-100 text-green-700',
};

// ── Single message card ───────────────────────────────────────────────────────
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
  const Ch = CHANNELS.find(c => c.value === msg.channel)?.icon || Mail;
  const triggerLabel = TRIGGERS.find(t => t.value === msg.trigger)?.label || msg.trigger;

  return (
    <div className="border border-border rounded-xl p-4 space-y-3 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${CHANNEL_COLORS[msg.channel]}`}>
            <Ch className="h-3 w-3" /> {msg.channel.charAt(0).toUpperCase() + msg.channel.slice(1)}
          </span>
          <span className="text-xs text-muted-foreground">{triggerLabel}</span>
          {msg.ai_generated && (
            <span className="flex items-center gap-1 text-xs text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">
              <Sparkles className="h-2.5 w-2.5" /> AI Draft
            </span>
          )}
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_COLORS[msg.status]}`}>
          {msg.status === 'sent' ? <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Sent</span> : 'Draft'}
        </span>
      </div>

      {msg.subject && (
        <p className="text-sm font-semibold text-foreground">{msg.subject}</p>
      )}

      <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed line-clamp-4">
        {msg.body}
      </p>

      {msg.context_note && (
        <p className="text-xs text-muted-foreground italic bg-muted/40 px-2 py-1 rounded">
          Context: {msg.context_note}
        </p>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {new Date(msg.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          {msg.sent_at && ` · Sent ${new Date(msg.sent_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`}
        </span>
        <div className="flex gap-1.5">
          <button onClick={copy} className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-border hover:bg-accent transition-colors">
            {copied ? <><Check className="h-3 w-3 text-success" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
          </button>
          {msg.status === 'draft' && (
            <>
              <button onClick={() => onEdit(msg)} className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-border hover:bg-accent transition-colors">
                <Edit2 className="h-3 w-3" /> Edit
              </button>
              <button
                onClick={() => onMarkSent(msg.id)}
                className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                <Send className="h-3 w-3" /> Mark Sent
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Compose / Edit dialog ─────────────────────────────────────────────────────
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

  const handleAIDraft = () => {
    setDrafting(true);
    aiDraft.mutate();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            {isEdit ? 'Edit Message' : `New Message — ${clientName}`}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {!isEdit && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Channel</Label>
                <Select value={channel} onValueChange={v => v && setChannel(v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CHANNELS.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Message Type</Label>
                <Select value={trigger} onValueChange={v => v && setTrigger(v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TRIGGERS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {!isEdit && (
            <div className="space-y-1.5">
              <Label className="text-xs">Context for AI (optional)</Label>
              <Input
                value={context}
                onChange={e => setContext(e.target.value)}
                placeholder="e.g. GSTR-3B for April filed, tax ₹12,400 paid · or: Invoice #INV-2026-003 ₹17,700 due"
                className="text-sm h-9"
              />
            </div>
          )}

          {channel === 'email' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Subject</Label>
              <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Email subject" className="text-sm h-9" />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Message Body</Label>
              {!isEdit && (
                <button
                  type="button"
                  onClick={handleAIDraft}
                  disabled={drafting || aiDraft.isPending}
                  className="flex items-center gap-1 text-xs text-primary hover:underline disabled:opacity-50"
                >
                  <Sparkles className={`h-3 w-3 ${drafting ? 'animate-spin' : ''}`} />
                  {drafting ? 'AI drafting…' : 'AI Draft'}
                </button>
              )}
            </div>
            <Textarea
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Write your message here, or click AI Draft to generate one…"
              className="min-h-36 text-sm"
            />
            <p className="text-xs text-muted-foreground">
              {channel === 'whatsapp' && `${body.length} chars`}
              {channel === 'sms' && `${body.length}/160 chars`}
            </p>
          </div>

          {/* Live preview */}
          {body.trim() && (
            <div className="space-y-1.5">
              <Label className="text-xs flex items-center gap-1 text-muted-foreground">
                Preview
                {channel === 'email' && <span className="bg-blue-100 text-blue-700 px-1.5 rounded text-[10px]">Email</span>}
                {channel === 'whatsapp' && <span className="bg-green-100 text-green-700 px-1.5 rounded text-[10px]">WhatsApp</span>}
                {channel === 'sms' && <span className="bg-purple-100 text-purple-700 px-1.5 rounded text-[10px]">SMS</span>}
              </Label>
              <div className={`rounded-xl p-3 text-sm ${channel === 'email' ? 'bg-blue-50 border border-blue-200' : channel === 'whatsapp' ? 'bg-[#dcf8c6] border border-green-200' : 'bg-gray-100 border border-gray-300'}`}>
                {channel === 'email' && subject && (
                  <p className="font-semibold text-foreground mb-2 text-xs">Subject: {subject}</p>
                )}
                <p className="whitespace-pre-wrap text-sm text-foreground leading-relaxed">{body}</p>
                <p className="text-right text-[10px] text-muted-foreground mt-1">
                  {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  {channel === 'sms' && <span className={`ml-2 font-medium ${body.length > 160 ? 'text-destructive' : 'text-muted-foreground'}`}>{body.length}/160</span>}
                </p>
              </div>
            </div>
          )}

          <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-700">
            ⚠️ This message is saved as a draft. Mark it as "Sent" after you actually send it via email/WhatsApp/SMS to track the communication.
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" onClick={() => saveDraft.mutate()} disabled={!body.trim() || saveDraft.isPending}>
              {saveDraft.isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Save Draft'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main exported component ───────────────────────────────────────────────────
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {drafts.length > 0 && (
            <Badge variant="outline" className="text-xs border-warning text-warning">{drafts.length} draft{drafts.length !== 1 ? 's' : ''}</Badge>
          )}
          {sent.length > 0 && (
            <Badge variant="outline" className="text-xs border-success text-success">{sent.length} sent</Badge>
          )}
        </div>
        <Button size="sm" onClick={() => setComposing(true)} className="h-8 text-xs">
          <Plus className="h-3.5 w-3.5 mr-1" /> New Message
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading messages…</p>
      ) : messages.length === 0 ? (
        <div className="text-center py-8 border border-dashed border-border rounded-xl">
          <Mail className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No messages yet.</p>
          <p className="text-xs text-muted-foreground">Create a draft to notify or remind this client.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.length > 0 && (
            <>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Drafts</p>
              {drafts.map(m => (
                <MessageCard key={m.id} msg={m} onMarkSent={id => markSent.mutate(id)} onEdit={setEditMsg} />
              ))}
            </>
          )}
          {sent.length > 0 && (
            <>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mt-4">Sent</p>
              {sent.map(m => (
                <MessageCard key={m.id} msg={m} onMarkSent={id => markSent.mutate(id)} onEdit={setEditMsg} />
              ))}
            </>
          )}
        </div>
      )}

      {(composing || editMsg) && (
        <ComposeDialog
          clientId={clientId}
          clientName={clientName}
          editMsg={editMsg}
          onClose={() => { setComposing(false); setEditMsg(null); }}
        />
      )}
    </div>
  );
}
