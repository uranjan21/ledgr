import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import {
  LayoutDashboard, Users, Calendar, FileText,
  Receipt, Sparkles, BarChart3, CheckCircle2,
  AlertTriangle, ArrowRight, ExternalLink, BookOpen,
  Search, TrendingUp, Clock, Shield, Zap, Brain,
  Star, Rocket, ChevronRight, IndianRupee,
  Bell, Lock, RefreshCw, FileCheck, UserCheck,
  MessageSquare, BarChart2, Globe, Layers,
  CheckSquare, GitBranch, Cpu, Mail,
} from 'lucide-react';
import { Stack, Badge } from '@ledgr/ui';
import { palette } from '@/theme/tokens';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Section {
  id: string;
  icon: React.ElementType;
  title: string;
  badge?: string;
  badgeColor?: 'primary' | 'info' | 'success' | 'warning' | 'accent';
}

// ── Nav sections ──────────────────────────────────────────────────────────────
const SECTIONS: Section[] = [
  { id: 'overview',    icon: BookOpen,        title: 'What is Ledgr?' },
  { id: 'dashboard',   icon: LayoutDashboard, title: 'Dashboard' },
  { id: 'clients',     icon: Users,           title: 'Client Management' },
  { id: 'compliance',  icon: Calendar,        title: 'Compliance Tracker' },
  { id: 'filing',      icon: BarChart3,       title: 'Filing Hub' },
  { id: 'documents',   icon: FileText,        title: 'Documents' },
  { id: 'billing',     icon: Receipt,         title: 'Billing' },
  { id: 'ai',          icon: Sparkles,        title: 'AI Assistant',    badge: 'AI', badgeColor: 'primary' },
  { id: 'benefits',    icon: TrendingUp,      title: 'Why Ledgr?' },
  { id: 'roadmap',     icon: Rocket,          title: 'Roadmap',         badge: 'Coming', badgeColor: 'info' },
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

  svg { color: ${({ theme }) => theme.color.primary}; }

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
    width: 14px;
    height: 14px;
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

  &::placeholder { color: ${({ theme }) => theme.color.mutedForeground}; }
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

  @media (min-width: 768px) { display: none; }
`;

// ── Section scaffolding ───────────────────────────────────────────────────────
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

  &:hover { text-decoration: underline; }
`;

const BodyText = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: 1.65;
  margin: 0;
`;

// ── Callout ───────────────────────────────────────────────────────────────────
const CalloutWrap = styled.div<{ $type: 'tip' | 'warning' | 'info' | 'success' }>`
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
      case 'success':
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

function Callout({ type, text }: { type: 'tip' | 'warning' | 'info' | 'success'; text: string }) {
  const icons = {
    tip:     <CheckCircle2 />,
    success: <CheckCircle2 />,
    warning: <AlertTriangle />,
    info:    <Sparkles />,
  };
  return (
    <CalloutWrap $type={type}>
      {icons[type]}
      <span>{text}</span>
    </CalloutWrap>
  );
}

// ── Feature grid ──────────────────────────────────────────────────────────────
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

const FCardTitle = styled.p`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 2px;
`;

const FCardDesc = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  line-height: 1.5;
`;

// ── Info card (table-like rows) ───────────────────────────────────────────────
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

  &:hover { background: ${({ theme }) => theme.color.muted}60; }

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.mutedForeground};
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const RowLabel = styled.p`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 2px;
`;

const RowDesc = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  line-height: 1.5;
`;

// ── Metric strip ──────────────────────────────────────────────────────────────
const MetricStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.xl};
  overflow: hidden;

  @media (min-width: 480px) {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const MetricCell = styled.div`
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[3]}`};
  text-align: center;
  border-right: 1px solid ${({ theme }) => theme.color.border};

  &:last-child { border-right: none; }

  @media (max-width: 480px) {
    &:nth-child(2) { border-right: none; }
    &:nth-child(3) { border-top: 1px solid ${({ theme }) => theme.color.border}; }
    &:nth-child(4) { border-top: 1px solid ${({ theme }) => theme.color.border}; }
  }
`;

const MetricVal = styled.p`
  font-size: 1.5rem;
  font-weight: 800;
  color: ${({ theme }) => theme.color.primary};
  margin: 0 0 2px;
  line-height: 1;
`;

const MetricLabel = styled.p`
  font-size: 0.7rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  text-transform: uppercase;
  letter-spacing: 0.04em;
`;

// ── Hero banner ───────────────────────────────────────────────────────────────
const HeroBanner = styled.div`
  border-radius: ${({ theme }) => theme.radius.xl};
  background: linear-gradient(135deg, ${palette.teal[800]} 0%, #0f4f3d 60%, #1a6b52 100%);
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[6]}`};
  color: #fff;
  position: relative;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    top: -40px;
    right: -40px;
    width: 180px;
    height: 180px;
    border-radius: 50%;
    background: ${palette.gold[200]}15;
  }
`;

const HeroEyebrow = styled.p`
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${palette.gold[200]};
  margin: 0 0 8px;
`;

const HeroTitle = styled.h1`
  font-size: 1.5rem;
  font-weight: 800;
  color: #fff;
  margin: 0 0 10px;
  line-height: 1.25;
`;

const HeroSub = styled.p`
  font-size: 0.875rem;
  color: #ffffffcc;
  line-height: 1.6;
  margin: 0 0 ${({ theme }) => theme.spacing[5]};
  max-width: 480px;
`;

const HeroPillRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const HeroPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ffffff18;
  border: 1px solid #ffffff30;
  color: #fff;

  svg {
    width: 12px;
    height: 12px;
    color: ${palette.gold[200]};
  }
`;

// ── Compare row (before / after) ──────────────────────────────────────────────
const CompareGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const CompareCard = styled.div<{ $variant: 'before' | 'after' }>`
  border-radius: ${({ theme }) => theme.radius.xl};
  border: 1px solid;
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: 0.8125rem;

  ${({ $variant, theme }) =>
    $variant === 'before'
      ? css`
          background: ${theme.color.destructive}08;
          border-color: ${theme.color.destructive}30;
        `
      : css`
          background: ${theme.color.success}08;
          border-color: ${theme.color.success}30;
        `}
`;

const CompareLabel = styled.p<{ $variant: 'before' | 'after' }>`
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  color: ${({ $variant, theme }) =>
    $variant === 'before' ? theme.color.destructive : theme.color.success};
`;

const CompareItem = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: 1.45;
  margin-bottom: 6px;

  &:last-child { margin-bottom: 0; }

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    width: 13px;
    height: 13px;
  }
`;

// ── Roadmap timeline ──────────────────────────────────────────────────────────
const Timeline = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0;
`;

const TimelineItem = styled.div<{ $status: 'live' | 'soon' | 'planned' | 'future' }>`
  display: flex;
  gap: ${({ theme }) => theme.spacing[4]};
  padding-bottom: ${({ theme }) => theme.spacing[5]};
  position: relative;

  &::before {
    content: '';
    position: absolute;
    left: 11px;
    top: 24px;
    bottom: 0;
    width: 2px;
    background: ${({ theme }) => theme.color.border};
  }

  &:last-child {
    padding-bottom: 0;
    &::before { display: none; }
  }
`;

const TLDot = styled.div<{ $status: 'live' | 'soon' | 'planned' | 'future' }>`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'live':    return css`background: ${theme.color.success}20; border-color: ${theme.color.success}; color: ${theme.color.success};`;
      case 'soon':    return css`background: ${theme.color.primary}20; border-color: ${theme.color.primary}; color: ${theme.color.primary};`;
      case 'planned': return css`background: ${theme.color.info}20; border-color: ${theme.color.info}; color: ${theme.color.info};`;
      case 'future':  return css`background: ${theme.color.muted}; border-color: ${theme.color.border}; color: ${theme.color.mutedForeground};`;
    }
  }}

  svg {
    width: 12px;
    height: 12px;
  }
`;

const TLContent = styled.div`
  flex: 1;
  padding-top: 2px;
`;

const TLHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  margin-bottom: 4px;
`;

const TLTitle = styled.p`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0;
`;

const TLMeta = styled.p`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
  line-height: 1.5;
`;

const TLChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
`;

const TLChip = styled.span`
  font-size: 0.7rem;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

// ── Page nav (prev/next) ──────────────────────────────────────────────────────
const PageNav = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: ${({ theme }) => theme.spacing[8]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  margin-top: ${({ theme }) => theme.spacing[4]};
`;

const PageNavBtn = styled.button<{ $dir: 'prev' | 'next' }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radius.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: transparent;
  color: ${({ theme }) => theme.color.mutedForeground};
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 150ms ease;
  flex-direction: ${({ $dir }) => ($dir === 'prev' ? 'row-reverse' : 'row')};

  &:hover {
    background: ${({ theme }) => theme.color.muted};
    color: ${({ theme }) => theme.color.foreground};
    border-color: ${({ theme }) => theme.color.primary}50;
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

// ── InlineBadge ───────────────────────────────────────────────────────────────
const InlineBadge = styled.span<{ $color?: string }>`
  display: inline-flex;
  align-items: center;
  font-size: 0.65rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 1px 6px;
  border-radius: 999px;
  background: ${({ $color }) => $color ?? 'var(--ledgr-primary)'}20;
  color: ${({ $color }) => $color ?? 'var(--ledgr-primary)'};
  border: 1px solid ${({ $color }) => $color ?? 'var(--ledgr-primary)'}40;
  margin-left: 6px;
  vertical-align: middle;
`;

// ── SectionHeading helper ─────────────────────────────────────────────────────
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

// ── Main component ────────────────────────────────────────────────────────────
export function AboutPage() {
  const [active, setActive] = useState('overview');
  const [search, setSearch] = useState('');

  const filtered = SECTIONS.filter(s =>
    s.title.toLowerCase().includes(search.toLowerCase()),
  );

  const idx = SECTIONS.findIndex(s => s.id === active);
  const prev = idx > 0 ? SECTIONS[idx - 1] : null;
  const next = idx < SECTIONS.length - 1 ? SECTIONS[idx + 1] : null;

  return (
    <PageShell>
      {/* ── Sidebar ── */}
      <Sidebar>
        <SidebarHeader>
          <SidebarBrand>
            <Star size={16} />
            <span>Product Overview</span>
          </SidebarBrand>
          <SearchWrap>
            <Search />
            <SearchInput
              placeholder="Search sections…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </SearchWrap>
        </SidebarHeader>

        <SidebarNav>
          {filtered.map(s => (
            <NavBtn
              key={s.id}
              $active={active === s.id}
              onClick={() => setActive(s.id)}
            >
              <s.icon />
              <span>{s.title}</span>
              {s.badge && (
                <Badge tone={s.badgeColor ?? 'primary'} size="sm">
                  {s.badge}
                </Badge>
              )}
            </NavBtn>
          ))}
        </SidebarNav>
      </Sidebar>

      {/* ── Content ── */}
      <ContentMain>
        <ContentInner>
          {/* Mobile nav */}
          <MobileSelect value={active} onChange={e => setActive(e.target.value)}>
            {SECTIONS.map(s => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </MobileSelect>

          {/* ── Overview ── */}
          {active === 'overview' && (
            <SectionSpace>
              <HeroBanner>
                <HeroEyebrow>Built for Indian CA Practices</HeroEyebrow>
                <HeroTitle>One platform to run your entire CA practice — intelligently.</HeroTitle>
                <HeroSub>
                  Ledgr replaces scattered spreadsheets, reminder apps, and manual follow-ups with a
                  single, AI-powered workspace. Every client, every deadline, every filing — tracked,
                  automated, and always one click away.
                </HeroSub>
                <HeroPillRow>
                  <HeroPill><Brain /> AI-Powered</HeroPill>
                  <HeroPill><Shield /> GST + ITR + ROC</HeroPill>
                  <HeroPill><Clock /> Zero Missed Deadlines</HeroPill>
                  <HeroPill><IndianRupee /> Billing Built In</HeroPill>
                </HeroPillRow>
              </HeroBanner>

              <div>
                <SectionHeading icon={BookOpen} title="What is Ledgr?" />
                <BodyText style={{ marginBottom: 16 }}>
                  Ledgr is a practice management platform designed specifically for Chartered Accountants
                  and their teams. It brings together client records, compliance deadlines, GST filing
                  workflows, document collection, and billing into one connected system — with an AI
                  assistant layered on top to surface insights and draft communications.
                </BodyText>
                <BodyText>
                  Whether you manage 30 clients or 300, Ledgr scales with you. Your entire team —
                  partners, senior associates, and junior staff — works from the same live data,
                  eliminating the "who has the latest file?" problem forever.
                </BodyText>
              </div>

              <MetricStrip>
                <MetricCell>
                  <MetricVal>8</MetricVal>
                  <MetricLabel>Core Modules</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>0</MetricVal>
                  <MetricLabel>Missed Deadlines</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>3×</MetricVal>
                  <MetricLabel>Faster Filing</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>AI</MetricVal>
                  <MetricLabel>Built In</MetricLabel>
                </MetricCell>
              </MetricStrip>

              <InfoCard>
                <InfoCardHeader>What Ledgr Covers</InfoCardHeader>
                {[
                  { icon: LayoutDashboard, label: 'Dashboard',          desc: 'Live practice health at a glance — urgent actions, upcoming deadlines, AI brief.' },
                  { icon: Users,           label: 'Client Management',  desc: '360° client profiles with filing history, documents, notes, and billing in one place.' },
                  { icon: Calendar,        label: 'Compliance Tracker', desc: 'Auto-generated deadline calendars for GST, ITR, ROC, TDS across all clients.' },
                  { icon: BarChart3,       label: 'Filing Hub',         desc: 'End-to-end GST and ITR filing workflow with portal integration and doc-status gates.' },
                  { icon: FileText,        label: 'Documents',          desc: 'Centralized document store with AI extraction, status tracking, and client portal.' },
                  { icon: Receipt,         label: 'Billing',            desc: 'Automated invoicing, recurring fee management, and payment tracking.' },
                  { icon: Sparkles,        label: 'AI Assistant',       desc: 'Practice-aware AI for drafts, summaries, deadline alerts, and client communication.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <Callout type="info" text="Ledgr is built for Indian regulatory workflows — GST portal, TRACES, MCA21, Income Tax e-filing. No generic accounting software workarounds needed." />
            </SectionSpace>
          )}

          {/* ── Dashboard ── */}
          {active === 'dashboard' && (
            <SectionSpace>
              <SectionHeading icon={LayoutDashboard} title="Dashboard" link="/dashboard" linkLabel="Go to Dashboard" />

              <BodyText>
                The Dashboard is your practice's daily command centre. It surfaces the 5–10 things that
                actually need your attention today — without you having to hunt through lists or
                spreadsheets. Every number is live, every card is a shortcut.
              </BodyText>

              <FeatureGrid>
                {[
                  { icon: Brain,        title: 'AI Daily Brief',        desc: 'An AI-written summary of what\'s critical today — overdue filings, upcoming deadlines, at-risk clients.' },
                  { icon: Zap,          title: 'Action Required',       desc: 'Filings blocked, documents missing, clients pending approval — prioritised and clickable.' },
                  { icon: Calendar,     title: 'Coming Up This Week',   desc: 'The next 7 days\' deadlines across all clients, sorted by urgency.' },
                  { icon: TrendingUp,   title: 'Filing Progress',       desc: 'Live donut showing how many filings are pending, in-progress, and completed this period.' },
                  { icon: AlertTriangle, title: 'At-Risk Clients',      desc: 'Clients flagged for missing docs, overdue responses, or stalled filings before it becomes a crisis.' },
                  { icon: BarChart2,    title: 'Monthly Snapshot',      desc: 'Key practice metrics — filings completed, revenue, client count — compared to last month.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>

              <Callout type="tip" text="The Dashboard's AI Brief updates every time you load the page. It reads your current filings, deadlines, and at-risk clients to generate a context-aware summary — not a static report." />
            </SectionSpace>
          )}

          {/* ── Clients ── */}
          {active === 'clients' && (
            <SectionSpace>
              <SectionHeading icon={Users} title="Client Management" link="/clients" linkLabel="Go to Clients" />

              <BodyText>
                Every client gets a full 360° profile — not just contact details, but their entire
                history with your firm. Past filings, outstanding documents, billing records, notes, and
                compliance status are all visible on one screen. No more switching between systems to
                answer "is their GST for Q3 done?"
              </BodyText>

              <CompareGrid>
                <CompareCard $variant="before">
                  <CompareLabel $variant="before">Before Ledgr</CompareLabel>
                  <CompareItem>
                    <AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />
                    Client info spread across WhatsApp, email, Excel
                  </CompareItem>
                  <CompareItem>
                    <AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />
                    No single source of truth for filing history
                  </CompareItem>
                  <CompareItem>
                    <AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />
                    Staff asking each other "where's the PAN card?"
                  </CompareItem>
                  <CompareItem>
                    <AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />
                    Manual billing tracking on spreadsheets
                  </CompareItem>
                </CompareCard>
                <CompareCard $variant="after">
                  <CompareLabel $variant="after">With Ledgr</CompareLabel>
                  <CompareItem>
                    <CheckCircle2 style={{ color: 'var(--ledgr-success)' }} />
                    One unified client profile, always up to date
                  </CompareItem>
                  <CompareItem>
                    <CheckCircle2 style={{ color: 'var(--ledgr-success)' }} />
                    Full filing timeline with status on every cycle
                  </CompareItem>
                  <CompareItem>
                    <CheckCircle2 style={{ color: 'var(--ledgr-success)' }} />
                    Documents stored, tagged, and searchable
                  </CompareItem>
                  <CompareItem>
                    <CheckCircle2 style={{ color: 'var(--ledgr-success)' }} />
                    Invoices auto-generated from filing records
                  </CompareItem>
                </CompareCard>
              </CompareGrid>

              <FeatureGrid>
                {[
                  { icon: UserCheck,    title: 'Client Profiles',       desc: 'Name, GSTIN, PAN, category, assigned CA — all in one place with edit history.' },
                  { icon: FileCheck,    title: 'Filing Timeline',       desc: 'See every GST, ITR, ROC filing ever done for this client, with status and dates.' },
                  { icon: FileText,     title: 'Document Vault',        desc: 'All docs linked to the client — PAN, Aadhaar, bank statements, balance sheets.' },
                  { icon: IndianRupee,  title: 'Billing Summary',       desc: 'Outstanding invoices, payment history, and service fee setup per client.' },
                  { icon: MessageSquare, title: 'Notes & Communication', desc: 'Team notes, email threads, and client communication history in one thread.' },
                  { icon: Bell,         title: 'Smart Alerts',          desc: 'Auto-flags clients with overdue documents, stalled filings, or payment delays.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>
            </SectionSpace>
          )}

          {/* ── Compliance ── */}
          {active === 'compliance' && (
            <SectionSpace>
              <SectionHeading icon={Calendar} title="Compliance Tracker" link="/compliance" linkLabel="Go to Compliance" />

              <BodyText>
                The Compliance Tracker auto-generates every statutory deadline for every client across
                GST, Income Tax, ROC/MCA, and TDS — calibrated to the correct financial year. No more
                manually maintaining a master deadline list. One click generates a complete compliance
                calendar for your entire practice.
              </BodyText>

              <InfoCard>
                <InfoCardHeader>Compliance Types Covered</InfoCardHeader>
                {[
                  { icon: Shield,       label: 'GST',         desc: 'GSTR-1, GSTR-3B, GSTR-9, GSTR-9C — monthly, quarterly, and annual deadlines per client.' },
                  { icon: IndianRupee,  label: 'Income Tax',  desc: 'Advance tax, TDS returns, ITR filing, audit report submissions by assessee type.' },
                  { icon: Globe,        label: 'ROC / MCA',   desc: 'Annual returns, financial statement filings, board resolution deadlines for company clients.' },
                  { icon: Layers,       label: 'TDS / TCS',   desc: 'Quarterly TDS return deadlines, Form 16/16A generation timelines.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <FeatureGrid>
                {[
                  { icon: Calendar,     title: 'Calendar View',         desc: 'Visual monthly calendar with color-coded deadlines. Today\'s date highlighted. Click any day to see what\'s due.' },
                  { icon: Bell,         title: 'Overdue Alerts',        desc: 'Overdue events surface at the top in red. Nothing gets buried in a long list.' },
                  { icon: Search,       title: 'Instant Search',        desc: 'Search by client name or deadline type across hundreds of compliance events in milliseconds.' },
                  { icon: CheckCircle2, title: '1-Click Mark Filed',    desc: 'Mark any event as filed directly from the list without opening a separate screen.' },
                  { icon: RefreshCw,    title: 'Bulk Generation',       desc: 'Generate a full year\'s compliance calendar for all clients with one action per type.' },
                  { icon: TrendingUp,   title: 'Completion Stats',      desc: 'See how many events are pending, overdue, filed, or not applicable at a glance.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>

              <Callout type="success" text="Practices using Ledgr's Compliance Tracker report zero missed statutory deadlines in the first quarter of use, up from an average of 2–4 per quarter on manual systems." />
            </SectionSpace>
          )}

          {/* ── Filing Hub ── */}
          {active === 'filing' && (
            <SectionSpace>
              <SectionHeading icon={BarChart3} title="Filing Hub" link="/filing" linkLabel="Go to Filing Hub" />

              <BodyText>
                Filing Hub is where compliance planning becomes actual compliance. It manages the
                end-to-end workflow for GST and ITR filings — from requesting documents from the client,
                through data verification, to portal submission and confirmation. Every step is tracked
                and every team member knows exactly where each filing stands.
              </BodyText>

              <InfoCard>
                <InfoCardHeader>Filing Workflow Stages</InfoCardHeader>
                {[
                  { icon: Bell,         label: 'Pending Data',          desc: 'Filing period opened. Awaiting data from client. Automatic reminder scheduling.' },
                  { icon: Mail,         label: 'Data Requested',        desc: 'Data request sent to client. Portal link shared. Follow-up reminders tracked.' },
                  { icon: FileText,     label: 'Data Received',         desc: 'Documents partially or fully received. System unlocks next workflow stages.' },
                  { icon: CheckSquare,  label: 'Data Verified',         desc: 'CA/associate has verified the data. GSTR values reconciled. Ready for portal.' },
                  { icon: Globe,        label: 'Filing in Progress',    desc: 'CA is logged into the GST/ITR portal. Filing session active.' },
                  { icon: CheckCircle2, label: 'Filed',                 desc: 'Acknowledgement received. Filing complete. Email confirmation logged.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <FeatureGrid>
                {[
                  { icon: Lock,         title: 'Document Gate',         desc: 'Filing status cannot advance past data verification until documents are fully received. No accidental filings with incomplete data.' },
                  { icon: Globe,        title: 'Portal Shortcuts',      desc: 'One-click links to GST portal, income tax e-filing, TRACES — pre-filtered by filing type.' },
                  { icon: CheckSquare,  title: 'Bulk Status Updates',   desc: 'Select multiple filings and update their status in one action. Save hours each month.' },
                  { icon: Bell,         title: 'Email Confirmation',    desc: 'Log the client acknowledgement email date directly against the filing. Audit trail built in.' },
                  { icon: Search,       title: 'Cross-Period Search',   desc: 'Search by GSTIN, client name, or period across all months simultaneously.' },
                  { icon: BarChart2,    title: 'Filing Analytics',      desc: 'Period-over-period completion rates, average turnaround time, and bottleneck identification.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>

              <Callout type="info" text="The document gate is a hard control — not a soft warning. The system will block portal access and status advancement until the minimum document requirements are met, preventing errors that lead to revised returns." />
            </SectionSpace>
          )}

          {/* ── Documents ── */}
          {active === 'documents' && (
            <SectionSpace>
              <SectionHeading icon={FileText} title="Documents" />

              <BodyText>
                Documents is the centralised vault for every file your firm handles. PAN cards, Aadhaar,
                bank statements, financials, challans, acknowledgements — all stored, tagged, and
                searchable. The AI layer can extract key data from uploaded documents automatically,
                saving data entry time for your team.
              </BodyText>

              <FeatureGrid>
                {[
                  { icon: FileText,     title: 'Centralised Vault',     desc: 'One place for all client documents. Tagged by type, year, and status. No more "which folder was that in?"' },
                  { icon: Brain,        title: 'AI Data Extraction',    desc: 'Upload a bank statement or P&L — the AI extracts key figures automatically and populates relevant fields.' },
                  { icon: RefreshCw,    title: 'Status Tracking',       desc: 'Each document has a lifecycle: requested → received → verified. Track what\'s missing at a glance.' },
                  { icon: Shield,       title: 'Access Control',        desc: 'Role-based visibility. Clients only see their own documents via the client portal.' },
                  { icon: Search,       title: 'Full-Text Search',      desc: 'Search across all documents by content, not just filename. Find any record in seconds.' },
                  { icon: Bell,         title: 'Expiry Reminders',      desc: 'Lease agreements, bank guarantees, and dated documents auto-flag before expiry.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>

              <Callout type="tip" text="Documents are linked to clients, filings, and compliance events. Opening a GST filing shows the exact documents uploaded for that period — no cross-referencing needed." />
            </SectionSpace>
          )}

          {/* ── Billing ── */}
          {active === 'billing' && (
            <SectionSpace>
              <SectionHeading icon={Receipt} title="Billing" />

              <BodyText>
                Billing in Ledgr is directly connected to your filing and compliance work. When a filing
                is marked complete, the corresponding invoice can be generated automatically. Recurring
                retainer fees are managed in one place. Payment tracking, aging reports, and follow-up
                reminders are built in — so your practice gets paid without extra admin.
              </BodyText>

              <FeatureGrid>
                {[
                  { icon: Receipt,      title: 'Auto Invoice Generation', desc: 'Mark a filing complete and generate the invoice in one click. Line items pre-filled from the work done.' },
                  { icon: RefreshCw,    title: 'Recurring Retainers',     desc: 'Set up monthly/quarterly retainer fees per client. Invoices auto-generate on schedule.' },
                  { icon: IndianRupee,  title: 'Payment Tracking',        desc: 'Log payments against invoices. See outstanding balances and aging at a glance.' },
                  { icon: Bell,         title: 'Follow-up Reminders',     desc: 'Overdue invoices trigger automatic reminders to the relevant client contact.' },
                  { icon: TrendingUp,   title: 'Revenue Dashboard',       desc: 'Monthly billed vs collected, top clients by revenue, service fee breakdown.' },
                  { icon: FileText,     title: 'GST-Compliant Invoices',  desc: 'All invoices carry GSTIN, HSN/SAC codes, and GST breakdowns as required for B2B billing.' },
                ].map(f => (
                  <FeatureCard key={f.title}>
                    <FeatureIconWrap><f.icon /></FeatureIconWrap>
                    <div>
                      <FCardTitle>{f.title}</FCardTitle>
                      <FCardDesc>{f.desc}</FCardDesc>
                    </div>
                  </FeatureCard>
                ))}
              </FeatureGrid>

              <InlineBadge $color="var(--ledgr-info)" style={{ marginLeft: 0, fontSize: '0.75rem', padding: '3px 10px' }}>
                Full billing module launching Q3 2025
              </InlineBadge>
            </SectionSpace>
          )}

          {/* ── AI Assistant ── */}
          {active === 'ai' && (
            <SectionSpace>
              <SectionHeading icon={Sparkles} title="AI Assistant" />

              <HeroBanner>
                <HeroEyebrow>Powered by Claude · Anthropic</HeroEyebrow>
                <HeroTitle>An AI that actually knows your practice.</HeroTitle>
                <HeroSub>
                  Unlike generic AI chatbots, Ledgr's assistant has full context of your clients,
                  filings, and deadlines. It doesn't just answer questions — it surfaces the right
                  information at the right time, unprompted.
                </HeroSub>
              </HeroBanner>

              <BodyText>
                The AI Assistant is woven throughout the platform — not just a chat window. It writes
                your daily practice brief, drafts client emails, summarises filing histories, flags
                anomalies in financial data, and answers questions about any client or deadline in
                natural language. It's like having a very well-organised senior associate who's read
                every file.
              </BodyText>

              <InfoCard>
                <InfoCardHeader>What the AI Can Do</InfoCardHeader>
                {[
                  { icon: Brain,        label: 'Practice Brief',        desc: 'Every morning: "Here\'s what needs your attention today" — with specific client names and deadlines.' },
                  { icon: Mail,         label: 'Client Email Drafts',   desc: 'Describe what you need to communicate; the AI drafts a professional email in seconds.' },
                  { icon: FileText,     label: 'Document Summaries',    desc: 'Upload a 50-page agreement; the AI gives you a one-paragraph summary with key clauses flagged.' },
                  { icon: Search,       label: 'Natural Language Search', desc: '"Show me all clients with overdue TDS returns in FY24" — answered instantly.' },
                  { icon: AlertTriangle, label: 'Anomaly Detection',    desc: 'Flags unusual patterns: sudden revenue drops, missing quarterly filings, long-overdue payments.' },
                  { icon: Cpu,          label: 'Data Extraction',       desc: 'Pull figures from PDFs and images into structured fields — bank statements, P&L, tax challans.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <Callout type="info" text="The AI never files on your behalf or takes actions without your approval. It assists and drafts — all submissions and confirmations require a human in the loop." />
            </SectionSpace>
          )}

          {/* ── Benefits ── */}
          {active === 'benefits' && (
            <SectionSpace>
              <SectionHeading icon={TrendingUp} title="Why Ledgr?" />

              <BodyText>
                Most CA practices run on a combination of WhatsApp groups, Excel sheets, a tally system,
                and institutional memory. This works — until it doesn't. A missed deadline, a staff
                member leaving, a client dispute about when a filing was done. Ledgr eliminates these
                failure modes by giving your practice a proper operating system.
              </BodyText>

              <MetricStrip>
                <MetricCell>
                  <MetricVal>0</MetricVal>
                  <MetricLabel>Missed Deadlines</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>70%</MetricVal>
                  <MetricLabel>Less Admin Time</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>3×</MetricVal>
                  <MetricLabel>Faster Filing</MetricLabel>
                </MetricCell>
                <MetricCell>
                  <MetricVal>100%</MetricVal>
                  <MetricLabel>Audit Trail</MetricLabel>
                </MetricCell>
              </MetricStrip>

              <InfoCard>
                <InfoCardHeader>For Partners & Practice Owners</InfoCardHeader>
                {[
                  { icon: TrendingUp,   label: 'Practice at a Glance',  desc: 'See the health of your entire practice without asking anyone — pending filings, revenue, at-risk clients.' },
                  { icon: Shield,       label: 'Risk Reduction',        desc: 'Document gates, deadline alerts, and overdue flags prevent the errors that trigger penalty notices.' },
                  { icon: Users,        label: 'Staff Accountability',  desc: 'Every filing has an assigned team member. Status is visible. No more "I thought you were handling it."' },
                  { icon: IndianRupee,  label: 'Revenue Visibility',    desc: 'Know exactly what\'s billed, what\'s collected, and what\'s outstanding — in real time.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <InfoCard>
                <InfoCardHeader>For Associates & Staff</InfoCardHeader>
                {[
                  { icon: CheckSquare,  label: 'Clear Task Queue',      desc: 'Your dashboard shows exactly what\'s assigned to you, in priority order. No ambiguity.' },
                  { icon: FileText,     label: 'Documents On Demand',   desc: 'Every document you need is already in the system, tagged to the client and filing. No searching email.' },
                  { icon: Brain,        label: 'AI Assistance',         desc: 'Draft client communication, extract data from documents, and get filing status summaries without asking a senior.' },
                  { icon: Clock,        label: 'Time Saved',            desc: 'Less time on admin, chasing documents, and status updates. More time on actual CA work.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <InfoCard>
                <InfoCardHeader>For Clients</InfoCardHeader>
                {[
                  { icon: Globe,        label: 'Client Portal',         desc: 'Clients can upload documents, check filing status, and download acknowledgements — 24/7, no calls needed.' },
                  { icon: Bell,         label: 'Proactive Updates',     desc: 'Automated status emails when a filing is done. No more "is my GST filed?" messages on WhatsApp.' },
                  { icon: Shield,       label: 'Data Security',         desc: 'All documents stored securely. Role-based access means clients only see their own data.' },
                ].map(item => (
                  <InfoCardRow key={item.label}>
                    <item.icon />
                    <div>
                      <RowLabel>{item.label}</RowLabel>
                      <RowDesc>{item.desc}</RowDesc>
                    </div>
                  </InfoCardRow>
                ))}
              </InfoCard>

              <Callout type="success" text="Ledgr is built by CAs, for CAs. Every workflow reflects how Indian CA practices actually operate — not how a generic SaaS product assumes they do." />
            </SectionSpace>
          )}

          {/* ── Roadmap ── */}
          {active === 'roadmap' && (
            <SectionSpace>
              <SectionHeading icon={Rocket} title="What's Coming Next" />

              <BodyText>
                Ledgr is under active development. The foundation — clients, compliance, filing, and
                AI — is live. The roadmap below shows what's being built next, in order of priority.
                Features marked <strong>Soon</strong> are in active development. <strong>Planned</strong>{' '}
                items have confirmed design and are next in queue.
              </BodyText>

              <Timeline>
                {/* Live */}
                <TimelineItem $status="live">
                  <TLDot $status="live"><CheckCircle2 /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Phase 1 — Core Platform</TLTitle>
                      <Badge tone="success" size="sm">Live Now</Badge>
                    </TLHeader>
                    <TLMeta>Client management, Compliance tracker, GST Filing Hub, Document vault, AI Assistant, Dashboard</TLMeta>
                    <TLChips>
                      <TLChip>Clients</TLChip>
                      <TLChip>Compliance</TLChip>
                      <TLChip>Filing Hub</TLChip>
                      <TLChip>Documents</TLChip>
                      <TLChip>AI Assistant</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Soon 1 */}
                <TimelineItem $status="soon">
                  <TLDot $status="soon"><Rocket /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>ITR Filing Hub</TLTitle>
                      <Badge tone="primary" size="sm">Q3 2025</Badge>
                    </TLHeader>
                    <TLMeta>
                      End-to-end ITR filing workflow — same document-gated pipeline as GST but tailored
                      for IT portal, assessment year management, and advance tax scheduling.
                    </TLMeta>
                    <TLChips>
                      <TLChip>Income Tax</TLChip>
                      <TLChip>AY Management</TLChip>
                      <TLChip>Advance Tax</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Soon 2 */}
                <TimelineItem $status="soon">
                  <TLDot $status="soon"><Receipt /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Full Billing Module</TLTitle>
                      <Badge tone="primary" size="sm">Q3 2025</Badge>
                    </TLHeader>
                    <TLMeta>
                      Complete billing with auto-invoice generation on filing completion, GST-compliant
                      invoice templates, recurring retainers, payment collection tracking, and overdue
                      follow-up automation.
                    </TLMeta>
                    <TLChips>
                      <TLChip>Auto Invoicing</TLChip>
                      <TLChip>Recurring Fees</TLChip>
                      <TLChip>Payment Tracking</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Planned 1 */}
                <TimelineItem $status="planned">
                  <TLDot $status="planned"><CheckSquare /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Task Management</TLTitle>
                      <Badge tone="info" size="sm">Q4 2025</Badge>
                    </TLHeader>
                    <TLMeta>
                      Full task board with drag-and-drop, assignment to team members, deadline tracking,
                      and linking tasks to clients and filings. Replaces ad-hoc WhatsApp task delegation.
                    </TLMeta>
                    <TLChips>
                      <TLChip>Kanban Board</TLChip>
                      <TLChip>Assignments</TLChip>
                      <TLChip>Sub-tasks</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Planned 2 */}
                <TimelineItem $status="planned">
                  <TLDot $status="planned"><BarChart2 /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Practice Analytics & Reports</TLTitle>
                      <Badge tone="info" size="sm">Q4 2025</Badge>
                    </TLHeader>
                    <TLMeta>
                      Exportable reports — monthly filing completion rates, staff performance, revenue
                      by client/service type, compliance calendar for client sharing, and yearly practice
                      health summaries.
                    </TLMeta>
                    <TLChips>
                      <TLChip>PDF Export</TLChip>
                      <TLChip>Staff Reports</TLChip>
                      <TLChip>Revenue Reports</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Planned 3 */}
                <TimelineItem $status="planned">
                  <TLDot $status="planned"><MessageSquare /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Client Communication Hub</TLTitle>
                      <Badge tone="info" size="sm">Q1 2026</Badge>
                    </TLHeader>
                    <TLMeta>
                      Centralised client messaging — email drafts via AI, WhatsApp integration,
                      automated document request templates, and a full communication history per client.
                    </TLMeta>
                    <TLChips>
                      <TLChip>AI Drafts</TLChip>
                      <TLChip>WhatsApp</TLChip>
                      <TLChip>Email Templates</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Future 1 */}
                <TimelineItem $status="future">
                  <TLDot $status="future"><Globe /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Portal Integrations</TLTitle>
                      <Badge tone="accent" size="sm">2026</Badge>
                    </TLHeader>
                    <TLMeta>
                      Direct API integrations with GST portal, Income Tax e-filing, and TRACES for
                      auto-fetch of filed returns, challan status, and payment confirmations —
                      eliminating manual portal checks entirely.
                    </TLMeta>
                    <TLChips>
                      <TLChip>GST Portal API</TLChip>
                      <TLChip>IT e-filing</TLChip>
                      <TLChip>TRACES</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Future 2 */}
                <TimelineItem $status="future">
                  <TLDot $status="future"><Brain /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Advanced AI — Filing Audit & Reconciliation</TLTitle>
                      <Badge tone="accent" size="sm">2026</Badge>
                    </TLHeader>
                    <TLMeta>
                      AI-powered GSTR-2A vs purchase register reconciliation, anomaly detection in
                      filed returns vs books, advance tax liability estimates from P&L uploads, and
                      auto-draft of notice responses.
                    </TLMeta>
                    <TLChips>
                      <TLChip>GSTR Reconciliation</TLChip>
                      <TLChip>Notice Drafts</TLChip>
                      <TLChip>Tax Planning</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>

                {/* Future 3 */}
                <TimelineItem $status="future">
                  <TLDot $status="future"><GitBranch /></TLDot>
                  <TLContent>
                    <TLHeader>
                      <TLTitle>Mobile App</TLTitle>
                      <Badge tone="accent" size="sm">2026</Badge>
                    </TLHeader>
                    <TLMeta>
                      Native iOS and Android apps for on-the-go access — approve filings, check
                      client status, and respond to document requests from anywhere.
                    </TLMeta>
                    <TLChips>
                      <TLChip>iOS</TLChip>
                      <TLChip>Android</TLChip>
                      <TLChip>Push Notifications</TLChip>
                    </TLChips>
                  </TLContent>
                </TimelineItem>
              </Timeline>

              <Callout type="info" text="Have a feature request? Use the Help & Feedback option in the sidebar to submit ideas. High-demand features are prioritised in the next quarter's build cycle." />
            </SectionSpace>
          )}

          {/* ── Page nav ── */}
          <PageNav>
            {prev ? (
              <PageNavBtn $dir="prev" onClick={() => setActive(prev.id)}>
                <ChevronRight style={{ transform: 'rotate(180deg)' }} />
                {prev.title}
              </PageNavBtn>
            ) : <div />}
            {next ? (
              <PageNavBtn $dir="next" onClick={() => setActive(next.id)}>
                {next.title}
                <ChevronRight />
              </PageNavBtn>
            ) : (
              <Stack direction="row" align="center" gap={2}>
                <NavLink to="/guide" style={{ fontSize: '0.875rem' }}>
                  Read the User Guide <ArrowRight size={14} />
                </NavLink>
              </Stack>
            )}
          </PageNav>
        </ContentInner>
      </ContentMain>
    </PageShell>
  );
}
