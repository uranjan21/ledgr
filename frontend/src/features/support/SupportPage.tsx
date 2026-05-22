import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HelpCircle, MessageSquare, CheckCircle2, Clock, AlertTriangle, Plus, ChevronDown, ChevronRight } from 'lucide-react';

const ticketSchema = z.object({
  subject: z.string().min(5, 'Subject must be at least 5 characters').max(200),
  category: z.enum(['billing', 'technical', 'data', 'compliance', 'feature', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  description: z.string().min(20, 'Please describe the issue in at least 20 characters').max(2000),
});
type TicketForm = z.infer<typeof ticketSchema>;

const CATEGORIES = [
  { value: 'billing', label: '💳 Billing & Invoicing' },
  { value: 'technical', label: '🔧 Technical Issue' },
  { value: 'data', label: '📊 Data & Documents' },
  { value: 'compliance', label: '📋 Compliance Calendar' },
  { value: 'feature', label: '💡 Feature Request' },
  { value: 'other', label: '❓ Other' },
];
const PRIORITIES = [
  { value: 'low', label: 'Low — general question', color: 'bg-gray-100 text-gray-700' },
  { value: 'medium', label: 'Medium — impacting workflow', color: 'bg-blue-100 text-blue-700' },
  { value: 'high', label: 'High — blocking work', color: 'bg-orange-100 text-orange-700' },
  { value: 'critical', label: 'Critical — data loss / security', color: 'bg-red-100 text-red-700' },
];

const STATUS_META: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  open:        { icon: Clock,          color: 'bg-blue-100 text-blue-700',   label: 'Open' },
  in_progress: { icon: MessageSquare,  color: 'bg-yellow-100 text-yellow-700', label: 'In Progress' },
  resolved:    { icon: CheckCircle2,   color: 'bg-green-100 text-green-700', label: 'Resolved' },
  closed:      { icon: CheckCircle2,   color: 'bg-gray-100 text-gray-600',   label: 'Closed' },
};

const FAQ = [
  {
    q: 'How do I add a new client?',
    a: 'Go to Clients → Add Client, fill in the client\'s details including PAN, GSTIN, and compliance profile. Deadlines are auto-generated from the compliance profile.',
  },
  {
    q: 'Why is the AI analysis not working for my document?',
    a: 'Make sure the document is in a supported format (PDF, image, Word, Excel). Large scanned PDFs may need the document re-uploaded. Ensure your Anthropic API key is configured in settings.',
  },
  {
    q: 'How do I change a team member\'s role?',
    a: 'Go to Admin → Team, click on the team member\'s card and click the edit icon. Only firm owners can change roles.',
  },
  {
    q: 'Where are my documents stored?',
    a: 'Documents are stored locally on the server in the `storage/` folder when running locally, and in Supabase Storage when deployed. All files are scoped to your firm — no other firm can access them.',
  },
  {
    q: 'How do I export a client\'s data before deleting them?',
    a: 'Settings → Data Management → select the client → Export Data. This downloads a JSON file with all client records, documents metadata, tasks, invoices and timeline.',
  },
];

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3.5 bg-card hover:bg-accent/40 transition-colors text-left"
      >
        <span className="text-sm font-semibold">{q}</span>
        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 py-3 bg-muted/30 text-sm text-muted-foreground leading-relaxed border-t border-border">
          {a}
        </div>
      )}
    </div>
  );
}

export function SupportPage() {
  const { name, email } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setValue } = useForm<TicketForm>({
    resolver: zodResolver(ticketSchema),
    defaultValues: { priority: 'medium', category: 'technical' },
  });

  const inputCls = (hasErr: boolean) =>
    `w-full px-3 py-2 rounded-xl border text-sm bg-card text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 transition-all ${hasErr ? 'border-destructive focus:ring-destructive/30' : 'border-border focus:ring-ring/30'}`;

  const submitTicket = useMutation({
    mutationFn: (data: TicketForm) => {
      // In production this POSTs to /api/support/tickets
      // For now we simulate and store in localStorage
      const tickets = JSON.parse(localStorage.getItem('support_tickets') || '[]');
      tickets.unshift({
        id: `TKT-${Date.now()}`,
        ...data,
        status: 'open',
        user: name || 'Unknown',
        email: email || '',
        created_at: new Date().toISOString(),
      });
      localStorage.setItem('support_tickets', JSON.stringify(tickets));
      return new Promise(r => setTimeout(r, 800));
    },
    onSuccess: () => { setSubmitted(true); reset(); setShowForm(false); },
  });

  const tickets: Array<{
    id: string; subject: string; category: string; priority: string;
    status: string; created_at: string; description: string;
  }> = JSON.parse(localStorage.getItem('support_tickets') || '[]');

  return (
    <div className="page-shell">
      {/* Hero */}
      <div className="brand-panel rounded-2xl p-6">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">Help Center</span>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Support</h1>
            <p className="text-sm text-[#c5d3cd] mt-1">Browse FAQs or raise a ticket — we typically respond within 4 business hours</p>
          </div>
          <Button
            onClick={() => { setShowForm(true); setSubmitted(false); }}
            className="bg-[#e0c781] text-[#3a2c08] hover:bg-[#c8a449] font-semibold w-fit"
          >
            <Plus className="h-4 w-4 mr-2" /> New Ticket
          </Button>
        </div>
      </div>

      {/* Contact cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { icon: MessageSquare, title: 'Live Chat', desc: 'Mon–Fri, 9AM–6PM IST', action: 'Start Chat', color: 'text-primary', soon: true },
          { icon: HelpCircle, title: 'Email Support', desc: 'support@ledgr.io', action: 'Send Email', color: 'text-warning', soon: false, href: 'mailto:support@ledgr.io' },
          { icon: AlertTriangle, title: 'Emergency', desc: 'Data loss / security issues', action: 'Mark Critical', color: 'text-destructive', soon: false, onClick: () => setShowForm(true) },
        ].map(({ icon: Icon, title, desc, action, color, soon, href, onClick }) => (
          <Card key={title} className="hover:shadow-md transition-shadow">
            <CardContent className="pt-5">
              <Icon className={`h-6 w-6 ${color} mb-3`} />
              <p className="font-semibold text-sm">{title}</p>
              <p className="text-xs text-muted-foreground mt-1 mb-3">{desc}</p>
              {href ? (
                <a href={href} className="text-xs text-primary hover:underline">{action} →</a>
              ) : (
                <button onClick={onClick} disabled={soon} className="text-xs text-primary hover:underline disabled:opacity-40">
                  {action} {soon ? '(coming soon)' : '→'}
                </button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Ticket form */}
      {showForm && (
        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary" /> Raise a Support Ticket
            </CardTitle>
          </CardHeader>
          <CardContent>
            {submitted ? (
              <div className="text-center py-8 space-y-3">
                <CheckCircle2 className="h-12 w-12 text-success mx-auto" />
                <p className="font-semibold">Ticket submitted successfully!</p>
                <p className="text-sm text-muted-foreground">Our team will respond to your email within 4 business hours.</p>
                <Button variant="outline" onClick={() => setSubmitted(false)}>Submit another</Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit(d => submitTicket.mutate(d))} className="space-y-4 max-w-2xl">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Category <span className="text-destructive">*</span></label>
                    <Select defaultValue="technical" onValueChange={v => v && setValue('category', v as TicketForm['category'])}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>{CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                    </Select>
                    {errors.category && <p className="text-xs text-destructive">{errors.category.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Priority <span className="text-destructive">*</span></label>
                    <Select defaultValue="medium" onValueChange={v => v && setValue('priority', v as TicketForm['priority'])}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>{PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                    </Select>
                    {errors.priority && <p className="text-xs text-destructive">{errors.priority.message}</p>}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Subject <span className="text-destructive">*</span></label>
                  <input {...register('subject')} placeholder="Brief description of the issue" className={inputCls(!!errors.subject)} />
                  {errors.subject && <p className="text-xs text-destructive">{errors.subject.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Description <span className="text-destructive">*</span></label>
                  <Textarea {...register('description')} placeholder="Describe the issue in detail. Include steps to reproduce if applicable." className="min-h-28" />
                  {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Submit Ticket'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* My tickets */}
      {tickets.length > 0 && (
        <Card>
          <CardHeader><CardTitle>My Tickets ({tickets.length})</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {tickets.map(t => {
                const meta = STATUS_META[t.status] || STATUS_META.open;
                const pMeta = PRIORITIES.find(p => p.value === t.priority);
                return (
                  <div key={t.id} className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{t.subject}</p>
                      <p className="text-xs text-muted-foreground">{t.id} · {new Date(t.created_at).toLocaleDateString('en-IN')}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${pMeta?.color || 'bg-gray-100 text-gray-700'}`}>{t.priority}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${meta.color}`}>{meta.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* FAQ */}
      <div>
        <h2 className="text-lg font-bold mb-4">Frequently Asked Questions</h2>
        <div className="space-y-2">
          {FAQ.map(item => <FaqItem key={item.q} {...item} />)}
        </div>
      </div>
    </div>
  );
}
