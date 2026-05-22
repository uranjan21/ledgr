import { useState, useRef, useEffect, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '@/api/client';
import { useAuth } from '@/lib/auth';
import { Input } from '@/components/ui/input';
import { X, Send, Sparkles, User as UserIcon, Paperclip, GripVertical } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'Which clients have GST due this week?',
  'What is the late fee for GSTR-3B?',
  "Summarize pending work for all clients",
  'Draft a reminder for clients who haven\'t sent documents',
  'What is Section 234E of Income Tax Act?',
];

const MIN_WIDTH = 320;
const MAX_WIDTH = 720;
const DEFAULT_WIDTH = 420;

export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { role, name } = useAuth();
  const [panelWidth, setPanelWidth] = useState(() => {
    const saved = localStorage.getItem('assistant-panel-width');
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const isResizing = useRef(false);

  const startResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startWidth = panelWidth;

    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const delta = startX - ev.clientX;
      const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + delta));
      setPanelWidth(newWidth);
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
  const [messages, setMessages] = useState<Message[]>([{
    role: 'assistant',
    content: `Hello **${name || 'there'}**! 👋 I'm your Ledgr AI assistant.\n\nI can help you with:\n- **Practice queries** — clients, deadlines, tasks, backlog\n- **Tax & compliance law** — GST Act, IT Act, Companies Act\n- **FAQ** — late fees, TDS consequences, advance tax\n- **Drafting** — client reminders, summaries\n\nWhat would you like to know?`,
  }]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<Array<{ role: string; content: string }>>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const chat = useMutation({
    mutationFn: (message: string) => api.post<{ response: string }>('/ai/chat', { message, history }),
    onSuccess: (data, message) => {
      const assistantMsg: Message = { role: 'assistant', content: data.response };
      setMessages(prev => [...prev, assistantMsg]);
      setHistory(prev => [...prev, { role: 'user', content: message }, { role: 'assistant', content: data.response }]);
    },
    onError: () => {
      setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }]);
    },
  });

  const uploadAndOrganize = useMutation({
    mutationFn: async (file: File) => {
      // First ask the AI which client this belongs to
      const guessMsg = `A user just uploaded a document called "${file.name}". Based on the filename, which client folder should I suggest this belongs to? Reply with just the suggested client name or "Unknown".`;
      const res = await api.post<{ response: string }>('/ai/chat', { message: guessMsg, history: [] });
      return { filename: file.name, suggestion: res.response };
    },
    onSuccess: (data) => {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `📎 **${data.filename}** uploaded.\n\n${data.suggestion}\n\n*Note: Go to the Documents page to assign this to a specific client and run AI analysis.*`,
      }]);
    },
  });

  const handleSend = () => {
    if (!input.trim() || chat.isPending) return;
    const msg = input.trim();
    setMessages(prev => [...prev, { role: 'user', content: msg }]);
    setInput('');
    chat.mutate(msg);
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, chat.isPending]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-start justify-end pointer-events-none">
      <div
        className="pointer-events-auto w-full h-full sm:h-screen bg-card border-l border-border shadow-2xl flex flex-col relative"
        style={{ width: typeof window !== 'undefined' && window.innerWidth >= 640 ? `${panelWidth}px` : '100%' }}
      >
        {/* ── Resize handle (left edge) ── */}
        <div
          onMouseDown={startResize}
          className="hidden sm:flex absolute left-0 top-0 bottom-0 w-1 cursor-col-resize group items-center justify-center z-10 hover:bg-primary/20 transition-colors"
          title="Drag to resize"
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
          <button onClick={onClose} className="text-[#c5d3cd] hover:text-white p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'assistant' && (
                <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                </div>
              )}
              <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground rounded-br-sm'
                  : 'bg-muted rounded-bl-sm'
              }`}>
                {msg.role === 'assistant' ? (
                  <div className="prose prose-sm max-w-none prose-p:my-1 prose-headings:my-1 prose-li:my-0.5 prose-ul:my-1 prose-ol:my-1 dark:prose-invert">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5">
                  <UserIcon className="h-3.5 w-3.5 text-primary-foreground" />
                </div>
              )}
            </div>
          ))}

          {chat.isPending && (
            <div className="flex gap-2 justify-start">
              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
              </div>
              <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-2.5 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          )}

          {/* Suggestion chips — only show at start */}
          {messages.length === 1 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  onClick={() => { setMessages(prev => [...prev, { role: 'user', content: s }]); chat.mutate(s); }}
                  className="text-xs bg-background border border-border rounded-full px-3 py-1.5 text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border space-y-2 shrink-0">
          <p className="text-[10px] text-muted-foreground italic px-1">Responses are advisory. Verify statutory data against official portals.</p>
          <div className="flex gap-2 items-end">
            <input ref={fileRef} type="file" className="hidden" onChange={(e) => { if (e.target.files?.[0]) uploadAndOrganize.mutate(e.target.files[0]); }} />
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
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                placeholder="Ask anything about your practice..."
                disabled={chat.isPending}
                className="pr-10 rounded-xl"
              />
              <button
                onClick={handleSend}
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
