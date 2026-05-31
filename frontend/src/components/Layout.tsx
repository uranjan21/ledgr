/**
 * Layout — fully migrated to @ledgr/ui.
 * No Tailwind, no shadcn. Sidebar / Header / Breadcrumbs / MobileBottomNav
 * built on @ledgr/ui primitives + styled-components for brand-panel chrome.
 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import styled, { css } from 'styled-components';
import {
  LayoutDashboard, Users, Calendar, CheckSquare, FileText,
  Receipt, Settings, LogOut, ChevronLeft, ChevronRight, ChevronDown,
  Menu, MessageSquare, Search, BarChart3, Bell, X, ArrowLeft, Home, Building2, LineChart, HelpCircle, Briefcase, Star,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';
import {
  Avatar,
  Sheet,
  Tooltip,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  Badge,
} from '@ledgr/ui';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

/* ── Types & data ───────────────────────────────────────────────────── */

interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  tooltip: string;
  ownerOnly?: boolean;
  /** Items tagged phase 2+ show a "Soon" badge and are visually muted */
  comingSoon?: boolean;
}
interface NavCategory { label: string; items: NavItem[]; }

const NAV_CATEGORIES: NavCategory[] = [
  { label: 'Overview', items: [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard', tooltip: 'Practice overview & daily brief' },
  ]},
  { label: 'Clients & Work', items: [
    { to: '/clients',   icon: Users,     label: 'Clients',   tooltip: 'Client records, contacts & portal' },
    { to: '/tasks',     icon: Briefcase, label: 'Tasks',     tooltip: 'Work queue, assignments & templates', comingSoon: true },
    { to: '/documents', icon: FileText,  label: 'Documents', tooltip: 'Files, uploads & document collection' },
  ]},
  { label: 'Compliance', items: [
    { to: '/compliance', icon: Calendar,  label: 'Compliance', tooltip: 'Filing deadlines & tax calendar' },
    { to: '/filing',     icon: BarChart3, label: 'Filing Hub', tooltip: 'GST returns, reminders & status tracking' },
  ]},
  { label: 'Finance', items: [
    { to: '/billing', icon: Receipt,   label: 'Billing',   tooltip: 'Invoices, payments & recurring billing', comingSoon: true },
    { to: '/reports', icon: LineChart, label: 'Analytics', tooltip: 'Compliance, client & billing analytics', comingSoon: true },
  ]},
  { label: 'Firm', items: [
    { to: '/admin',    icon: Building2,  label: 'Team & Payroll', tooltip: 'Staff management, salaries & payments', ownerOnly: true, comingSoon: true },
    { to: '/settings', icon: Settings,   label: 'Settings',       tooltip: 'Firm profile, branding & preferences' },
    { to: '/about',    icon: Star,        label: 'About',          tooltip: 'Product overview & roadmap' },
    { to: '/guide',    icon: HelpCircle, label: 'Help',           tooltip: 'Usage guide & learn Ledgr' },
  ]},
];

const BREADCRUMB_MAP: Record<string, { label: string; icon: React.ElementType }> = {
  '/':           { label: 'Dashboard',      icon: LayoutDashboard },
  '/clients':    { label: 'Clients',        icon: Users },
  '/compliance': { label: 'Compliance',     icon: Calendar },
  '/tasks':      { label: 'Tasks',          icon: Briefcase },
  '/documents':  { label: 'Documents',      icon: FileText },
  '/billing':    { label: 'Billing',        icon: Receipt },
  '/filing':     { label: 'Filing Hub',     icon: BarChart3 },
  '/reports':    { label: 'Analytics',      icon: LineChart },
  '/admin':      { label: 'Team & Payroll', icon: Building2 },
  '/settings':   { label: 'Settings',       icon: Settings },
  '/support':    { label: 'Support',        icon: MessageSquare },
  '/about':      { label: 'About',          icon: Star },
  '/guide':      { label: 'Help',           icon: HelpCircle },
};

const ROLE_TONES: Record<string, 'accent' | 'info' | 'neutral'> = {
  owner:      'accent',
  maintainer: 'info',
  staff:      'neutral',
};

const MOBILE_NAV = [
  { to: '/',           icon: LayoutDashboard, label: 'Home' },
  { to: '/clients',    icon: Users,           label: 'Clients' },
  { to: '/compliance', icon: Calendar,        label: 'Compliance' },
  { to: '/filing',     icon: BarChart3,       label: 'Filing' },
  { to: '/documents',  icon: FileText,        label: 'Documents' },
];

/* ── Styled atoms ───────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  height: 100vh;
  background: ${({ theme }) => theme.color.background};
  overflow: hidden;
`;

const DesktopAside = styled.aside<{ $collapsed: boolean }>`
  display: none;
  position: relative;
  flex-shrink: 0;
  width: ${({ $collapsed }) => ($collapsed ? '64px' : '224px')};
  background: ${({ theme }) => theme.palette.teal[800]};
  border-right: 1px solid ${({ theme }) => theme.palette.teal[900]};
  transition: width ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    display: flex;
    flex-direction: column;
  }

  &::before {
    content: '';
    position: absolute;
    inset: 0 0 auto 0;
    height: 11rem;
    background: radial-gradient(circle at 80% 0%, rgba(200, 164, 73, 0.18), transparent 55%);
    pointer-events: none;
  }
`;

const CollapseTab = styled.button`
  position: absolute;
  top: 5rem;
  right: -12px;
  z-index: 10;
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.palette.teal[800]};
  border: 1px solid ${({ theme }) => theme.palette.teal[900]};
  color: ${({ theme }) => theme.palette.teal[100]};
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: ${({ theme }) => theme.shadow.md};
  cursor: pointer;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.primaryForeground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.accent}; outline-offset: 2px; }
  & svg { width: 12px; height: 12px; }
`;

const SidebarInner = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  z-index: 1;
`;

const Brand = styled.div<{ $collapsed: boolean }>`
  padding: ${({ theme }) => theme.spacing[4]};
  border-bottom: 1px solid ${({ theme }) => theme.palette.teal[900]};
  ${({ $collapsed }) => $collapsed && css`display: flex; flex-direction: column; align-items: center;`}
`;

const BrandRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const LogoBadge = styled.div`
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.palette.teal[900]};
  color: ${({ theme }) => theme.color.accent};
  display: grid;
  place-items: center;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  border: 1px solid ${({ theme }) => theme.color.accent + '33'};
`;

const BrandName = styled.h1`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primaryForeground};
  line-height: 1.2;
`;

const BrandTag = styled.p`
  margin: 0;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const NavList = styled.nav`
  flex: 1;
  padding: ${({ theme }) => theme.spacing[2]};
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
  scrollbar-width: thin;
`;

const CategoryHeader = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: ${({ theme }) => `6px ${theme.spacing[3]}`};
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.palette.teal[200] + '99'};
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.palette.teal[100]}; }
  & svg { width: 12px; height: 12px; transition: transform ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard}; }
`;

const CategoryDivider = styled.div`
  height: 1px;
  margin: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.palette.teal[900]};
`;

const NavItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const NavAnchor = styled(Link)<{ $active: boolean; $collapsed: boolean; $muted?: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  text-decoration: none;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  ${({ $collapsed }) => $collapsed && css`justify-content: center;`}

  ${({ $active, $muted, theme }) => $muted
    ? css`
        color: ${theme.palette.teal[100] + '55'};
        cursor: default;
        pointer-events: none;
        & svg { opacity: 0.45; }
      `
    : $active
    ? css`
        background: ${theme.color.accent};
        color: ${theme.palette.gold[900]};
        box-shadow: ${theme.shadow.sm};
      `
    : css`
        color: ${theme.palette.teal[100]};
        &:hover { background: rgba(255, 255, 255, 0.08); color: ${theme.color.primaryForeground}; }
      `}

  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.accent}; outline-offset: -2px; }
  & svg { width: 16px; height: 16px; flex-shrink: 0; }
`;

const SoonBadge = styled.span`
  margin-left: auto;
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.accent + '25'};
  border: 1px solid ${({ theme }) => theme.color.accent + '40'};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.color.accent + 'BB'};
  flex-shrink: 0;
`;

const UserBlock = styled.div<{ $collapsed: boolean }>`
  padding: ${({ theme }) => theme.spacing[2]};
  border-top: 1px solid ${({ theme }) => theme.palette.teal[900]};
`;

const UserRow = styled.div<{ $collapsed: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme, $collapsed }) => $collapsed ? '0' : `6px ${theme.spacing[2]}`};
  ${({ $collapsed }) => $collapsed && css`justify-content: center;`}
`;

const UserMeta = styled.div`
  flex: 1;
  min-width: 0;
`;

const UserName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.primaryForeground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const SignOutBtn = styled.button`
  padding: 4px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.palette.teal[100]};
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.accent}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.accent}; outline-offset: 2px; }
  & svg { width: 14px; height: 14px; }
`;

const MainCol = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
`;

const Header = styled.header`
  flex-shrink: 0;
  z-index: 30;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.card + 'CC'};
  backdrop-filter: blur(8px);
`;

const HeaderInner = styled.div`
  height: 56px;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: 0 ${({ theme }) => theme.spacing[4]};
`;

const IconBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  @media (pointer: coarse) { min-width: 40px; min-height: 40px; }
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
`;

const HamburgerBtn = styled(IconBtn)`
  padding: 8px;
  margin-left: -8px;
  & svg { width: 20px; height: 20px; }

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    display: none;
  }
`;

const HiddenOnMobile = styled.div<{ $maxWidth?: string }>`
  display: none;
  ${({ $maxWidth }) => $maxWidth && css`flex: 1; min-width: 0; max-width: ${$maxWidth};`}

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }
`;

const HiddenBelowSm = styled.div`
  display: none;
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    display: block;
    flex: 1;
  }
  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    flex: 0 0 auto;
  }
`;

const RightCluster = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
`;

const NotificationBtn = styled(IconBtn)`
  position: relative;
`;

const NotificationDot = styled.span`
  position: absolute;
  top: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  background: ${({ theme }) => theme.color.destructive};
  border-radius: 50%;
  border: 2px solid ${({ theme }) => theme.color.card};
`;

const UserMenuTrigger = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 4px ${({ theme }) => theme.spacing[2]};
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.md};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const UserMenuMeta = styled.div`
  display: none;
  text-align: left;
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    display: block;
  }
`;

const UserMenuName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.foreground};
  line-height: 1.2;
`;
const UserMenuRole = styled.p`
  margin: 0;
  font-size: 10px;
  text-transform: capitalize;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const Content = styled.main`
  flex: 1;
  overflow: auto;
  padding-bottom: 56px;
  outline: none;

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    padding-bottom: 0;
  }
`;

const BottomNav = styled.nav`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 50;
  height: 56px;
  background: ${({ theme }) => theme.color.card + 'F2'};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 0 4px;

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    display: none;
  }
`;

const BottomNavItem = styled(Link)<{ $active: boolean }>`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  position: relative;
  height: 100%;
  min-width: 0;
  text-decoration: none;
  color: ${({ theme, $active }) => ($active ? theme.color.primary : theme.color.mutedForeground)};
  font-size: 9px;
  font-weight: ${({ theme, $active }) =>
    $active ? theme.typography.fontWeight.semibold : theme.typography.fontWeight.medium};

  & svg { width: 20px; height: 20px; stroke-width: ${({ $active }) => ($active ? 2.5 : 2)}; }
`;

const ActiveIndicator = styled.span`
  position: absolute;
  bottom: 0;
  width: 24px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: ${({ theme }) => theme.color.primary};
`;

const FloatingBtn = styled.button`
  position: fixed;
  right: ${({ theme }) => theme.spacing[4]};
  bottom: 80px;
  z-index: 40;
  width: 48px;
  height: 48px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 32px -8px ${({ theme }) => theme.color.primary + 'B3'};
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.primaryHover}; transform: scale(1.05); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.accent}; outline-offset: 2px; }
  & svg { width: 20px; height: 20px; }

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    bottom: ${({ theme }) => theme.spacing[6]};
    right: ${({ theme }) => theme.spacing[6]};
  }
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  max-width: 28rem;
`;

const SearchInputBox = styled.div`
  position: relative;
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

const SearchClearBtn = styled.button`
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  &:hover { color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 14px; height: 14px; }
`;

const SearchNativeInput = styled.input`
  width: 100%;
  height: 36px;
  padding: 0 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.input};
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  outline: none;
  transition: border-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &::placeholder { color: ${({ theme }) => theme.color.mutedForeground}; }
  &:focus-visible {
    border-color: ${({ theme }) => theme.color.ring};
    box-shadow: 0 0 0 3px ${({ theme }) => theme.color.ring + '33'};
  }
`;

const SearchDropdown = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xl};
  z-index: 50;
  overflow: hidden;
`;

const SearchEmpty = styled.div`
  padding: ${({ theme }) => `${theme.spacing[5]} ${theme.spacing[4]}`};
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  & svg { width: 20px; height: 20px; margin: 0 auto ${({ theme }) => theme.spacing[2]}; opacity: 0.3; }
`;

const SearchResultBtn = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  width: 100%;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 16px; height: 16px; flex-shrink: 0; }
`;

const SearchResultMeta = styled.div`
  flex: 1;
  min-width: 0;
`;

const SearchResultTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SearchResultSubtitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SearchResultType = styled.span`
  font-size: 10px;
  text-transform: uppercase;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground + '99'};
  flex-shrink: 0;
`;

const BreadcrumbsBar = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
`;

const CrumbCurrent = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.foreground};
  & svg { width: 14px; height: 14px; }
`;

const CrumbLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ theme }) => theme.color.mutedForeground};
  text-decoration: none;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 14px; height: 14px; }
`;

const CrumbSeparator = styled(ChevronRight)`
  width: 12px;
  height: 12px;
  color: ${({ theme }) => theme.color.mutedForeground + '80'};
`;

const CrumbIconLink = styled(Link)`
  color: ${({ theme }) => theme.color.mutedForeground};
  display: inline-flex;
  align-items: center;
  &:hover { color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 14px; height: 14px; }
`;

/* ── Sub-components ─────────────────────────────────────────────────── */

function NavLink({ to, icon: Icon, label, tooltip, collapsed, comingSoon }: NavItem & { collapsed: boolean }) {
  const location = useLocation();
  const active = !comingSoon && (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));

  const anchor = (
    <NavAnchor to={to} $active={active} $collapsed={collapsed} $muted={comingSoon}>
      <Icon />
      {!collapsed && (
        <>
          <span style={{ flex: 1 }}>{label}</span>
          {comingSoon && <SoonBadge>Soon</SoonBadge>}
        </>
      )}
    </NavAnchor>
  );

  const tooltipContent = comingSoon
    ? `${label} — Coming in Phase 2`
    : `${label} — ${tooltip}`;

  if (collapsed) {
    return (
      <Tooltip content={tooltipContent} side="right">
        {anchor}
      </Tooltip>
    );
  }
  return anchor;
}

function SidebarContent({ collapsed }: { collapsed: boolean }) {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const toggle = (label: string) =>
    setCollapsedSections(prev => ({ ...prev, [label]: !prev[label] }));

  return (
    <SidebarInner>
      <Brand $collapsed={collapsed}>
        <BrandRow>
          <LogoBadge>L</LogoBadge>
          {!collapsed && (
            <div style={{ overflow: 'hidden' }}>
              <BrandName>Ledgr</BrandName>
              <BrandTag>Practice Management</BrandTag>
            </div>
          )}
        </BrandRow>
      </Brand>

      <NavList>
        {NAV_CATEGORIES.map(cat => {
          const filtered = cat.items.filter(item => !item.ownerOnly || role === 'owner');
          if (filtered.length === 0) return null;
          const sectionCollapsed = collapsedSections[cat.label] ?? false;
          return (
            <div key={cat.label}>
              {!collapsed && (
                <CategoryHeader type="button" onClick={() => toggle(cat.label)} aria-expanded={!sectionCollapsed}>
                  <span>{cat.label}</span>
                  <ChevronDown style={{ transform: sectionCollapsed ? 'rotate(-90deg)' : 'none' }} />
                </CategoryHeader>
              )}
              {collapsed && <CategoryDivider />}
              {!sectionCollapsed && (
                <NavItems>
                  {filtered.map(item => <NavLink key={item.to} {...item} collapsed={collapsed} />)}
                </NavItems>
              )}
            </div>
          );
        })}
      </NavList>

      <UserBlock $collapsed={collapsed}>
        <UserRow $collapsed={collapsed}>
          <Avatar name={name || ''} size="sm" />
          {!collapsed && (
            <>
              <UserMeta>
                <UserName>{name}</UserName>
                <Badge tone={ROLE_TONES[role || 'staff'] ?? 'neutral'} size="sm">{role}</Badge>
              </UserMeta>
              <Tooltip content="Sign out" side="right">
                <SignOutBtn type="button" onClick={() => { logout(); navigate('/login'); }} aria-label="Sign out">
                  <LogOut />
                </SignOutBtn>
              </Tooltip>
            </>
          )}
        </UserRow>
      </UserBlock>
    </SidebarInner>
  );
}

/* ── Global Search ──────────────────────────────────────────────────── */

interface SearchResult {
  type: 'client' | 'task' | 'document';
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const enabled = focused || query.length >= 2;
  const { data: clients = [] } = useQuery<Array<{ id: string; name: string; email: string; phone: string }>>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
    staleTime: 60_000,
    enabled,
  });
  const { data: tasks = [] } = useQuery<Array<{ id: string; title: string; status: string }>>({
    queryKey: ['tasks'],
    queryFn: () => api.get('/tasks'),
    staleTime: 60_000,
    enabled,
  });
  const { data: documents = [] } = useQuery<Array<{ id: string; filename: string; client_name: string }>>({
    queryKey: ['documents'],
    queryFn: () => api.get('/documents'),
    staleTime: 60_000,
    enabled,
  });

  const results: SearchResult[] = useMemo(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.toLowerCase();
    const out: SearchResult[] = [];
    clients.forEach(c => {
      if (c.name.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.phone?.includes(q)) {
        out.push({ type: 'client', id: c.id, title: c.name, subtitle: c.email || c.phone || '', url: `/clients/${c.id}` });
      }
    });
    tasks.forEach(t => {
      if (t.title.toLowerCase().includes(q)) {
        out.push({ type: 'task', id: t.id, title: t.title, subtitle: `Status: ${t.status}`, url: '/tasks' });
      }
    });
    documents.forEach(d => {
      if (d.filename.toLowerCase().includes(q) || d.client_name?.toLowerCase().includes(q)) {
        out.push({ type: 'document', id: d.id, title: d.filename, subtitle: d.client_name || '', url: '/documents' });
      }
    });
    return out.slice(0, 8);
  }, [query, clients, tasks, documents]);

  const showDropdown = focused && query.length >= 2;

  const handleSelect = (result: SearchResult) => {
    navigate(result.url);
    setQuery('');
    inputRef.current?.blur();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        inputRef.current?.blur();
        setQuery('');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const TYPE_ICONS: Record<string, React.ElementType> = { client: Users, task: CheckSquare, document: FileText };

  return (
    <SearchWrap>
      <SearchInputBox>
        <SearchIcon aria-hidden="true" />
        <SearchNativeInput
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          aria-label="Search clients, tasks, and documents"
          placeholder="Search clients, tasks, docs…  ⌘K"
        />
        {query && (
          <SearchClearBtn onClick={() => setQuery('')} aria-label="Clear search">
            <X />
          </SearchClearBtn>
        )}
      </SearchInputBox>

      {showDropdown && (
        <SearchDropdown>
          {results.length === 0 ? (
            <SearchEmpty>
              <Search />
              No results for "{query}"
            </SearchEmpty>
          ) : (
            <div style={{ padding: 4 }}>
              {results.map(r => {
                const Icon = TYPE_ICONS[r.type];
                return (
                  <SearchResultBtn key={`${r.type}-${r.id}`} onMouseDown={() => handleSelect(r)}>
                    <Icon />
                    <SearchResultMeta>
                      <SearchResultTitle>{r.title}</SearchResultTitle>
                      <SearchResultSubtitle>{r.subtitle}</SearchResultSubtitle>
                    </SearchResultMeta>
                    <SearchResultType>{r.type}</SearchResultType>
                  </SearchResultBtn>
                );
              })}
            </div>
          )}
        </SearchDropdown>
      )}
    </SearchWrap>
  );
}

/* ── Breadcrumbs ────────────────────────────────────────────────────── */

function Breadcrumbs() {
  const location = useLocation();
  const navigate = useNavigate();

  const crumbs = useMemo(() => {
    const path = location.pathname;
    if (path === '/') return [];
    const segments = path.split('/').filter(Boolean);
    const result: Array<{ label: string; href: string; icon?: React.ElementType }> = [];
    let currentPath = '';
    for (let i = 0; i < segments.length; i++) {
      currentPath += '/' + segments[i];
      const mapped = BREADCRUMB_MAP[currentPath];
      if (mapped) result.push({ label: mapped.label, href: currentPath, icon: mapped.icon });
      else if (segments[i - 1] === 'clients') result.push({ label: 'Client Details', href: currentPath });
      else if (segments[i - 1] === 'staff') result.push({ label: 'Employee', href: currentPath });
    }
    return result;
  }, [location.pathname]);

  if (crumbs.length === 0) return null;

  const canGoBack = location.pathname !== '/';

  return (
    <BreadcrumbsBar>
      {canGoBack && (
        <Tooltip content="Go back">
          <IconBtn type="button" onClick={() => navigate(-1)} aria-label="Go back">
            <ArrowLeft />
          </IconBtn>
        </Tooltip>
      )}
      <Tooltip content="Go to Dashboard">
        <CrumbIconLink to="/" aria-label="Dashboard"><Home /></CrumbIconLink>
      </Tooltip>
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        const CrumbIcon = crumb.icon;
        return (
          <div key={crumb.href} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CrumbSeparator />
            {isLast ? (
              <CrumbCurrent>{CrumbIcon && <CrumbIcon />}{crumb.label}</CrumbCurrent>
            ) : (
              <CrumbLink to={crumb.href}>{CrumbIcon && <CrumbIcon />}{crumb.label}</CrumbLink>
            )}
          </div>
        );
      })}
    </BreadcrumbsBar>
  );
}

/* ── Header ─────────────────────────────────────────────────────────── */

interface NotifEvent {
  id: string;
  title: string;
  due_date: string;
  client_name: string | null;
  status: string;
}

/** Bell dropdown — surfaces overdue compliance deadlines as live notifications. */
function NotificationBell() {
  const navigate = useNavigate();
  const { data: overdue = [] } = useQuery<NotifEvent[]>({
    queryKey: ['compliance-events', 'overdue', 'bell'],
    queryFn: () => api.get('/compliance/events?status_filter=overdue'),
    staleTime: 60_000,
  });

  const count = overdue.length;
  const shown = overdue.slice(0, 6);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <NotificationBtn type="button" aria-label={count ? `Notifications, ${count} overdue` : 'Notifications'}>
          <Bell />
          {count > 0 && <NotificationDot aria-hidden="true" />}
        </NotificationBtn>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '4px 8px', textTransform: 'none', letterSpacing: 'normal' }}>
            <strong style={{ fontSize: 13 }}>Notifications</strong>
            {count > 0 && <Badge tone="destructive" size="sm">{count} overdue</Badge>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {count === 0 ? (
          <div style={{ padding: '14px 12px', fontSize: 13, color: 'var(--ledgr-muted-foreground)', textAlign: 'center' }}>
            You're all caught up.
          </div>
        ) : (
          shown.map(e => (
            <DropdownMenuItem key={e.id} onSelect={() => navigate(`/compliance`)}>
              <AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.title}</span>
                <span style={{ fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>
                  {e.client_name || 'Unassigned'} · Due {e.due_date}
                </span>
              </div>
            </DropdownMenuItem>
          ))
        )}
        {count > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/compliance')}>
              <Calendar />View all in Compliance
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HeaderBar({ onMobileMenuClick }: { onMobileMenuClick: () => void }) {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <Header>
      <HeaderInner>
        <HamburgerBtn type="button" onClick={onMobileMenuClick} aria-label="Open navigation menu">
          <Menu />
        </HamburgerBtn>

        <HiddenOnMobile>
          <Breadcrumbs />
        </HiddenOnMobile>

        <HiddenBelowSm>
          <GlobalSearch />
        </HiddenBelowSm>

        <RightCluster>
          <NotificationBell />

          <DropdownMenu>
            <DropdownMenuTrigger>
              <UserMenuTrigger type="button" aria-label="User menu">
                <Avatar name={name || ''} size="sm" />
                <UserMenuMeta>
                  <UserMenuName>{name}</UserMenuName>
                  <UserMenuRole>{role}</UserMenuRole>
                </UserMenuMeta>
              </UserMenuTrigger>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '4px 8px', textTransform: 'none', letterSpacing: 'normal' }}>
                  <strong style={{ fontSize: 13 }}>{name}</strong>
                  <span style={{ fontSize: 11, textTransform: 'capitalize', color: 'inherit' }}>{role}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => navigate('/settings')}><Settings />Settings</DropdownMenuItem>
              {role === 'owner' && (
                <DropdownMenuItem onSelect={() => navigate('/admin')}><Building2 />Team & Payroll</DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => navigate('/guide')}><HelpCircle />Help & Guide</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/support')}><MessageSquare />Support</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => { logout(); navigate('/login'); }}><LogOut />Sign Out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </RightCluster>
      </HeaderInner>
    </Header>
  );
}

/* ── Mobile bottom nav ──────────────────────────────────────────────── */

function MobileBottomNav() {
  const location = useLocation();
  return (
    <BottomNav aria-label="Primary mobile navigation">
      {MOBILE_NAV.map(({ to, icon: Icon, label }) => {
        const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
        return (
          <BottomNavItem key={to} to={to} $active={active} aria-current={active ? 'page' : undefined}>
            <Icon />
            <span>{label}</span>
            {active && <ActiveIndicator aria-hidden="true" />}
          </BottomNavItem>
        );
      })}
    </BottomNav>
  );
}

/* ── Layout ─────────────────────────────────────────────────────────── */

export function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  return (
    <Shell>
      <DesktopAside $collapsed={collapsed}>
        <SidebarContent collapsed={collapsed} />
        <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
          <CollapseTab type="button" onClick={() => setCollapsed(c => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronRight /> : <ChevronLeft />}
          </CollapseTab>
        </Tooltip>
      </DesktopAside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen} side="left" size="256px" hideCloseButton>
        <div style={{ background: 'var(--ledgr-sidebar-bg, #0c372e)', margin: '-20px -24px', padding: '0', height: 'calc(100vh)' }}>
          <SidebarContent collapsed={false} />
        </div>
      </Sheet>

      <MainCol>
        <HeaderBar onMobileMenuClick={() => setMobileOpen(true)} />
        <Content id="main-content" tabIndex={-1}>
          <Outlet />
        </Content>
      </MainCol>

      <MobileBottomNav />

      <Tooltip content="AI Assistant" side="left">
        <FloatingBtn type="button" onClick={() => setAssistantOpen(true)} aria-label="Open AI Assistant">
          <MessageSquare />
        </FloatingBtn>
      </Tooltip>

      {assistantOpen && <AssistantPanel onClose={() => setAssistantOpen(false)} />}
    </Shell>
  );
}
