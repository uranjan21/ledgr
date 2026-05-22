import { useState, useRef, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { X, Send, Sparkles, User as UserIcon } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Hello! I'm your CA-Desk AI assistant. I can help you with questions about your clients, deadlines, tasks, and more. Try asking:\n\n• \"Which clients have GST due this week?\"\n• \"Summarize everything pending for Sharma Traders\"\n• \"What's my backlog risk?\"\n• \"Draft a reminder for clients who haven't sent documents\"" },
  ]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const chat = useMutation({
    mutationFn: (message: string) => api.post<{ response: string }>('/ai/chat', { message, history: [] }),
    onSuccess: (data) => {
      setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
    },
    onError: () => {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' }]);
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
  }, [messages]);

  return (
    <div className="fixed right-0 top-0 h-screen w-96 bg-card border-l border-border shadow-[0_24px_60px_-28px_rgba(12,55,46,.65)] flex flex-col z-50">
      <div className="brand-panel p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#e0c781]" />
          <h2 className="font-semibold text-white">AI Assistant</h2>
        </div>
        <button onClick={onClose} className="text-[#c5d3cd] hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-4">
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
              </div>
            )}
            <div className={`max-w-[80%] rounded-lg p-3 text-sm whitespace-pre-wrap ${
              msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted/70'
            }`}>
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                <UserIcon className="h-3.5 w-3.5 text-primary-foreground" />
              </div>
            )}
          </div>
        ))}
        {chat.isPending && (
          <div className="flex gap-2">
            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-primary animate-spin" />
            </div>
            <div className="bg-muted rounded-lg p-3 text-sm text-muted-foreground">Thinking...</div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-border">
        <p className="text-xs text-muted-foreground mb-2 italic">AI responses are advisory. Always verify data before filing.</p>
        <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your practice..."
            disabled={chat.isPending}
          />
          <Button type="submit" size="icon" disabled={!input.trim() || chat.isPending}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
