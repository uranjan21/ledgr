import { useState, useRef, useEffect, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '@/api/client';
import { useAuth } from '@/lib/auth';
import { Input } from '@/components/ui/input';
import {
  X, Send, Sparkles, User as UserIcon, Paperclip,
  GripVertical, Copy, Check, Edit2, RotateCcw,
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'Which clients have GST due this week?',
  'What is the late fee for GSTR-3B?',
  'Summarize pending work for all clients',
  "Draft a reminder for clients who haven't sent documents",
  'What is Section 234E of Income Tax Act?',
];

const MIN_WIDTH = 320;
const MAX_WIDTH = 760;
const DEFAULT_WIDTH = 420;

let msgCounter = 0;
const nextId = () => `msg_${++msgCounter}`;

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground transition-all px-1.5 py-0.5 rounded bg-background/60 backdrop-blur-sm border border-border/50"
    >
      {copied ? <><Check className="h-2.5 w-2.5 text-success" /> Copied</> : <><Copy className="h-2.5 w-2.5" /> Copy</>}
    </button>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────────
function MessageBubble({
  msg, onEdit, onRestore, isLast,
}: {
  msg: Message;
  onEdit: (msg: Message) => void;
  onRestore: (msgId: string) => void;
  isLast: boolean;
}) {
  const [showActions, setShowActions] = useState(false);
  const isUser = msg.role === 'user';

  return (
    <div
      className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'} group`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {!isUser && (
        <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
        </div>
      )}

      <div className="max-w-[88%] space-y-1">
        {/* Message content — fully selectable */}
        <div className={`rounded-2xl px-3 py-2 text-sm select-text ${
          isUser
            ? 'bg-primary text-primary-foreground rounded-br-sm'
            : 'bg-muted rounded-bl-sm'
        }`}>
          {isUser ? (
            <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
          ) : (
            <div className="prose prose-sm max-w-none prose-p:my-1 prose-headings:my-1.5 prose-li:my-0.5 prose-ul:my-1 prose-ol:my-1 prose-code:bg-muted prose-code:px-1 prose-code:rounded prose-pre:bg-muted/80 prose-pre:p-3 prose-pre:rounded-lg prose-table:text-xs">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
            </div>
          )}
        </div>

        {/* Action bar — shows on hover */}
        {showActions && (
          <div className={`flex items-center gap-1 ${isUser ? 'justify-end' : 'justify-start'}`}>
            <CopyBtn text={msg.content} />
            {isUser && (
              <button
                onClick={() => onEdit(msg)}
                className="flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded bg-background/60 border border-border/50"
              >
                <Edit2 className="h-2.5 w-2.5" /> Edit
              </button>
            )}
            {!isLast && (
              <button
                onClick={() => onRestore(msg.id)}
                className="flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-warning px-1.5 py-0.5 rounded bg-background/60 border border-border/50"
                title="Restore conversation to this point"
              >
                <RotateCcw className="h-2.5 w-2.5" /> Restore
              </button>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5">
          <UserIcon className="h-3.5 w-3.5 text-primary-foreground" />
        </div>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { role, name } = useAuth();
  const [messages, setMessages] = useState<Message[]>([{
    id: nextId(),
    role: 'assistant',
    content: `Hello **${name || 'there'}**! 👋 I'm your Ledgr AI assistant.\n\nI can help you with:\n- **Practice queries** — clients, deadlines, tasks, backlog\n- **Tax & compliance law** — GST Act, IT Act, Companies Act\n- **FAQ** — late fees, TDS consequences, advance tax\n- **Drafting** — client reminders, summaries\n\nTip: hover any message to **copy** it, **edit** your question, or **restore** to an earlier point.\n\nWhat would you like to know?`,
  }]);
  const [input, setInput] = useState('');
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Resizable panel
  const [panelWidth, setPanelWidth] = useState(() => {
    const s = localStorage.getItem('assistant-panel-width');
    return s ? parseInt(s, 10) : DEFAULT_WIDTH;
  });
  const isResizing = useRef(false);

  const startResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startW = panelWidth;
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startW + (startX - ev.clientX)));
      setPanelWidth(w);
    };
    const onUp = () => {
      isResizing.current = false;
      localStorage.setItem('assistant-panel-width', String(panelWidth));
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [panelWidth]);

  // Build API history from current messages (exclude first welcome message)
  const buildHistory = (msgs: Message[]) =>
    msgs.slice(1).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

  const chat = useMutation({
    mutationFn: ({ message, history }: { message: string; history: Array<{ role: string; content: string }> }) =>
      api.post<{ response: string }>('/ai/chat', { message, history }),
    onSuccess: (data) => {
      setMessages(prev => [...prev, { id: nextId(), role: 'assistant', content: data.response }]);
    },
    onError: () => {
      setMessages(prev => [...prev, { id: nextId(), role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }]);
    },
  });

  const sendMessage = (text: string, historyOverride?: Message[]) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const history = buildHistory(historyOverride ?? messages);
    setMessages(prev => [...(historyOverride ?? prev), { id: nextId(), role: 'user', content: trimmed }]);
    setInput('');
    chat.mutate({ message: trimmed, history });
  };

  // Edit a user message — removes everything after it and re-sends
  const handleEdit = (msg: Message) => {
    setEditingMsg(msg);
    setEditText(msg.content);
  };
  const submitEdit = () => {
    if (!editingMsg || !editText.trim()) return;
    const idx = messages.findIndex(m => m.id === editingMsg.id);
    const truncated = messages.slice(0, idx); // remove from edited message onwards
    setEditingMsg(null);
    setEditText('');
    sendMessage(editText, truncated);
  };

  // Restore checkpoint — truncate to just before that message
  const handleRestore = (msgId: string) => {
    const idx = messages.findIndex(m => m.id === msgId);
    if (idx <= 0) return;
    setMessages(prev => prev.slice(0, idx));
  };

  const uploadAndOrganize = useMutation({
    mutationFn: async (file: File) => {
      const guessMsg = `A user uploaded "${file.name}". Suggest which client folder it belongs to based on the filename. Reply with just the client name or "Unknown".`;
      const res = await api.post<{ response: string }>('/ai/chat', { message: guessMsg, history: [] });
      return { filename: file.name, suggestion: res.response };
    },
    onSuccess: (data) => {
      setMessages(prev => [...prev, {
        id: nextId(), role: 'assistant',
        content: `📎 **${data.filename}** uploaded.\n\n${data.suggestion}\n\n*Go to the Documents page to assign to a client and run AI analysis.*`,
      }]);
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, chat.isPending]);

  const panelStyle = typeof window !== 'undefined' && window.innerWidth >= 640
    ? { width: `${panelWidth}px` } : {};

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-start justify-end pointer-events-none">
      <div className="pointer-events-auto w-full h-full sm:h-screen bg-card border-l border-border shadow-2xl flex flex-col relative" style={panelStyle}>

        {/* Resize handle */}
        <div
          onMouseDown={startResize}
          className="hidden sm:flex absolute left-0 top-0 bottom-0 w-1 cursor-col-resize group items-center justify-center z-10 hover:bg-primary/20 transition-colors"
        >
          <GripVertical className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary/60" />
        </div>

        {/* Header */}
        <div className="brand-panel px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-[#0c372e] flex items-center justify-center">
              <Sparkles className="h-3.5 w-3.5 text-[#e0c781]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">AI Assistant</h2>
              <p className="text-[10px] text-[#c5d3cd] capitalize">{role} mode · Ledgr</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMessages(prev => prev.slice(0, 1))}
              title="Clear conversation"
              className="text-[#c5d3cd] hover:text-white p-1 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button onClick={onClose} className="text-[#c5d3cd] hover:text-white p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              onEdit={handleEdit}
              onRestore={handleRestore}
              isLast={i === messages.length - 1}
            />
          ))}

          {chat.isPending && (
            <div className="flex gap-2 justify-start">
              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
              </div>
              <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-2.5 flex items-center gap-1">
                {[0, 150, 300].map(d => (
                  <span key={d} className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            </div>
          )}

          {/* Suggestion chips — only on first message */}
          {messages.length === 1 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {SUGGESTIONS.map(s => (
                <button key={s} onClick={() => sendMessage(s)}
                  className="text-xs bg-background border border-border rounded-full px-3 py-1.5 text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Edit mode banner */}
        {editingMsg && (
          <div className="px-3 py-2 bg-warning/10 border-t border-warning/30 shrink-0">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-warning flex items-center gap-1">
                <Edit2 className="h-3 w-3" /> Editing your message — everything after will be replaced
              </span>
              <button onClick={() => setEditingMsg(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <Input
                value={editText}
                onChange={e => setEditText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitEdit(); } }}
                className="text-sm h-8"
                autoFocus
              />
              <button
                onClick={submitEdit}
                disabled={!editText.trim() || chat.isPending}
                className="shrink-0 px-3 h-8 rounded-lg bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50"
              >
                Resend
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-3 border-t border-border space-y-2 shrink-0">
          <p className="text-[10px] text-muted-foreground italic px-1">
            Hover messages to copy, edit, or restore checkpoints. Responses are advisory.
          </p>
          <div className="flex gap-2 items-end">
            <input ref={fileRef} type="file" className="hidden"
              onChange={e => { if (e.target.files?.[0]) uploadAndOrganize.mutate(e.target.files[0]); }} />
            <button
              onClick={() => fileRef.current?.click()}
              className="shrink-0 text-muted-foreground hover:text-primary p-2 rounded-lg hover:bg-accent transition-colors"
              title="Attach document"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <div className="flex-1 relative">
              <Input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
                placeholder="Ask anything about your practice…"
                disabled={chat.isPending}
                className="pr-10 rounded-xl"
              />
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || chat.isPending}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-primary disabled:text-muted-foreground/30 hover:text-primary/80 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
