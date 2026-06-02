import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import {
  LayoutDashboard, Users, Calendar, CheckSquare, FileText,
  Receipt, Shield, MessageSquare, Settings, Sparkles, Mail,
  ChevronRight, ExternalLink, BookOpen, Search,
  GripVertical, Lock, Bell, Table, BarChart3,
  Brain, UserCheck, IndianRupee, ArrowRight,
  CheckCircle2, AlertTriangle, Banknote, Repeat, Send, GitBranch,
} from 'lucide-react';
import { Stack } from '@ledgr/ui';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Section {
  id: string;
  icon: React.ElementType;
  title: string;
}

interface Step {
  num: number;
  title: string;
  desc: string;
}

interface TipBlock {
  type: 'tip' | 'warning' | 'info';
  text: string;
}

// ── Data ──────────────────────────────────────────────────────────────────────
const SECTIONS: Section[] = [
  { id: 'overview',   icon: BookOpen,        title: 'Overview' },
  { id: 'status',     icon: GitBranch,       title: 'Where status lives' },
  { id: 'dashboard',  icon: LayoutDashboard, title: 'Dashboard' },
  { id: 'clients',    icon: Users,           title: 'Clients' },
  { id: 'compliance', icon: Calendar,        title: 'Deadlines' },
  { id: 'tasks',      icon: CheckSquare,     title: 'Tasks' },
  { id: 'documents',  icon: FileText,        title: 'Documents' },
  { id: 'billing',    icon: Receipt,         title: 'Billing' },
  { id: 'filing',     icon: BarChart3,       title: 'Filing' },
  { id: 'whatsapp',   icon: MessageSquare,   title: 'WhatsApp' },
  { id: 'messages',   icon: Mail,            title: 'Client Messages' },
  { id: 'assistant',  icon: Sparkles,        title: 'AI Assistant' },
  { id: 'admin',      icon: Shield,          title: 'Admin Panel' },
  { id: 'settings',   icon: Settings,        title: 'Settings' },
  { id: 'roles',      icon: UserCheck,       title: 'Roles & Permissions' },
];

// ── Layout ────────────────────────────────────────────────────────────────────
const PageShell = styled.div`
  display: flex;
  height: 100%;
`;

const Sidebar = styled.aside`
  width: 224px;
  flex-shrink: 0;
  border-right: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.card};
  display: none;
  flex-direction: column;

  @media (min-width: 768px) {
    display: flex;
  }
`;

const SidebarHeader = styled.div`
  padding: ${({ theme }) => theme.spacing[4]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const SidebarBrand = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};

  svg {
    color: ${({ theme }) => theme.color.primary};
  }

  span {
    font-weight: 600;
    font-size: 0.875rem;
  }
`;

const SearchWrap = styled.div`
  position: relative;

  svg {
    position: absolute;
    left: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: ${({ theme }) => theme.color.mutedForeground};
    pointer-events: none;
  }
`;

const SearchInput = styled.input`
  width: 100%;
  height: 28px;
  padding: 0 8px 0 30px;
  font-size: 0.75rem;
  border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
  outline: none;

  &::placeholder {
    color: ${({ theme }) => theme.color.mutedForeground};
  }

  &:focus {
    border-color: ${({ theme }) => theme.color.primary};
    box-shadow: 0 0 0 2px ${({ theme }) => theme.color.primary}30;
  }
`;

const SidebarNav = styled.nav`
  flex: 1;
  overflow-y: auto;
  padding: ${({ theme }) => theme.spacing[2]};
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const NavBtn = styled.button<{ $active: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radius.md};
  border: none;
  cursor: pointer;
  text-align: left;
  font-size: 0.875rem;
  transition: background 150ms ease, color 150ms ease;

  ${({ $active, theme }) =>
    $active
      ? css`
          background: ${theme.color.primary};
          color: #fff;
          font-weight: 600;
        `
      : css`
          background: transparent;
          color: ${theme.color.mutedForeground};

          &:hover {
            background: ${theme.color.muted};
            color: ${theme.color.foreground};
          }
        `}

  svg {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
  }

  span {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const SidebarFooter = styled.div`
  padding: ${({ theme }) => theme.spacing[3]};
  border-top: 1px solid ${({ theme }) => theme.color.border};

  a {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.spacing[2]};
    font-size: 0.75rem;
    color: ${({ theme }) => theme.color.mutedForeground};
    text-decoration: none;
    transition: color 150ms ease;

    &:hover {
      color: ${({ theme }) => theme.color.primary};
    }
  }
`;

const ContentMain = styled.main`
  flex: 1;
  overflow-y: auto;
`;

const ContentInner = styled.div`
  max-width: 672px;
  margin: 0 auto;
  padding: ${({ theme }) => `${theme.spacing[8]} ${theme.spacing[6]}`};
`;

const MobileSelect = styled.select`
  display: block;
  width: 100%;
  height: 36px;
  padding: 0 ${({ theme }) => theme.spacing[3]};
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.card};
  color: ${({ theme }) => theme.color.foreground};
  font-size: 0.875rem;
  margin-bottom: ${({ theme }) => theme.spacing[6]};
  outline: none;

  @media (min-width: 768px) {
    display: none;
  }
`;

// ── Section shared styles ─────────────────────────────────────────────────────
const SectionSpace = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[6]};
`;

const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing[5]};
`;

const SectionHeadLeft = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const IconWrap = styled.div`
  width: 36px;
  height: 36px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: ${({ theme }) => theme.color.primary}18;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  svg {
    width: 20px;
    height: 20px;
    color: ${({ theme }) => theme.color.primary};
  }
`;

const SectionTitle = styled.h2`
  font-size: 1.25rem;
  font-weight: 700;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0;
`;

const NavLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const BodyText = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: 1.65;
  margin: 0;
`;

// ── Tip ───────────────────────────────────────────────────────────────────────
const TipWrap = styled.div<{ $type: TipBlock['type'] }>`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid;
  padding: 10px 12px;
  font-size: 0.875rem;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'tip':
        return css`
          background: ${theme.color.success}10;
          border-color: ${theme.color.success}40;
          color: ${theme.color.success};
        `;
      case 'warning':
        return css`
          background: ${theme.color.warning}10;
          border-color: ${theme.color.warning}40;
          color: #92400e;
        `;
      case 'info':
        return css`
          background: ${theme.color.info}10;
          border-color: ${theme.color.info}40;
          color: ${theme.color.info};
        `;
    }
  }}

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    width: 16px;
    height: 16px;
  }
`;

function Tip({ type, text }: TipBlock) {
  const icons = {
    tip:     <CheckCircle2 />,
    warning: <AlertTriangle />,
    info:    <Sparkles />,
  };
  return (
    <TipWrap $type={type}>
      {icons[type]}
      <span>{text}</span>
    </TipWrap>
  );
}

// ── Steps ─────────────────────────────────────────────────────────────────────
const StepsWrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const StepRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const StepNum = styled.div`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: ${({ theme }) => theme.color.primary};
  color: #fff;
  font-size: 0.75rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
`;

const StepTitle = styled.p`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 2px;
`;

const StepDesc = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

function Steps({ steps }: { steps: Step[] }) {
  return (
    <StepsWrap>
      {steps.map((s) => (
        <StepRow key={s.num}>
          <StepNum>{s.num}</StepNum>
          <div>
            <StepTitle>{s.title}</StepTitle>
            <StepDesc>{s.desc}</StepDesc>
          </div>
        </StepRow>
      ))}
    </StepsWrap>
  );
}

// ── SectionHeading component ──────────────────────────────────────────────────
function SectionHeading({ icon: Icon, title, link, linkLabel }: {
  icon: React.ElementType;
  title: string;
  link?: string;
  linkLabel?: string;
}) {
  return (
    <SectionHead>
      <SectionHeadLeft>
        <IconWrap><Icon /></IconWrap>
        <SectionTitle>{title}</SectionTitle>
      </SectionHeadLeft>
      {link && (
        <NavLink to={link}>
          {linkLabel ?? 'Open'} <ExternalLink size={14} />
        </NavLink>
      )}
    </SectionHead>
  );
}

// ── Shared grid/card patterns ─────────────────────────────────────────────────
const FeatureGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: 640px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const FeatureCard = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  padding: ${({ theme }) => theme.spacing[3]};
`;

const FeatureIconWrap = styled.div`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.primary}18;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.primary};
  }
`;

const CardTitle = styled.p`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 2px;
`;

const CardDesc = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

const InfoCard = styled.div`
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  overflow: hidden;
`;

const InfoCardHeader = styled.div`
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.mutedForeground};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const InfoCardRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `10px ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  transition: background 150ms ease;

  &:hover {
    background: ${({ theme }) => theme.color.muted}60;
  }

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.mutedForeground};
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const GridChip = styled.div`
  font-size: 0.75rem;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: 6px 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
  font-weight: 500;
`;

const ChipGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[2]};

  @media (min-width: 640px) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const PropertyGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
`;

const PropertyCard = styled.div`
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.muted}60;
  padding: ${({ theme }) => `${theme.spacing[2]} 10px`};
`;

const PropTitle = styled.p`
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 2px;
`;

const PropDesc = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

const CheckList = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
`;

const CheckItem = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};

  svg {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    color: ${({ theme }) => theme.color.success};
  }
`;

// ── QuickStart banner ─────────────────────────────────────────────────────────
const QuickStartBanner = styled.div`
  border-radius: 16px;
  background: #0c372e;
  padding: ${({ theme }) => theme.spacing[5]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const QuickStartLabel = styled.p`
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #e0c781;
  margin: 0;
`;

const QuickStartTitle = styled.p`
  font-size: 0.9375rem;
  font-weight: 600;
  color: #fff;
  margin: 0;
`;

const QuickStartStep = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
`;

const QNum = styled.span`
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #e0c781;
  color: #3a2c08;
  font-size: 0.75rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
`;

const QText = styled.p`
  font-size: 0.875rem;
  color: #c5d3cd;
  margin: 0;
  line-height: 1.5;
`;

// ── Role cards ────────────────────────────────────────────────────────────────
const RoleCard = styled.div<{ $tone: 'gold' | 'blue' | 'gray' }>`
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid;
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};

  ${({ $tone, theme }) => {
    switch ($tone) {
      case 'gold':
        return css`
          border-color: #e0c78166;
          background: #e0c78108;
        `;
      case 'blue':
        return css`
          border-color: ${theme.color.info}40;
          background: ${theme.color.info}08;
        `;
      case 'gray':
        return css`
          border-color: ${theme.color.border};
          background: ${theme.color.muted}40;
        `;
    }
  }}
`;

const RoleBadge = styled.span<{ $tone: 'gold' | 'blue' | 'gray' }>`
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;

  ${({ $tone, theme }) => {
    switch ($tone) {
      case 'gold':  return css`background: #e0c781; color: #3a2c08;`;
      case 'blue':  return css`background: ${theme.color.info}20; color: ${theme.color.info};`;
      case 'gray':  return css`background: ${theme.color.muted}; color: ${theme.color.mutedForeground};`;
    }
  }}
`;

const PermGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: 640px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const PermLabel = styled.p<{ $type: 'can' | 'cannot' }>`
  font-size: 0.75rem;
  font-weight: 600;
  margin: 0 0 4px;
  color: ${({ $type, theme }) => $type === 'can' ? theme.color.success : theme.color.destructive};
`;

const PermItem = styled.li`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  list-style: none;
  margin: 0;
  padding: 0;

  svg {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    margin-top: 2px;
  }
`;

// ── Dashboard role blocks ─────────────────────────────────────────────────────
const DashRoleCard = styled.div<{ $tone: 'gold' | 'blue' | 'gray' }>`
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid;
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};

  ${({ $tone, theme }) => {
    switch ($tone) {
      case 'gold': return css`border-color: #e0c781; background: #e0c78108;`;
      case 'blue': return css`border-color: ${theme.color.info}40; background: ${theme.color.info}05;`;
      case 'gray': return css`border-color: ${theme.color.border}; background: ${theme.color.muted}40;`;
    }
  }}
`;

const BulletItem = styled.li`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  list-style: none;
  padding: 0;
  margin: 0;

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.mutedForeground};
    opacity: 0.5;
    margin-top: 2px;
  }
`;

// ── AI suggestion pills ───────────────────────────────────────────────────────
const SuggestionPill = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: 0.875rem;
  background: ${({ theme }) => theme.color.muted}60;
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  color: ${({ theme }) => theme.color.mutedForeground};

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: ${({ theme }) => theme.color.mutedForeground};
    opacity: 0.5;
  }
`;

// ── Assistant open methods ────────────────────────────────────────────────────
const AssistOpenCard = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  padding: 10px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};

  svg {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.primary};
  }
`;

// ── Bottom prev/next nav ──────────────────────────────────────────────────────
const BottomNav = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: ${({ theme }) => theme.spacing[10]};
  padding-top: ${({ theme }) => theme.spacing[6]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
`;

const PrevBtn = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  transition: color 150ms ease;

  &:hover {
    color: ${({ theme }) => theme.color.foreground};
  }
`;

const NextBtn = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.primary};
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;

  &:hover {
    text-decoration: underline;
  }
`;

const NextLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

// ── Inline badge for NEW, AI, etc ─────────────────────────────────────────────
const InlineBadge = styled.span`
  font-size: 0.5625rem;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 999px;
  background: ${({ theme }) => theme.color.success}20;
  color: ${({ theme }) => theme.color.success};
  vertical-align: middle;
  margin-left: 4px;
`;

// ── Section content ───────────────────────────────────────────────────────────
function OverviewSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={BookOpen} title="Welcome to Ledgr" />
      <BodyText>
        Ledgr is a practice management workspace built exclusively for Chartered Accountants in India.
        It brings together your clients, compliance deadlines, documents, tasks, and billing into one
        place — and layers AI on top so the repetitive parts run themselves.
      </BodyText>

      <FeatureGrid>
        {[
          { icon: Users,       title: 'Client Records',      desc: 'Permanent profiles with full history' },
          { icon: Calendar,    title: 'Compliance Calendar', desc: 'Auto-generated GST, TDS, ITR, ROC deadlines' },
          { icon: CheckSquare, title: 'Task Board',          desc: 'Kanban + Table view with drag-and-drop' },
          { icon: FileText,    title: 'Document Database',   desc: 'AI classifies and extracts data from any file' },
          { icon: Receipt,     title: 'Billing',             desc: 'Invoices with formatted digital receipts' },
          { icon: Sparkles,    title: 'AI Assistant',        desc: "Grounded in your firm's real data + CA law" },
        ].map(({ icon: Icon, title, desc }) => (
          <FeatureCard key={title}>
            <FeatureIconWrap><Icon /></FeatureIconWrap>
            <div>
              <CardTitle>{title}</CardTitle>
              <CardDesc>{desc}</CardDesc>
            </div>
          </FeatureCard>
        ))}
      </FeatureGrid>

      <QuickStartBanner>
        <QuickStartLabel>Quick start</QuickStartLabel>
        <QuickStartTitle>New to Ledgr? Do these 4 things first:</QuickStartTitle>
        <div>
          {[
            'Go to Clients → Add Client and create your first client',
            'Go to Compliance → Generate Deadlines to populate the calendar',
            'Upload a document to the Documents page and click Analyze',
            'Open the AI Assistant (bottom-right button) and ask a question',
          ].map((step, i) => (
            <QuickStartStep key={i} style={{ marginBottom: i < 3 ? 8 : 0 }}>
              <QNum>{i + 1}</QNum>
              <QText>{step}</QText>
            </QuickStartStep>
          ))}
        </div>
      </QuickStartBanner>
    </SectionSpace>
  );
}

function StatusSourceSection() {
  const OWNERS: { concept: string; owner: string; ownerLink: string; mirrors: string }[] = [
    {
      concept: 'GST return filed',
      owner: 'Filing Hub',
      ownerLink: '/filing',
      mirrors: 'The Deadlines calendar shows it read-only and flips to “Filed” automatically. Dashboard & Client Detail just reflect it.',
    },
    {
      concept: 'TDS / ITR / ROC deadlines',
      owner: 'Deadlines',
      ownerLink: '/compliance',
      mirrors: 'Marked filed on the Deadlines calendar (these have no Filing Hub workflow). Shown on Dashboard & Client Detail.',
    },
    {
      concept: 'Required document received / pending',
      owner: 'Documents',
      ownerLink: '/documents',
      mirrors: 'The onboarding checklist. “Pending” = a required document not yet received. It auto-flips to “Received” when a matching file is uploaded or accepted from WhatsApp; you can also set it by hand.',
    },
    {
      concept: 'Documents received for a filing period',
      owner: 'Filing Hub',
      ownerLink: '/filing',
      mirrors: 'A per-period readiness roll-up, auto-derived from the documents you accept. You can override it on the filing row if needed.',
    },
    {
      concept: 'WhatsApp document to review',
      owner: 'WhatsApp Hub',
      ownerLink: '/whatsapp',
      mirrors: '“To review” = a file a client sent that you haven’t accepted/rejected yet (NOT the same as the Documents “pending”). Accepting one files it and ticks off the matching required document.',
    },
    {
      concept: 'Invoice paid / unpaid',
      owner: 'Billing',
      ownerLink: '/billing',
      mirrors: 'Dashboard “unpaid invoices” and Client Detail are read-only reflections.',
    },
  ];
  return (
    <SectionSpace>
      <SectionHeading icon={GitBranch} title="Where each status lives" />
      <BodyText>
        Every status in Ledgr has exactly <strong>one screen where you change it</strong> — its “source of
        truth”. Everywhere else the same status is shown <strong>read-only</strong>, with a link back to the
        owner. Change it at the source and it updates everywhere automatically, so two screens can never
        disagree.
      </BodyText>

      <Stack gap={4}>
        {OWNERS.map((o) => (
          <FeatureCard key={o.concept}>
            <FeatureIconWrap><CheckCircle2 /></FeatureIconWrap>
            <div>
              <CardTitle>{o.concept}</CardTitle>
              <CardDesc>
                Edit in <Link to={o.ownerLink} style={{ color: 'var(--ledgr-primary)', fontWeight: 600 }}>{o.owner}</Link>. {o.mirrors}
              </CardDesc>
            </div>
          </FeatureCard>
        ))}
      </Stack>

      <Tip
        type="info"
        text="Rule of thumb: GST filing and document-readiness live in Filing Hub; per-file accept/reject lives in Documents; money lives in Billing; the Deadlines calendar is the single timeline that mirrors them all."
      />
    </SectionSpace>
  );
}

function DashboardSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={LayoutDashboard} title="Dashboard" link="/" linkLabel="Go to Dashboard" />
      <BodyText>
        Your dashboard shows a different view depending on your role. It refreshes automatically and is the first screen you see after logging in.
      </BodyText>

      <Stack gap={4}>
        {[
          {
            tone: 'gold' as const,
            role: 'Owner / CA Admin',
            items: [
              'Firm-wide stats: active clients, tasks done this week, monthly revenue, docs pending review',
              'AI Daily Brief — 4–6 line summary of what to focus on today, generated on demand',
              "Today's compliance deadlines and a list of overdue filings",
              'At-risk clients chip (deadlines within 3 days with no progress)',
            ],
          },
          {
            tone: 'blue' as const,
            role: 'Maintainer',
            items: [
              'My open/done/overdue task counts',
              'AI focus line (one-liner from the daily brief)',
              'My assigned tasks list',
              'Firm-wide overdue filings',
            ],
          },
          {
            tone: 'gray' as const,
            role: 'Staff / Employee',
            items: [
              'Personal task counters: Open, Done, Overdue',
              'My Tasks list — only tasks assigned to me',
              'Filing deadlines due today (firm-wide)',
            ],
          },
        ].map(({ tone, role, items }) => (
          <DashRoleCard key={role} $tone={tone}>
            <RoleBadge $tone={tone}>{role}</RoleBadge>
            <ul style={{ margin: 0, padding: 0 }}>
              {items.map((item) => (
                <BulletItem key={item}>
                  <ChevronRight />
                  {item}
                </BulletItem>
              ))}
            </ul>
          </DashRoleCard>
        ))}
      </Stack>

      <Tip type="info" text="The AI Daily Brief is generated fresh each time you click it. It reads your actual deadlines and tasks from the database — it doesn't hallucinate." />
    </SectionSpace>
  );
}

function ClientsSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Users} title="Clients" link="/clients" linkLabel="Go to Clients" />
      <BodyText>
        Each client gets a permanent record that builds history over time — every filing, task, document, invoice, and note is stored here and never lost.
      </BodyText>

      <Steps steps={[
        { num: 1, title: 'Add a client', desc: 'Click "Add Client" → fill in name, type (Individual/Pvt Ltd/LLP/…), PAN, GSTIN, email, phone.' },
        { num: 2, title: 'Set their compliance profile', desc: 'Tick which obligations apply — GST, TDS, ITR type, ROC, audit. This drives auto-generated deadlines.' },
        { num: 3, title: 'Generate deadlines', desc: 'Go to Compliance → "Generate Deadlines" (or click the button per-client). The calendar fills in automatically.' },
        { num: 4, title: 'Use the 6 tabs', desc: 'Click any client to open: History · Deadlines · Tasks · Documents · Notes · Messages.' },
      ]} />

      <InfoCard>
        <InfoCardHeader>Client detail tabs</InfoCardHeader>
        {[
          { icon: CheckSquare, name: 'History',   desc: 'Append-only timeline of every action (filings, tasks, documents, invoices, notes)' },
          { icon: Calendar,    name: 'Deadlines', desc: 'All compliance events for this client with status chips and mark-as-filed button' },
          { icon: CheckSquare, name: 'Tasks',     desc: 'All tasks linked to this client' },
          { icon: FileText,    name: 'Documents', desc: 'All uploaded files with AI summaries' },
          { icon: FileText,    name: 'Notes',     desc: 'Running free-text notes, timestamped' },
          { icon: Mail,        name: 'Messages',  desc: 'Draft, review, and log client communications' },
        ].map(({ icon: Icon, name, desc }) => (
          <InfoCardRow key={name}>
            <Icon />
            <div>
              <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{name}</span>
              <span style={{ fontSize: '0.875rem', color: 'inherit', opacity: 0.7 }}> — {desc}</span>
            </div>
          </InfoCardRow>
        ))}
      </InfoCard>

      <Tip type="tip" text="Tags on clients (e.g. 'priority', 'new', 'audit') are searchable. Use them to quickly filter large client lists." />
    </SectionSpace>
  );
}

function ComplianceSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Calendar} title="Compliance Calendar" link="/compliance" linkLabel="Go to Compliance" />
      <BodyText>
        The deadline engine auto-generates every statutory filing date for the current financial year based on each client's compliance profile. No manual entry needed.
      </BodyText>

      <ChipGrid>
        {['GSTR-1 (11th)', 'GSTR-3B (20th)', 'TDS Payment (7th)', 'TDS Returns (Quarterly)', 'Advance Tax (4 dates)', 'ITR (31 Jul / 31 Oct)', 'Tax Audit (30 Sep)', 'ROC AOC-4 / MGT-7', 'LLP Form 11 / 8', 'GSTR-9 Annual'].map((r) => (
          <GridChip key={r}>{r}</GridChip>
        ))}
      </ChipGrid>

      <Steps steps={[
        { num: 1, title: 'Generate deadlines', desc: 'Click "Generate Deadlines" at the top of the Compliance page. This runs for all clients at once.' },
        { num: 2, title: 'Switch views', desc: '"List" shows all events sortable by date/status. "Calendar" shows a month grid with colour-coded days.' },
        { num: 3, title: 'Filter by status', desc: 'Use the status dropdown: Upcoming / Due Today / Overdue / Filed.' },
        { num: 4, title: 'Mark as filed', desc: 'Click the ✓ checkmark on any event → it turns green and logs to the client timeline. You can attach a proof document.' },
        { num: 5, title: 'Edit a date', desc: 'Click any event title to edit the due date (useful when the government extends deadlines).' },
      ]} />

      <Tip type="warning" text="Due dates are indicative. The government frequently extends deadlines via notifications. Always verify against gst.gov.in, incometax.gov.in, and mca.gov.in before advising clients." />
    </SectionSpace>
  );
}

function TasksSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={CheckSquare} title="Tasks" link="/tasks" linkLabel="Go to Tasks" />
      <BodyText>
        A Notion-style task manager with three views. Tasks can be linked to clients, projects, and multiple team members.
      </BodyText>

      <Stack gap={3}>
        {[
          { icon: GripVertical, title: 'Board (Kanban)', desc: 'Drag cards between columns: To Do → In Progress → Waiting on Client → Done. Drag the grip handle on the left of each card.' },
          { icon: Table,        title: 'Table (List)',   desc: 'All tasks in a sortable table. Click any row to open the detail panel. Good for a quick status sweep.' },
          { icon: AlertTriangle,title: 'Backlog',        desc: 'All overdue tasks sorted by risk. Click "AI Catch-up Plan" to get a penalty-ranked prioritised order.' },
        ].map(({ icon: Icon, title, desc }) => (
          <FeatureCard key={title}>
            <FeatureIconWrap style={{ width: 28, height: 28 }}><Icon /></FeatureIconWrap>
            <div>
              <CardTitle>{title}</CardTitle>
              <CardDesc style={{ fontSize: '0.875rem' }}>{desc}</CardDesc>
            </div>
          </FeatureCard>
        ))}
      </Stack>

      <div>
        <CardTitle style={{ marginBottom: 8 }}>Task properties (click any task to open its detail panel)</CardTitle>
        <PropertyGrid>
          {[
            ['Status',    'To Do / In Progress / Waiting on Client / Done'],
            ['Priority',  'Low / Medium / High / Urgent (colour-coded)'],
            ['Assignees', 'Multi-select — assign to multiple team members'],
            ['Project',   'Group tasks under a project for filtered views'],
            ['Tags',      'Comma-separated; searchable'],
            ['Checklist', 'Sub-tasks inside a task with checkboxes'],
            ['Due Date',  'Calendar date picker'],
            ['Billable',  'Flag for invoice generation'],
          ].map(([prop, desc]) => (
            <PropertyCard key={prop}>
              <PropTitle>{prop}</PropTitle>
              <PropDesc>{desc}</PropDesc>
            </PropertyCard>
          ))}
        </PropertyGrid>
      </div>

      <Tip type="tip" text="Assigned tasks show up in the assignee's Staff Dashboard under 'My Tasks'. They see only their own work — not the full firm backlog." />
    </SectionSpace>
  );
}

function DocumentsSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={FileText} title="Documents" link="/documents" linkLabel="Go to Documents" />
      <BodyText>
        The Documents page is one <strong>per-client workspace</strong>. Pick a client on the left; the
        right side shows everything about their documents in one place — the <strong>required-document
        checklist</strong> (what you still need) and their <strong>uploaded files</strong> (what you have),
        with AI classification and field extraction. (This replaces the old separate "Library" and
        "Collection Tracker" tabs — they're now one screen.)
      </BodyText>

      <Steps steps={[
        { num: 1, title: 'Pick a client on the left', desc: 'The list shows each client with their file count, tracked-document count, and how many required documents are still pending.' },
        { num: 2, title: 'See what is required', desc: 'The "Required documents" section lists the documents expected from that client (set at onboarding), grouped by service, with a Received/Pending status and a Remind button.' },
        { num: 3, title: 'Upload a file', desc: 'Click Upload in the client header. Supports PDF, PNG/JPG, XLSX, DOCX, CSV, TXT and more. AI classifies it and extracts key fields automatically.' },
        { num: 4, title: 'Open a file’s Details', desc: 'Click any uploaded file → the Details dialog shows AI Summary, Extracted Data (editable), Open file, Re-analyze and Delete.' },
        { num: 5, title: 'Required items tick themselves off', desc: 'When an uploaded file is classified as a required document (e.g. a bank statement), the matching checklist item flips to Received automatically. You can also link it manually from the Details dialog.' },
      ]} />

      <InfoCard>
        <InfoCardHeader>Document types AI recognises</InfoCardHeader>
        <div style={{ padding: 12 }}>
          <PropertyGrid>
            {[
              ['GST Notice',            'Extracts GSTIN, notice type, reference no., reply deadline'],
              ['Form 16',               'Extracts PAN, TAN, gross salary, total TDS'],
              ['Invoice',               'Extracts vendor, GSTIN, amount, tax, date'],
              ['Bank Statement',        'Extracts account no. (last 4), period, balances'],
              ['ITR Acknowledgement',   'Extracts PAN, AY, return type, filing date'],
              ['Financial Statement',   'Extracts turnover, profit, key ratios'],
              ['PAN Card',              'Extracts PAN number, name, DOB'],
              ['TDS Certificate',       'Extracts deductor TAN, deductee PAN, amounts'],
            ].map(([type, fields]) => (
              <PropertyCard key={type}>
                <PropTitle>{type}</PropTitle>
                <PropDesc style={{ fontSize: '0.6875rem', lineHeight: 1.4 }}>{fields}</PropDesc>
              </PropertyCard>
            ))}
          </PropertyGrid>
        </div>
      </InfoCard>

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} style={{ color: '#10b981' }} />
            Required documents &amp; “pending”
          </CardTitle>
          <BodyText>
            Each client’s required-document list is created at onboarding from their compliance services
            (GST, TDS, ITR, ROC…). “Pending” means a <strong>required document not yet received</strong> —
            so it’s always an accurate picture of what to chase. Items move to <strong>Received</strong>
            automatically when a matching file is uploaded or accepted from WhatsApp, or you can set the
            status by hand. Use <strong>Remind pending</strong> to nudge the client for everything still missing.
          </BodyText>
        </div>
      </InfoCard>

      <Tip type="info" text="“Pending” here = required documents not yet received (the onboarding checklist). It is NOT the same as the WhatsApp Hub’s “to review”, which means files a client has sent that you haven’t accepted/rejected yet." />
      <Tip type="warning" text="AI-extracted data is advisory. Always verify figures against original documents before filing returns or advising clients." />
    </SectionSpace>
  );
}

function BillingSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Receipt} title="Billing & Invoices" link="/billing" linkLabel="Go to Billing" />
      <BodyText>
        Create invoices, track payment status, and export a formatted digital receipt that looks like a real CA invoice — not a plain text document.
      </BodyText>

      <Steps steps={[
        { num: 1, title: 'Create an invoice', desc: 'Click "New Invoice" → select client → add description, quantity, rate. GST % is calculated automatically.' },
        { num: 2, title: 'Review the total', desc: 'Subtotal, CGST (9%), SGST (9%) and grand total are shown live as you type.' },
        { num: 3, title: 'Edit or delete any time', desc: 'Use the ⋯ menu on a row (or the Edit / Delete buttons in the By Client view) to modify line items, amounts and number, or remove an invoice entirely.' },
        { num: 4, title: 'Print / Save as PDF', desc: 'Open an invoice → click Print / Save PDF. The browser opens a formatted receipt ready to save or print.' },
        { num: 5, title: 'Mark as Paid', desc: 'Change status to Paid and enter the payment date. The Admin payment tracker updates automatically.' },
        { num: 6, title: 'Send on WhatsApp', desc: 'From the ⋯ menu, send the invoice (with an optional UPI pay link) straight to the client’s WhatsApp.' },
      ]} />

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} style={{ color: '#10b981' }} />
            By Client view
          </CardTitle>
          <BodyText>
            The <strong>By Client</strong> tab is a per-client collections workspace: pick a client on the
            left to see their total billed / collected / outstanding, then their invoices grouped by status
            (Overdue · Outstanding · Draft · Paid). Send a consolidated payment reminder, mark paid, edit or
            delete — all in one place.
          </BodyText>
        </div>
      </InfoCard>

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle>Invoice receipt includes</CardTitle>
          <CheckList>
            {['Firm name, CA name, ICAI membership no.', 'Firm GSTIN + address', 'Client name + GSTIN', 'Invoice number + issue/due dates', 'Line items table', 'Subtotal, CGST 9%, SGST 9%, Total', 'Paid badge with payment date', 'Ledgr branding + legal note'].map(f => (
              <CheckItem key={f}><CheckCircle2 />{f}</CheckItem>
            ))}
          </CheckList>
        </div>
      </InfoCard>

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Repeat size={16} style={{ color: '#3b82f6' }} />
            Recurring Billing
          </CardTitle>
          <BodyText>
            Set up automatic recurring charges for clients on monthly, quarterly, or annual billing cycles. When a billing is due, generate an invoice with one click. Pause or resume any time.
          </BodyText>
        </div>
      </InfoCard>

      <Tip type="tip" text="Set your firm's GSTIN and address in Settings → Firm Profile. These appear on every invoice automatically." />
    </SectionSpace>
  );
}

function FilingHubSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={BarChart3} title="GST Filing Hub" link="/filing" linkLabel="Go to Filing Hub" />
      <BodyText>
        The Filing Hub is your central command for GST filing cycles. Track document collection, filing status, send bulk reminders, and monitor escalations — all in one place.
      </BodyText>

      <Steps steps={[
        { num: 1, title: 'Generate Cycles', desc: 'Click "Generate Cycles" to create filing entries for all GST clients for the current period. Cycles are created per client per frequency (monthly/quarterly/annual).' },
        { num: 2, title: 'Track Document Status', desc: 'For each client, mark documents as Not Received, Received, or Verified. Click the doc status to change it.' },
        { num: 3, title: 'Advance Filing Status', desc: 'Click the status badge to change it: Pending Data → Data Requested → Data Received → Data Verified → Filing in Progress → Filed.' },
        { num: 4, title: 'Send Bulk Reminders', desc: 'Select multiple clients with checkboxes, then click "Bulk Reminder" to send WhatsApp or email reminders to all of them at once.' },
        { num: 5, title: 'Monitor Escalations', desc: 'Clients with 2+ reminders without response are flagged for escalation. The reminder count shows in the Reminders column with a warning icon.' },
      ]} />

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Send size={16} style={{ color: '#22c55e' }} />
            Communication Tracking
          </CardTitle>
          <CheckList>
            {['WhatsApp and Email channels', 'Message history per filing cycle', 'Response tracking & timestamps', 'Auto-escalation after 2 reminders', 'Reminder templates (customizable)', 'Bulk messaging to all selected clients'].map(f => (
              <CheckItem key={f}><CheckCircle2 />{f}</CheckItem>
            ))}
          </CheckList>
        </div>
      </InfoCard>

      <Tip type="info" text="The Filing Hub tracks documents linked to each filing cycle. Upload documents from the Documents page and they auto-link to the relevant cycle." />
      <Tip type="tip" text="Use the priority filter to focus on high-priority clients first. Clients with overdue documents are highlighted automatically." />
    </SectionSpace>
  );
}

function WhatsAppSetupSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={MessageSquare} title="WhatsApp Setup" link="/whatsapp" linkLabel="Go to WhatsApp Hub" />
      <BodyText>
        Connect your WhatsApp Business number so clients can send documents straight to Ledgr — they
        land in your review queue, you accept or reject (rejections auto-reply with your reason), and
        reminders + invoices go out automatically. Everything in Ledgr is already built; you're just
        linking your own WhatsApp account. Plan for ~45–60 minutes, plus a short wait for Meta to
        approve your message templates.
      </BodyText>

      <Tip type="warning" text="A phone number can only be on the WhatsApp Business APP or the Cloud API — not both. Use a dedicated/spare number for Ledgr so your staff keep using the existing number on their phones." />

      <Steps steps={[
        { num: 1, title: 'Create a Meta Business account', desc: 'Go to business.facebook.com → Create account → enter your firm name + email. No Facebook page or posts needed.' },
        { num: 2, title: 'Create a Developer App + add WhatsApp', desc: 'developers.facebook.com → My Apps → Create App → type "Business" → in the product list, find WhatsApp → Set up. You instantly get a free test number + temporary token.' },
        { num: 3, title: 'Add your real business number', desc: 'WhatsApp → API Setup → Add phone number → verify by SMS/call. After this, the number belongs to Ledgr and can no longer be opened in the WhatsApp app.' },
        { num: 4, title: 'Collect your 4 credentials', desc: 'Phone number ID + WABA ID (API Setup page), App Secret (App Settings → Basic), and a PERMANENT access token (Business Settings → System Users → add "Ledgr" admin → assign app + WhatsApp account → Generate token with whatsapp_business_messaging + whatsapp_business_management, expiry Never).' },
        { num: 5, title: 'Create + submit message templates', desc: 'WhatsApp → Message Templates → Create (category: Utility). Add doc_reminder, invoice_notice, doc_rejected. Meta usually approves Utility templates in minutes to a few hours.' },
        { num: 6, title: 'Enter credentials into Ledgr (self-serve)', desc: 'In the app, open Settings → WhatsApp → "Enter WhatsApp credentials" and paste your access token, phone-number-id, app secret and a verify token (a phrase you choose). Your token is encrypted and never shown again. Then turn on Enable + Auto-reminders. No server/.env access needed — each firm connects its own number. (If your provider enabled Meta Embedded Signup, you’ll instead see a one-click "Connect with WhatsApp" button.)' },
        { num: 7, title: 'Point Meta’s webhook at Ledgr', desc: 'WhatsApp → Configuration → Webhook → Callback URL = the one shown in Settings → WhatsApp (copy button), Verify token = the verify token you just typed → Verify and save → Subscribe to the "messages" field.' },
        { num: 8, title: 'Test it', desc: 'Send a PDF from a phone (whose number matches a client’s mobile in Ledgr) to your business number → it appears in the WhatsApp Hub within seconds, marked "to review". Accept or reject it.' },
      ]} />

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle>The 4 values you enter in Settings → WhatsApp — and where each comes from</CardTitle>
          <CheckList>
            {[
              'Phone number ID → WhatsApp ▸ API Setup (under your number)',
              'Access token → Business Settings ▸ System Users ▸ Generate token (never-expire)',
              'App secret → App Settings ▸ Basic ▸ App Secret',
              'Verify token → you invent it; paste the same value into Meta’s webhook',
            ].map(f => (<CheckItem key={f}><CheckCircle2 />{f}</CheckItem>))}
          </CheckList>
        </div>
      </InfoCard>

      <InfoCard>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CardTitle>What it costs</CardTitle>
          <CheckList>
            {[
              'The Cloud API itself: free — no platform fee',
              'Receiving documents + replying within 24h: free',
              'Reminders / invoices / rejections (Utility templates): ~₹0.10–0.15 each in India',
              'Reminding 100 clients monthly ≈ ₹10–15/month total',
            ].map(f => (<CheckItem key={f}><CheckCircle2 />{f}</CheckItem>))}
          </CheckList>
        </div>
      </InfoCard>

      <Tip type="tip" text="Want to test before deploying? Run `ngrok http 8000` on your machine to get a temporary public HTTPS URL, and use that as the webhook Callback URL. The full step-by-step lives in WHATSAPP_SETUP.md in the project." />
      <Tip type="info" text="Until you connect Meta, the WhatsApp Hub runs in mock mode with a 'Simulate incoming' button so you can test the whole review → accept/reject flow without a live number." />
      <Tip type="info" text="The Hub has two views: 'By client' (pick a client, review their documents grouped by status) and 'All documents' (one global table with a status filter, for fast triage). 'To review' = files a client sent that you haven't accepted yet — different from the Documents page 'pending' (required documents not yet received)." />
    </SectionSpace>
  );
}

function MessagesSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Mail} title="Client Messages" />
      <BodyText>
        Draft, review, and log communications to clients. The AI writes the first draft — you review and send it via your own email / WhatsApp. Every sent message is logged in the client's timeline.
      </BodyText>

      <Steps steps={[
        { num: 1, title: 'Open a client → Messages tab', desc: 'Found in the client detail page alongside History, Tasks, Documents, etc.' },
        { num: 2, title: 'Click "New Message"', desc: 'Choose channel (Email / WhatsApp / SMS) and message type.' },
        { num: 3, title: 'Add context for the AI', desc: 'E.g. "GSTR-3B for April filed, tax ₹12,400 paid" or "Invoice #003 ₹17,700 due 15 Jun".' },
        { num: 4, title: 'Click "AI Draft"', desc: 'The AI writes a professional message tailored to the channel and trigger. Review and edit.' },
        { num: 5, title: 'See the live preview', desc: 'WhatsApp shows a green bubble. Email shows blue with subject. SMS shows char count / 160.' },
        { num: 6, title: 'Save Draft → Send manually → Mark as Sent', desc: 'Ledgr logs the communication. The AI never sends automatically.' },
      ]} />

      <FeatureGrid>
        {[
          { trigger: 'Work Completed',    desc: 'Tell the client their filing is done' },
          { trigger: 'Payment Reminder',  desc: 'Chase an outstanding invoice' },
          { trigger: 'Document Request',  desc: 'Ask for documents needed for filing' },
          { trigger: 'Custom',            desc: 'Write your own message with AI help' },
        ].map(({ trigger, desc }) => (
          <FeatureCard key={trigger}>
            <div>
              <CardTitle>{trigger}</CardTitle>
              <CardDesc>{desc}</CardDesc>
            </div>
          </FeatureCard>
        ))}
      </FeatureGrid>

      <Tip type="warning" text="Ledgr never sends messages automatically. It only drafts them. You must copy-paste to WhatsApp or send via your email client, then click 'Mark Sent' to log it." />
    </SectionSpace>
  );
}

function AssistantSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Sparkles} title="AI Assistant" />
      <BodyText>
        The AI Assistant is grounded in your firm's real data — it queries your actual clients, deadlines, and tasks before answering. It also knows Indian CA law and can answer compliance FAQs.
      </BodyText>

      <div>
        <CardTitle style={{ marginBottom: 8 }}>How to open it</CardTitle>
        <FeatureGrid>
          <AssistOpenCard>
            <MessageSquare />
            <span>Click the dark green circle button at the bottom-right of any page</span>
          </AssistOpenCard>
          <AssistOpenCard>
            <MessageSquare />
            <span>Click "AI Assistant" in the sidebar bottom section</span>
          </AssistOpenCard>
        </FeatureGrid>
      </div>

      <div>
        <CardTitle style={{ marginBottom: 8 }}>Try asking these questions</CardTitle>
        <Stack gap={2}>
          {[
            'Which clients have GST due in the next 7 days?',
            'Summarize everything pending for Sharma Traders',
            'What is the late fee for GSTR-3B under GST Act?',
            'What is Section 234E of Income Tax Act?',
            "Draft a reminder for clients who haven't sent documents",
            "What's my backlog risk this week?",
            'Which clients have outstanding invoices?',
            'What are the TDS deduction limits under Section 194C?',
          ].map((q) => (
            <SuggestionPill key={q}>
              <ChevronRight /> {q}
            </SuggestionPill>
          ))}
        </Stack>
      </div>

      <div>
        <CardTitle style={{ marginBottom: 8 }}>Resizing the panel</CardTitle>
        <BodyText>Drag the thin left edge of the assistant panel to resize it from 320px to 720px. Width is saved automatically.</BodyText>
      </div>

      <div>
        <CardTitle style={{ marginBottom: 8 }}>Upload a document from chat</CardTitle>
        <BodyText>Click the paperclip icon in the chat footer to upload a file. The AI will suggest which client it belongs to. Then go to Documents to assign and analyze it properly.</BodyText>
      </div>

      <Tip type="info" text="The AI copilot is read-only — it never creates, deletes, or modifies data from the chat window. All writes require you to confirm in the main UI." />
      <Tip type="warning" text="Always verify statutory rates, dates, and legal advice against official CBDT / GST / MCA portals before filing or advising clients. AI responses are advisory." />
    </SectionSpace>
  );
}

function AdminSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Shield} title="Admin Panel" link="/admin" linkLabel="Go to Admin" />
      <BodyText>
        Accessible only to <strong>Owners</strong>. Manage your team, track employee performance, and get a real-time view of outstanding payments across all clients.
      </BodyText>

      <Stack gap={4}>
        <div>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Users size={16} /> Team Management
          </CardTitle>
          <Steps steps={[
            { num: 1, title: 'Add a team member', desc: 'Click "Add Member" → enter name, email, password, role (Staff / Maintainer / Owner).' },
            { num: 2, title: 'Edit role or name', desc: 'Click the pencil icon on any team member card.' },
            { num: 3, title: 'View employee profile', desc: 'Click any card to open /admin/staff/:id — shows tasks done, tasks pending, and firm activity history.' },
            { num: 4, title: 'Remove a member', desc: 'Click the trash icon → confirm. Their data (tasks, documents) is preserved but they lose login access.' },
          ]} />
        </div>

        <div>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Banknote size={16} /> Salary Management
          </CardTitle>
          <BodyText>
            The Salary tab lets you add salary records per employee per month. Track gross salary, deductions, net pay, and payment status (Pending / Paid / On Hold). Use the dropdown menu on each record to change status. Filter by month or status, and search by employee name.
          </BodyText>
        </div>

        <div>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <IndianRupee size={16} /> Payment Tracker
          </CardTitle>
          <BodyText>
            The Payments tab shows every client with: total billed, total collected, outstanding amount, and collection rate (progress bar). Sorted by highest outstanding first.
          </BodyText>
        </div>
      </Stack>

      <Tip type="tip" text="From Settings → Team, clicking any team member row (owner only) takes you to their employee profile — same as Admin → Team." />
    </SectionSpace>
  );
}

function SettingsSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={Settings} title="Settings" link="/settings" linkLabel="Go to Settings" />
      <Stack gap={4}>
        {[
          {
            tab: 'Firm Profile',
            items: ['Firm name, CA name, ICAI membership number', 'GSTIN (appears on all invoices)', 'Office address', 'These details print on every invoice receipt'],
          },
          {
            tab: 'Team',
            items: ['See all team members with colour-coded role badges', 'Owners can click any row to open the employee profile', '"Manage in Admin →" link takes you to full team management'],
          },
          {
            tab: 'WhatsApp',
            items: ['Connect your firm’s own WhatsApp Business number (one-click "Connect with WhatsApp", or enter Meta Cloud API credentials manually)', 'Your access token is encrypted and never shown again — only a masked last-4', 'Shows the exact webhook Callback URL to paste into Meta (with a copy button)', 'Toggle Enable WhatsApp + Auto-send reminders, set your display number'],
          },
          {
            tab: 'Data Management',
            items: ['Select a client → Export Data (downloads JSON with all records)', 'Archive client (soft-delete — hidden from active views, recoverable)', 'Permanently Delete — two-step: type client name + confirm modal. Cascades all records, writes AuditLog.'],
          },
          {
            tab: 'Audit Log',
            items: ['Owner-only. Shows every destructive action (archive/delete) with actor, timestamp, and detail.'],
          },
        ].map(({ tab, items }) => (
          <div key={tab}>
            <CardTitle style={{ marginBottom: 6 }}>{tab} tab</CardTitle>
            <ul style={{ margin: 0, padding: 0 }}>
              {items.map((item) => (
                <BulletItem key={item}>
                  <ChevronRight />
                  {item}
                </BulletItem>
              ))}
            </ul>
          </div>
        ))}
      </Stack>

      <Tip type="warning" text="Permanent deletion is irreversible. Always use Export Data first to download a JSON backup of the client's records." />
    </SectionSpace>
  );
}

function RolesSection() {
  return (
    <SectionSpace>
      <SectionHeading icon={UserCheck} title="Roles & Permissions" />

      <Stack gap={3}>
        {[
          {
            tone: 'gold' as const,
            role: 'Owner',
            can: [
              'All pages and features',
              'Admin panel (team management, payment tracker)',
              'Hard-delete clients with two-step confirmation',
              'View audit log',
              'Assign roles to team members',
            ],
            cannot: [] as string[],
          },
          {
            tone: 'blue' as const,
            role: 'Maintainer',
            can: [
              'All client, compliance, task, document and billing pages',
              'Delete documents (not just view)',
              'Firm-wide backlog view on dashboard',
            ],
            cannot: ['Admin panel', 'Hard-delete clients', 'Audit log'],
          },
          {
            tone: 'gray' as const,
            role: 'Staff',
            can: [
              'View all clients, compliance, documents, billing',
              'Create and update tasks',
              'Edit AI-extracted document fields',
              'Staff-only dashboard (own tasks only)',
            ],
            cannot: ['Delete documents', 'Admin panel', 'Hard-delete clients', 'Audit log'],
          },
        ].map(({ tone, role, can, cannot }) => (
          <RoleCard key={role} $tone={tone}>
            <RoleBadge $tone={tone}>{role}</RoleBadge>
            <PermGrid>
              {can.length > 0 && (
                <div>
                  <PermLabel $type="can">Can do</PermLabel>
                  <ul style={{ margin: 0, padding: 0 }}>
                    {can.map((c) => (
                      <PermItem key={c}>
                        <CheckCircle2 style={{ color: 'currentColor' }} />
                        {c}
                      </PermItem>
                    ))}
                  </ul>
                </div>
              )}
              {cannot.length > 0 && (
                <div>
                  <PermLabel $type="cannot">Cannot do</PermLabel>
                  <ul style={{ margin: 0, padding: 0 }}>
                    {cannot.map((c) => (
                      <PermItem key={c}>
                        <Lock style={{ color: 'currentColor' }} />
                        {c}
                      </PermItem>
                    ))}
                  </ul>
                </div>
              )}
            </PermGrid>
          </RoleCard>
        ))}
      </Stack>

      <Tip type="tip" text="Only the firm Owner can change roles. Go to Admin → Team → edit a member to reassign their role." />
    </SectionSpace>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function GuidePage() {
  const [active, setActive] = useState('overview');
  const [search, setSearch]  = useState('');

  const filtered = SECTIONS.filter(s =>
    !search || s.title.toLowerCase().includes(search.toLowerCase())
  );

  const CONTENT: Record<string, React.ReactNode> = {
    overview:   <OverviewSection />,
    status:     <StatusSourceSection />,
    dashboard:  <DashboardSection />,
    clients:    <ClientsSection />,
    compliance: <ComplianceSection />,
    tasks:      <TasksSection />,
    documents:  <DocumentsSection />,
    billing:    <BillingSection />,
    filing:     <FilingHubSection />,
    whatsapp:   <WhatsAppSetupSection />,
    messages:   <MessagesSection />,
    assistant:  <AssistantSection />,
    admin:      <AdminSection />,
    settings:   <SettingsSection />,
    roles:      <RolesSection />,
  };

  return (
    <PageShell>
      {/* ── Left nav ── */}
      <Sidebar>
        <SidebarHeader>
          <SidebarBrand>
            <BookOpen size={16} />
            <span>User Guide</span>
          </SidebarBrand>
          <SearchWrap>
            <Search size={14} />
            <SearchInput
              type="text"
              placeholder="Search…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </SearchWrap>
        </SidebarHeader>

        <SidebarNav>
          {filtered.map(({ id, icon: Icon, title }) => (
            <NavBtn
              key={id}
              $active={active === id}
              onClick={() => { setActive(id); setSearch(''); }}
            >
              <Icon />
              <span>{title}</span>
            </NavBtn>
          ))}
        </SidebarNav>

        <SidebarFooter>
          <Link to="/support">
            <Bell size={14} /> Raise a support ticket
          </Link>
        </SidebarFooter>
      </Sidebar>

      {/* ── Content ── */}
      <ContentMain>
        <ContentInner>
          {/* Mobile section selector */}
          <MobileSelect value={active} onChange={e => setActive(e.target.value)}>
            {SECTIONS.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
          </MobileSelect>

          {CONTENT[active] ?? <BodyText>Select a section from the menu.</BodyText>}

          {/* Bottom navigation */}
          <BottomNav>
            {(() => {
              const idx  = SECTIONS.findIndex(s => s.id === active);
              const prev = SECTIONS[idx - 1];
              const next = SECTIONS[idx + 1];
              return (
                <>
                  {prev ? (
                    <PrevBtn onClick={() => setActive(prev.id)}>← {prev.title}</PrevBtn>
                  ) : <div />}
                  {next ? (
                    <NextBtn onClick={() => setActive(next.id)}>
                      {next.title} <ArrowRight size={14} />
                    </NextBtn>
                  ) : (
                    <NextLink to="/support">
                      Get help <ArrowRight size={14} />
                    </NextLink>
                  )}
                </>
              );
            })()}
          </BottomNav>
        </ContentInner>
      </ContentMain>
    </PageShell>
  );
}
