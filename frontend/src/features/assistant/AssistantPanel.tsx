import { useState, useRef, useEffect, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '@/api/client';
import { useAuth } from '@/lib/auth';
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

const MIN_WIDTH = 340;
const MAX_WIDTH = 800;
const DEFAULT_WIDTH = 460;

let msgCounter = 0;
const nextId = () => `msg_${++msgCounter}`;

// ── Markdown components — ChatGPT/Claude style ────────────────────────────────
const mdComponents: React.ComponentProps<typeof ReactMarkdown>['components'] = {
  // Tables
  table: ({ children }) => (
    <div className="overflow-x-auto my-4 rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead>{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => (
    <tr className="border-b border-border last:border-0 even:bg-muted/30">{children}</tr>
  ),
  th: ({ children }) => (
    <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide bg-muted text-muted-foreground border-r border-border last:border-r-0">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-4 py-2.5 text-sm border-r border-border last:border-r-0">{children}</td>
  ),
  // Headings
  h1: ({ children }) => (
    <h1 className="text-xl font-bold mt-5 mb-2 pb-1.5 border-b border-border">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-lg font-bold mt-4 mb-2">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-base font-semibold mt-3 mb-1.5">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-sm font-semibold mt-2 mb-1">{children}</h4>
  ),
  // Paragraphs & text
  p: ({ children }) => (
    <p className="my-2 leading-[1.75] text-foreground/90">{children}</p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  // Lists
  ul: ({ children }) => (
    <ul className="my-2.5 pl-5 space-y-1 list-disc marker:text-primary/60">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2.5 pl-5 space-y-1 list-decimal marker:text-primary/60">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="leading-relaxed text-foreground/90">{children}</li>
  ),
  // Code
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  code: ({ inline, children, ...props }: any) =>
    inline ? (
      <code className="bg-primary/8 text-primary border border-primary/15 px-1.5 py-0.5 rounded text-[0.82em] font-mono" {...props}>
        {children}
      </code>
    ) : (
      <code className="font-mono text-[0.82em]" {...props}>{children}</code>
    ),
  pre: ({ children }) => (
    <pre className="bg-[#0d1117] text-[#e6edf3] rounded-xl p-4 my-3.5 overflow-x-auto text-[0.82em] font-mono leading-relaxed border border-[#30363d]">
      {children}
    </pre>
  ),
  // Blockquote
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-primary/40 pl-4 my-3 text-muted-foreground italic bg-primary/5 py-2 pr-3 rounded-r-lg">
      {children}
    </blockquote>
  ),
  // HR
  hr: () => <hr className="my-4 border-border" />,
  // Links
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="text-primary underline underline-offset-2 hover:text-primary/80 transition-colors">
      {children}
    </a>
  ),
};

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-all px-2 py-1 rounded-md bg-muted hover:bg-accent border border-border/60"
    >
      {copied
        ? <><Check className="h-2.5 w-2.5 text-green-500" /> Copied</>
        : <><Copy className="h-2.5 w-2.5" /> Copy</>}
    </button>
  );
}

// ── Message ───────────────────────────────────────────────────────────────────
function MessageBubble({
  msg, onEdit, onRestore, isLast,
}: {
  msg: Message;
  onEdit: (msg: Message) => void;
  onRestore: (msgId: string) => void;
  isLast: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const isUser = msg.role === 'user';

  return (
    <div
      className={`group flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Avatar */}
      <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
        isUser ? 'bg-primary shadow-sm' : 'bg-primary/10 border border-primary/20'
      }`}>
        {isUser
          ? <UserIcon className="h-3.5 w-3.5 text-primary-foreground" />
          : <Sparkles className="h-3.5 w-3.5 text-primary" />}
      </div>

      {/* Content */}
      <div className={`min-w-0 space-y-1.5 ${isUser ? 'flex flex-col items-end' : 'flex-1'}`}>
        {isUser ? (
          /* User bubble */
          <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm max-w-[85%] shadow-sm">
            <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
          </div>
        ) : (
          /* Assistant — no bubble, full-width ChatGPT style */
          <div className="w-full text-sm">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
              {msg.content}
            </ReactMarkdown>
          </div>
        )}

        {/* Hover action bar */}
        <div className={`flex items-center gap-1 transition-opacity ${hovered ? 'opacity-100' : 'opacity-0'} ${isUser ? 'justify-end' : 'justify-start'}`}>
          <CopyBtn text={msg.content} />
          {isUser && (
            <button
              onClick={() => onEdit(msg)}
              className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground px-2 py-1 rounded-md bg-muted hover:bg-accent border border-border/60"
            >
              <Edit2 className="h-2.5 w-2.5" /> Edit
            </button>
          )}
          {!isLast && (
            <button
              onClick={() => onRestore(msg.id)}
              className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-warning px-2 py-1 rounded-md bg-muted hover:bg-accent border border-border/60"
              title="Restore conversation to this point"
            >
              <RotateCcw className="h-2.5 w-2.5" /> Restore
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Typing indicator ──────────────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="h-7 w-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
        <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
      </div>
      <div className="flex items-center gap-1 py-2 px-1">
        {[0, 120, 240].map(d => (
          <span
            key={d}
            className="h-2 w-2 rounded-full bg-primary/40 animate-bounce"
            style={{ animationDelay: `${d}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

// ── Auto-grow textarea ────────────────────────────────────────────────────────
function AutoTextarea({
  value, onChange, onSubmit, disabled, placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSubmit(); }
      }}
      disabled={disabled}
      placeholder={placeholder}
      className="flex-1 resize-none bg-transparent text-sm placeholder:text-muted-foreground outline-none min-h-[36px] max-h-[160px] py-2 leading-relaxed"
    />
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { role, name } = useAuth();
  const [messages, setMessages] = useState<Message[]>([{
    id: nextId(),
    role: 'assistant',
    content: `Hello **${name || 'there'}**! 👋 I'm your Ledgr AI assistant.\n\nI can help you with:\n- **Practice queries** — clients, deadlines, tasks, backlog\n- **Tax & compliance law** — GST Act, IT Act, Companies Act\n- **FAQ** — late fees, TDS consequences, advance tax\n- **Drafting** — client reminders, summaries\n\n> Tip: hover any message to **copy** it, **edit** your question, or **restore** to an earlier point in the conversation.\n\nWhat would you like to know?`,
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

  const handleEdit = (msg: Message) => { setEditingMsg(msg); setEditText(msg.content); };
  const submitEdit = () => {
    if (!editingMsg || !editText.trim()) return;
    const idx = messages.findIndex(m => m.id === editingMsg.id);
    const truncated = messages.slice(0, idx);
    setEditingMsg(null);
    setEditText('');
    sendMessage(editText, truncated);
  };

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
      <div
        className="pointer-events-auto w-full h-full sm:h-screen bg-background border-l border-border shadow-2xl flex flex-col relative"
        style={panelStyle}
      >
        {/* Resize handle */}
        <div
          onMouseDown={startResize}
          className="hidden sm:flex absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize group items-center justify-center z-10 hover:bg-primary/20 transition-colors"
        >
          <GripVertical className="h-4 w-4 text-muted-foreground/30 group-hover:text-primary/60" />
        </div>

        {/* Header */}
        <div className="brand-panel px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#0c372e] flex items-center justify-center shadow-sm">
              <Sparkles className="h-4 w-4 text-[#e0c781]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white leading-tight">Ledgr AI</h2>
              <p className="text-[10px] text-[#c5d3cd] capitalize">{role} · Practice Assistant</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMessages(prev => prev.slice(0, 1))}
              title="Clear conversation"
              className="text-[#c5d3cd] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onClose}
              className="text-[#c5d3cd] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {messages.map((msg, i) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              onEdit={handleEdit}
              onRestore={handleRestore}
              isLast={i === messages.length - 1}
            />
          ))}

          {chat.isPending && <TypingIndicator />}

          {/* Suggestion chips — only on first message */}
          {messages.length === 1 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="text-xs bg-muted/60 border border-border rounded-lg px-3 py-2 text-muted-foreground hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-all text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Edit mode banner */}
        {editingMsg && (
          <div className="px-4 py-2.5 bg-warning/10 border-t border-warning/30 shrink-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-warning flex items-center gap-1">
                <Edit2 className="h-3 w-3" /> Editing — everything after this will be replaced
              </span>
              <button onClick={() => setEditingMsg(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={editText}
                onChange={e => setEditText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitEdit(); } }}
                className="flex-1 text-sm h-8 px-3 rounded-lg border border-border bg-background outline-none focus:border-primary"
                autoFocus
              />
              <button
                onClick={submitEdit}
                disabled={!editText.trim() || chat.isPending}
                className="shrink-0 px-3 h-8 rounded-lg bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                Resend
              </button>
            </div>
          </div>
        )}

        {/* Input footer */}
        <div className="p-3 border-t border-border shrink-0">
          <div className="flex items-end gap-2 bg-muted/50 border border-border rounded-2xl px-3 py-2 focus-within:border-primary/50 focus-within:bg-background transition-all">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={e => { if (e.target.files?.[0]) uploadAndOrganize.mutate(e.target.files[0]); }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="shrink-0 text-muted-foreground hover:text-primary transition-colors mb-0.5"
              title="Attach document"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <AutoTextarea
              value={input}
              onChange={setInput}
              onSubmit={() => sendMessage(input)}
              disabled={chat.isPending}
              placeholder="Ask anything about your practice… (Shift+Enter for new line)"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || chat.isPending}
              className="shrink-0 h-8 w-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-30 hover:bg-primary/90 transition-all mb-0.5"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground/60 text-center mt-1.5 px-1">
            Responses are advisory · Hover messages to copy, edit or restore
          </p>
        </div>
      </div>
    </div>
  );
}
