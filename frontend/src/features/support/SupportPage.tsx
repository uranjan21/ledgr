/**
 * SupportPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Button,
  Input,
  Label,
  Textarea,
  Card,
  CardHeader,
  CardTitle,
  Select,
  PageHeader,
  Badge,
  StatusBadge,
  Stack,
  EmptyState,
} from '@ledgr/ui';
import { HelpCircle, MessageSquare, CheckCircle2, AlertTriangle, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';

const ticketSchema = z.object({
  subject: z.string().min(5, 'Subject must be at least 5 characters').max(200),
  category: z.enum(['billing', 'technical', 'data', 'compliance', 'feature', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  description: z.string().min(20, 'Please describe the issue in at least 20 characters').max(2000),
});
type TicketForm = z.infer<typeof ticketSchema>;

const CATEGORIES = [
  { value: 'billing',    label: 'Billing & Invoicing' },
  { value: 'technical',  label: 'Technical Issue' },
  { value: 'data',       label: 'Data & Documents' },
  { value: 'compliance', label: 'Compliance Calendar' },
  { value: 'feature',    label: 'Feature Request' },
  { value: 'other',      label: 'Other' },
];

const PRIORITIES = [
  { value: 'low',      label: 'Low — general question',         tone: 'neutral'     as const },
  { value: 'medium',   label: 'Medium — impacting workflow',    tone: 'info'        as const },
  { value: 'high',     label: 'High — blocking work',           tone: 'warning'     as const },
  { value: 'critical', label: 'Critical — data loss / security', tone: 'destructive' as const },
];

const FAQ = [
  { q: 'How do I add a new client?', a: 'Go to Clients → Add Client, fill in the client\'s details including PAN, GSTIN, and compliance profile. Deadlines are auto-generated from the compliance profile.' },
  { q: 'Why is the AI analysis not working for my document?', a: 'Make sure the document is in a supported format (PDF, image, Word, Excel). Large scanned PDFs may need the document re-uploaded. Ensure your Anthropic API key is configured in settings.' },
  { q: 'How do I change a team member\'s role?', a: 'Go to Admin → Team, click on the team member\'s card and click the edit icon. Only firm owners can change roles.' },
  { q: 'Where are my documents stored?', a: 'Documents are stored locally on the server in the `storage/` folder when running locally, and in Supabase Storage when deployed. All files are scoped to your firm — no other firm can access them.' },
  { q: 'How do I export a client\'s data before deleting them?', a: 'Settings → Data Management → select the client → Export Data. This downloads a JSON file with all client records, documents metadata, tasks, invoices and timeline.' },
];

/* ── Styled atoms ────────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;

const Hero = styled.div`
  background: linear-gradient(135deg, ${({ theme }) => theme.palette.teal[800]} 0%, ${({ theme }) => theme.palette.teal[700]} 100%);
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing[6]};
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 60% 40% at 90% 10%, rgba(200, 164, 73, 0.2), transparent);
    pointer-events: none;
  }
`;

const HeroInner = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }
`;

const HeroEyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.accent};
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['3xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primaryForeground};
  margin: 0;
`;

const HeroSubtitle = styled.p`
  margin: ${({ theme }) => theme.spacing[1]} 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const AccentButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.palette.gold[900]};
  border: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  & svg { width: 16px; height: 16px; }
  &:hover { background: ${({ theme }) => theme.palette.gold[400]}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.primaryForeground}; outline-offset: 2px; }
`;

const ContactGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const ContactIcon = styled.div<{ $tone: 'primary' | 'warning' | 'destructive' }>`
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.radii.md};
  margin-bottom: ${({ theme }) => theme.spacing[2]};
  color: ${({ theme, $tone }) => ({
    primary:     theme.color.primary,
    warning:     theme.color.warning,
    destructive: theme.color.destructive,
  }[$tone])};
  background: ${({ theme, $tone }) => ({
    primary:     theme.color.primary + '15',
    warning:     theme.color.warning + '20',
    destructive: theme.color.destructive + '15',
  }[$tone])};
  & svg { width: 16px; height: 16px; }
`;

const InlineLink = styled.button`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.primary};
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;

  &:hover { text-decoration: underline; }
  &:disabled { color: ${({ theme }) => theme.color.mutedForeground}; cursor: not-allowed; opacity: 0.6; }
`;

const InlineAnchor = styled.a`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;
  &:hover { text-decoration: underline; }
`;

const FaqRow = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const FaqQ = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.card};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.foreground};
  text-align: left;
  border: none;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.mutedForeground}; flex-shrink: 0; }
`;

const FaqA = styled.div`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '60'};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: ${({ theme }) => theme.typography.lineHeight.relaxed};
  border-top: 1px solid ${({ theme }) => theme.color.border};
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const FieldErrorText = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.destructive};
`;

const TicketRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  &:last-child { border-bottom: none; }
`;

const SuccessBox = styled.div`
  text-align: center;
  padding: ${({ theme }) => `${theme.spacing[8]} 0`};
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  & svg { width: 40px; height: 40px; color: ${({ theme }) => theme.color.success}; }
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 ${({ theme }) => theme.spacing[3]};
`;

/* ── FAQ Item ───────────────────────────────────────────────────────── */

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <FaqRow>
      <FaqQ onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span>{q}</span>
        {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
      </FaqQ>
      {open && <FaqA>{a}</FaqA>}
    </FaqRow>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function SupportPage() {
  const { name, email } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setValue, watch } = useForm<TicketForm>({
    resolver: zodResolver(ticketSchema),
    defaultValues: { priority: 'medium', category: 'technical' },
  });

  const submitTicket = useMutation({
    mutationFn: (data: TicketForm) => {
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
    <Shell>
      <Hero>
        <HeroInner>
          <div>
            <HeroEyebrow>Help Center</HeroEyebrow>
            <HeroTitle>Support</HeroTitle>
            <HeroSubtitle>Browse FAQs or raise a ticket — we typically respond within 4 business hours</HeroSubtitle>
          </div>
          <AccentButton type="button" onClick={() => { setShowForm(true); setSubmitted(false); }}>
            <Plus />New Ticket
          </AccentButton>
        </HeroInner>
      </Hero>

      <ContactGrid>
        <Card>
          <ContactIcon $tone="primary"><MessageSquare /></ContactIcon>
          <strong style={{ fontSize: 14 }}>Live Chat</strong>
          <p style={{ fontSize: 12, margin: '4px 0 12px', color: 'var(--ledgr-muted, #6b7280)' }}>Mon–Fri, 9AM–6PM IST</p>
          <InlineLink disabled>Start Chat (coming soon)</InlineLink>
        </Card>
        <Card>
          <ContactIcon $tone="warning"><HelpCircle /></ContactIcon>
          <strong style={{ fontSize: 14 }}>Email Support</strong>
          <p style={{ fontSize: 12, margin: '4px 0 12px', color: 'var(--ledgr-muted, #6b7280)' }}>support@ledgr.io</p>
          <InlineAnchor href="mailto:support@ledgr.io">Send Email →</InlineAnchor>
        </Card>
        <Card>
          <ContactIcon $tone="destructive"><AlertTriangle /></ContactIcon>
          <strong style={{ fontSize: 14 }}>Emergency</strong>
          <p style={{ fontSize: 12, margin: '4px 0 12px', color: 'var(--ledgr-muted, #6b7280)' }}>Data loss / security issues</p>
          <InlineLink onClick={() => setShowForm(true)}>Mark Critical →</InlineLink>
        </Card>
      </ContactGrid>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>
              <Stack direction="row" align="center" gap={2}>
                <MessageSquare style={{ width: 20, height: 20 }} />
                Raise a Support Ticket
              </Stack>
            </CardTitle>
          </CardHeader>
          {submitted ? (
            <SuccessBox>
              <CheckCircle2 />
              <strong>Ticket submitted successfully!</strong>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--ledgr-muted, #6b7280)' }}>Our team will respond to your email within 4 business hours.</p>
              <Button variant="outline" onClick={() => setSubmitted(false)}>Submit another</Button>
            </SuccessBox>
          ) : (
            <form onSubmit={handleSubmit(d => submitTicket.mutate(d))}>
              <Stack gap={4}>
                <FormGrid>
                  <Stack gap={1}>
                    <Label htmlFor="ticket-category" required>Category</Label>
                    <Select
                      value={watch('category')}
                      onChange={(v) => setValue('category', v as TicketForm['category'])}
                      options={CATEGORIES}
                      aria-label="Category"
                      id="ticket-category"
                    />
                    {errors.category && <FieldErrorText>{errors.category.message}</FieldErrorText>}
                  </Stack>
                  <Stack gap={1}>
                    <Label htmlFor="ticket-priority" required>Priority</Label>
                    <Select
                      value={watch('priority')}
                      onChange={(v) => setValue('priority', v as TicketForm['priority'])}
                      options={PRIORITIES.map(p => ({ value: p.value, label: p.label }))}
                      aria-label="Priority"
                      id="ticket-priority"
                    />
                    {errors.priority && <FieldErrorText>{errors.priority.message}</FieldErrorText>}
                  </Stack>
                </FormGrid>

                <Stack gap={1}>
                  <Label htmlFor="ticket-subject" required>Subject</Label>
                  <Input
                    id="ticket-subject"
                    placeholder="Brief description of the issue"
                    invalid={!!errors.subject}
                    {...register('subject')}
                  />
                  {errors.subject && <FieldErrorText>{errors.subject.message}</FieldErrorText>}
                </Stack>

                <Stack gap={1}>
                  <Label htmlFor="ticket-description" required>Description</Label>
                  <Textarea
                    id="ticket-description"
                    placeholder="Describe the issue in detail. Include steps to reproduce if applicable."
                    invalid={!!errors.description}
                    rows={6}
                    {...register('description')}
                  />
                  {errors.description && <FieldErrorText>{errors.description.message}</FieldErrorText>}
                </Stack>

                <Stack direction="row" gap={2}>
                  <Button type="submit" loading={isSubmitting}>Submit Ticket</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
                </Stack>
              </Stack>
            </form>
          )}
        </Card>
      )}

      {tickets.length > 0 && (
        <Card>
          <CardHeader><CardTitle>My Tickets ({tickets.length})</CardTitle></CardHeader>
          {tickets.map(t => {
            const pMeta = PRIORITIES.find(p => p.value === t.priority);
            return (
              <TicketRow key={t.id}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.subject}</p>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted, #6b7280)' }}>{t.id} · {new Date(t.created_at).toLocaleDateString('en-IN')}</p>
                </div>
                <Stack direction="row" align="center" gap={2}>
                  <Badge tone={pMeta?.tone ?? 'neutral'} size="sm">{t.priority}</Badge>
                  <StatusBadge status={t.status} size="sm" />
                </Stack>
              </TicketRow>
            );
          })}
        </Card>
      )}

      {tickets.length === 0 && !showForm && (
        <Card>
          <EmptyState
            icon={<MessageSquare />}
            title="No tickets yet"
            description="Open a ticket above when you need help — your team will see all open tickets here."
          />
        </Card>
      )}

      <div>
        <SectionTitle>Frequently Asked Questions</SectionTitle>
        <Stack gap={2}>
          {FAQ.map(item => <FaqItem key={item.q} {...item} />)}
        </Stack>
      </div>
    </Shell>
  );
}
