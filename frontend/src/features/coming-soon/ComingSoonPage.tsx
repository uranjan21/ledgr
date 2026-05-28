import { useNavigate, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import { ArrowLeft, Clock, Sparkles } from 'lucide-react';
import { Button } from '@ledgr/ui';

/* ── Meta map — what each route will deliver ──────────────────────────── */

interface PhaseInfo {
  label: string;
  phase: string;
  eta: string;
  preview: string[];
}

const ROUTE_META: Record<string, PhaseInfo> = {
  '/tasks': {
    label: 'Tasks',
    phase: 'Phase 2',
    eta: 'Q3 2026',
    preview: [
      'Kanban & list view for all work items',
      'Assign tasks to staff with deadlines',
      'Project grouping & tag filters',
      'Recurring task templates',
      'Backlog with AI catch-up plan',
    ],
  },
  '/billing': {
    label: 'Billing & Invoicing',
    phase: 'Phase 2',
    eta: 'Q3 2026',
    preview: [
      'Create & send GST-compliant invoices',
      'Recurring billing with auto-generation',
      'Payment tracking & collection rate',
      'Invoice receipt with CGST/SGST breakdown',
      'Razorpay payment link integration',
    ],
  },
  '/reports': {
    label: 'Analytics',
    phase: 'Phase 2',
    eta: 'Q3 2026',
    preview: [
      'Compliance filing rate by type & FY',
      'Client health score dashboard',
      'Billing & collection performance',
      'Staff productivity metrics',
      'Practice P&L overview',
    ],
  },
  '/admin': {
    label: 'Team & Payroll',
    phase: 'Phase 2',
    eta: 'Q3 2026',
    preview: [
      'Add & manage staff with role assignment',
      'Employee profile & task history',
      'Monthly salary & payment tracker',
      'Attendance & leave management',
      'Staff performance reports',
    ],
  },
};

const DEFAULT_META: PhaseInfo = {
  label: 'This feature',
  phase: 'Phase 2',
  eta: 'Q3 2026',
  preview: ['More features coming soon'],
};

/* ── Styled ──────────────────────────────────────────────────────────── */

const Shell = styled.div`
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing[6]};
  background: ${({ theme }) => theme.color.background};
`;

const Card = styled.div`
  width: 100%;
  max-width: 480px;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  padding: ${({ theme }) => theme.spacing[6]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
`;

const IconRing = styled.div`
  width: 56px;
  height: 56px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.primary + '15'};
  border: 1px solid ${({ theme }) => theme.color.primary + '30'};
  display: grid;
  place-items: center;
  color: ${({ theme }) => theme.color.primary};

  & svg { width: 24px; height: 24px; }
`;

const PhaseBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[1]};
  padding: 3px 10px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.accent + '20'};
  border: 1px solid ${({ theme }) => theme.color.accent + '40'};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.color.accent};

  & svg { width: 11px; height: 11px; }
`;

const Title = styled.h2`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.foreground};
  line-height: 1.25;
`;

const Subtitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: 1.5;
`;

const PreviewBox = styled.div`
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const PreviewLabel = styled.p`
  margin: 0;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const PreviewItem = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.foreground};

  &::before {
    content: '';
    flex-shrink: 0;
    margin-top: 6px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: ${({ theme }) => theme.color.primary};
  }
`;

const EtaRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};

  & svg { width: 14px; height: 14px; flex-shrink: 0; }
`;

/* ── Component ────────────────────────────────────────────────────────── */

export function ComingSoonPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const meta = ROUTE_META[location.pathname] ?? DEFAULT_META;

  return (
    <Shell>
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconRing><Clock /></IconRing>
            <PhaseBadge><Sparkles />{meta.phase}</PhaseBadge>
          </div>
          <Title>{meta.label} is coming soon</Title>
          <Subtitle>
            This feature is part of our {meta.phase} rollout. We're actively building it — focus is on getting the core filing workflow perfect first.
          </Subtitle>
        </div>

        <PreviewBox>
          <PreviewLabel>What's included</PreviewLabel>
          {meta.preview.map(item => (
            <PreviewItem key={item}>{item}</PreviewItem>
          ))}
        </PreviewBox>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <EtaRow>
            <Clock />
            Expected: {meta.eta} · {meta.phase}
          </EtaRow>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(-1)}
            style={{ alignSelf: 'flex-start' }}
          >
            <ArrowLeft style={{ width: 14, height: 14 }} />
            Go back
          </Button>
        </div>
      </Card>
    </Shell>
  );
}
