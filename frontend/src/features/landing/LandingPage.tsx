/**
 * LandingPage — the public front door for visitors who don't yet know Ledgr.
 *
 * Gating (see App.tsx): logged-out "/" redirects here; logged-in users skip it
 * entirely and land on the dashboard. So new visitors always get the pitch and
 * regulars never see marketing again.
 *
 * Self-contained, token-driven, responsive. No app data — pure marketing.
 */
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  FileText, MessageSquare, CalendarCheck, Receipt, Sparkles, Users,
  ArrowRight, CheckCircle2, ShieldCheck, Zap, Clock, IndianRupee,
  Brain, Lock, BadgeCheck, Send,
} from 'lucide-react';

/* ── Layout primitives ───────────────────────────────────────────────── */

const Page = styled.div`
  min-height: 100vh;
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
`;

const Container = styled.div`
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 ${({ theme }) => theme.spacing[6]};

  @media (max-width: 640px) {
    padding: 0 ${({ theme }) => theme.spacing[4]};
  }
`;

/* ── Top nav ─────────────────────────────────────────────────────────── */

const Nav = styled.header`
  position: sticky;
  top: 0;
  z-index: ${({ theme }) => theme.zIndex.sticky ?? 100};
  backdrop-filter: saturate(180%) blur(12px);
  background: ${({ theme }) => theme.color.background}cc;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
`;

const NavInner = styled(Container)`
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  letter-spacing: -0.02em;
`;

const LogoBadge = styled.div`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  display: grid;
  place-items: center;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: 700;
`;

const NavActions = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const NavLinks = styled.nav`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[6]};
  a {
    color: ${({ theme }) => theme.color.mutedForeground};
    text-decoration: none;
    font-size: ${({ theme }) => theme.typography.fontSize.base};
    font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
    &:hover { color: ${({ theme }) => theme.color.foreground}; }
  }
  @media (max-width: 820px) { display: none; }
`;

/* ── Buttons (Link-based, theme-driven) ──────────────────────────────── */

const CtaPrimary = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 12px 20px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  text-decoration: none;
  box-shadow: ${({ theme }) => theme.shadow.sm};
  transition: background ${({ theme }) => theme.motion.duration.fast} ease, transform ${({ theme }) => theme.motion.duration.fast} ease;
  &:hover { background: ${({ theme }) => theme.color.primaryHover}; transform: translateY(-1px); }
  svg { width: 16px; height: 16px; }
`;

const CtaGhost = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 12px 18px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: transparent;
  color: ${({ theme }) => theme.color.foreground};
  border: 1px solid ${({ theme }) => theme.color.border};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  text-decoration: none;
  transition: border-color ${({ theme }) => theme.motion.duration.fast} ease, background ${({ theme }) => theme.motion.duration.fast} ease;
  &:hover { border-color: ${({ theme }) => theme.color.primary}; background: ${({ theme }) => theme.color.muted}; }
  svg { width: 16px; height: 16px; }
`;

const NavLogin = styled(Link)`
  color: ${({ theme }) => theme.color.foreground};
  text-decoration: none;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  &:hover { color: ${({ theme }) => theme.color.primary}; }
`;

/* ── Hero ────────────────────────────────────────────────────────────── */

const Hero = styled.section`
  padding: ${({ theme }) => theme.spacing[20]} 0 ${({ theme }) => theme.spacing[16]};
  @media (max-width: 640px) { padding: ${({ theme }) => theme.spacing[12]} 0; }
`;

const HeroGrid = styled(Container)`
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: ${({ theme }) => theme.spacing[12]};
  align-items: center;
  @media (max-width: 900px) { grid-template-columns: 1fr; gap: ${({ theme }) => theme.spacing[10]}; }
`;

const Eyebrow = styled.div`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 6px 12px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.accent}22;
  color: ${({ theme }) => theme.color.accentForeground};
  border: 1px solid ${({ theme }) => theme.color.accent}55;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  margin-bottom: ${({ theme }) => theme.spacing[5]};
  svg { width: 14px; height: 14px; }
`;

const H1 = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: clamp(2.25rem, 5vw, 3.4rem);
  line-height: 1.08;
  letter-spacing: -0.02em;
  font-weight: 700;
  margin: 0 0 ${({ theme }) => theme.spacing[5]};
  span { color: ${({ theme }) => theme.color.primary}; }
`;

const Lede = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  line-height: 1.6;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0 0 ${({ theme }) => theme.spacing[8]};
  max-width: 36ch;
`;

const HeroCtas = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
  margin-bottom: ${({ theme }) => theme.spacing[6]};
`;

const TrustLine = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  svg { width: 15px; height: 15px; color: ${({ theme }) => theme.color.success}; }
`;

/* Hero visual — a faux app snapshot built from real-looking stat cards */
const HeroVisual = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  padding: ${({ theme }) => theme.spacing[6]};
  display: grid;
  gap: ${({ theme }) => theme.spacing[4]};
  @media (max-width: 900px) { order: -1; }
`;

const VisualHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const MiniStats = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};
`;

const MiniStat = styled.div<{ $tone: 'primary' | 'success' | 'warning' | 'info' }>`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[4]};
  background: ${({ theme, $tone }) => theme.color[$tone]}0d;
  .v {
    font-family: ${({ theme }) => theme.typography.fontFamily.serif};
    font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
    font-weight: 700;
    color: ${({ theme, $tone }) => theme.color[$tone]};
  }
  .l { font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const VisualRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  svg { width: 18px; height: 18px; color: ${({ theme }) => theme.color.success}; flex-shrink: 0; }
  .sub { color: ${({ theme }) => theme.color.mutedForeground}; font-size: ${({ theme }) => theme.typography.fontSize.xs}; }
  strong { font-weight: 600; }
`;

/* ── Generic section scaffolding ─────────────────────────────────────── */

const Section = styled.section<{ $alt?: boolean }>`
  padding: ${({ theme }) => theme.spacing[20]} 0;
  background: ${({ theme, $alt }) => ($alt ? theme.color.card : 'transparent')};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  @media (max-width: 640px) { padding: ${({ theme }) => theme.spacing[12]} 0; }
`;

const SectionHead = styled.div`
  text-align: center;
  max-width: 640px;
  margin: 0 auto ${({ theme }) => theme.spacing[12]};
`;

const Kicker = styled.div`
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primary};
  margin-bottom: ${({ theme }) => theme.spacing[3]};
`;

const H2 = styled.h2`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: clamp(1.6rem, 3.5vw, 2.3rem);
  line-height: 1.15;
  letter-spacing: -0.02em;
  font-weight: 700;
  margin: 0 0 ${({ theme }) => theme.spacing[3]};
`;

const SubText = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  line-height: 1.6;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

/* ── Problem / Solution ──────────────────────────────────────────────── */

const TwoCol = styled(Container)`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[6]};
  @media (max-width: 820px) { grid-template-columns: 1fr; }
`;

const Panel = styled.div<{ $solution?: boolean }>`
  border: 1px solid ${({ theme, $solution }) => ($solution ? theme.color.primary : theme.color.border)};
  background: ${({ theme, $solution }) => ($solution ? `${theme.color.primary}08` : theme.color.background)};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing[8]};
`;

const PanelTitle = styled.h3`
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  margin: 0 0 ${({ theme }) => theme.spacing[5]};
`;

const PointList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const Point = styled.li<{ $good?: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  line-height: 1.5;
  color: ${({ theme }) => theme.color.foreground};
  svg {
    width: 18px; height: 18px; flex-shrink: 0; margin-top: 1px;
    color: ${({ theme, $good }) => ($good ? theme.color.success : theme.color.destructive)};
  }
`;

/* ── Feature grid ────────────────────────────────────────────────────── */

const FeatureGrid = styled(Container)`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: ${({ theme }) => theme.spacing[5]};
`;

const Feature = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.color.background};
  padding: ${({ theme }) => theme.spacing[6]};
  transition: border-color ${({ theme }) => theme.motion.duration.fast} ease, box-shadow ${({ theme }) => theme.motion.duration.fast} ease, transform ${({ theme }) => theme.motion.duration.fast} ease;
  &:hover { border-color: ${({ theme }) => theme.color.primary}55; box-shadow: ${({ theme }) => theme.shadow.md}; transform: translateY(-2px); }
`;

const FeatureIcon = styled.div`
  width: 44px; height: 44px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.primary}14;
  color: ${({ theme }) => theme.color.primary};
  display: grid; place-items: center;
  margin-bottom: ${({ theme }) => theme.spacing[4]};
  svg { width: 22px; height: 22px; }
`;

const FeatureTitle = styled.h3`
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
`;

const FeatureDesc = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  line-height: 1.55;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

/* ── WhatsApp steps ──────────────────────────────────────────────────── */

const Steps = styled(Container)`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: ${({ theme }) => theme.spacing[6]};
  @media (max-width: 820px) { grid-template-columns: 1fr; }
`;

const Step = styled.div`
  text-align: center;
  padding: ${({ theme }) => theme.spacing[6]};
`;

const StepNum = styled.div`
  width: 40px; height: 40px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  font-weight: 700;
  display: grid; place-items: center;
  margin: 0 auto ${({ theme }) => theme.spacing[4]};
`;

/* ── AI assistant section ────────────────────────────────────────────── */

const AiGrid = styled(Container)`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[10]};
  align-items: center;
  @media (max-width: 900px) { grid-template-columns: 1fr; gap: ${({ theme }) => theme.spacing[8]}; }
`;

const ChatPanel = styled.div`
  background: ${({ theme }) => theme.color.background};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  box-shadow: ${({ theme }) => theme.shadow.md};
  padding: ${({ theme }) => theme.spacing[6]};
  display: grid;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const ChatHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  padding-bottom: ${({ theme }) => theme.spacing[3]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  svg { width: 18px; height: 18px; color: ${({ theme }) => theme.color.primary}; }
`;

const Bubble = styled.div<{ $ai?: boolean }>`
  align-self: ${({ $ai }) => ($ai ? 'flex-start' : 'flex-end')};
  justify-self: ${({ $ai }) => ($ai ? 'start' : 'end')};
  max-width: 88%;
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  line-height: 1.5;
  background: ${({ theme, $ai }) => ($ai ? `${theme.color.primary}0f` : theme.color.muted)};
  border: 1px solid ${({ theme, $ai }) => ($ai ? `${theme.color.primary}33` : theme.color.border)};
  color: ${({ theme }) => theme.color.foreground};
  .tag { display: flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: ${({ theme }) => theme.color.primary}; margin-bottom: 5px; }
  .tag svg { width: 12px; height: 12px; }
`;

const TrustList = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.spacing[5]};
`;

const TrustItem = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[4]};
  align-items: flex-start;
`;

const TrustIcon = styled.div`
  width: 40px; height: 40px;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.primary}14;
  color: ${({ theme }) => theme.color.primary};
  display: grid; place-items: center;
  svg { width: 20px; height: 20px; }
`;

const TrustHd = styled.h3`
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  margin: 0 0 ${({ theme }) => theme.spacing[1]};
`;

/* ── "In control" reassurance strip ──────────────────────────────────── */

const ControlBand = styled(Container)`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: ${({ theme }) => theme.spacing[5]};
  @media (max-width: 820px) { grid-template-columns: 1fr; }
`;

const ControlCard = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.color.background};
  padding: ${({ theme }) => theme.spacing[6]};
  text-align: center;
  svg { width: 24px; height: 24px; color: ${({ theme }) => theme.color.primary}; margin-bottom: ${({ theme }) => theme.spacing[3]}; }
`;

/* ── Trust chips ─────────────────────────────────────────────────────── */

const ChipRow = styled(Container)`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const Chip = styled.div`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: 8px 16px;
  border-radius: ${({ theme }) => theme.radii.full};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.background};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  svg { width: 15px; height: 15px; color: ${({ theme }) => theme.color.primary}; }
`;

/* ── Pricing teaser ──────────────────────────────────────────────────── */

const PriceCard = styled.div`
  max-width: 460px;
  margin: 0 auto;
  border: 1px solid ${({ theme }) => theme.color.primary};
  border-radius: ${({ theme }) => theme.radii['2xl']};
  background: ${({ theme }) => theme.color.card};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  padding: ${({ theme }) => theme.spacing[8]};
  text-align: center;
`;

const Price = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['4xl']};
  font-weight: 700;
  margin: ${({ theme }) => theme.spacing[2]} 0;
  small { font-size: ${({ theme }) => theme.typography.fontSize.md}; color: ${({ theme }) => theme.color.mutedForeground}; font-family: ${({ theme }) => theme.typography.fontFamily.sans}; font-weight: 500; }
`;

const PriceList = styled.ul`
  list-style: none; margin: ${({ theme }) => theme.spacing[6]} 0; padding: 0;
  display: grid; gap: ${({ theme }) => theme.spacing[3]}; text-align: left;
  li { display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]}; font-size: ${({ theme }) => theme.typography.fontSize.base}; }
  svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.success}; flex-shrink: 0; }
`;

/* ── FAQ ─────────────────────────────────────────────────────────────── */

const FaqList = styled(Container)`
  max-width: 760px;
  display: grid;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const Faq = styled.details`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.background};
  padding: ${({ theme }) => theme.spacing[5]};
  summary {
    cursor: pointer;
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    font-size: ${({ theme }) => theme.typography.fontSize.md};
    list-style: none;
    &::-webkit-details-marker { display: none; }
  }
  p { margin: ${({ theme }) => theme.spacing[3]} 0 0; color: ${({ theme }) => theme.color.mutedForeground}; line-height: 1.6; }
  &[open] summary { color: ${({ theme }) => theme.color.primary}; }
`;

/* ── Final CTA + footer ──────────────────────────────────────────────── */

const FinalCta = styled.section`
  padding: ${({ theme }) => theme.spacing[20]} 0;
  text-align: center;
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  h2 { color: ${({ theme }) => theme.color.primaryForeground}; }
`;

const FinalCtaPrimary = styled(CtaPrimary)`
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.color.accentForeground};
  &:hover { background: ${({ theme }) => theme.color.accent}; filter: brightness(1.05); }
`;

const Footer = styled.footer`
  border-top: 1px solid ${({ theme }) => theme.color.border};
  padding: ${({ theme }) => theme.spacing[8]} 0;
  color: ${({ theme }) => theme.color.mutedForeground};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
`;

const FooterInner = styled(Container)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[4]};
  flex-wrap: wrap;
  a { color: ${({ theme }) => theme.color.mutedForeground}; text-decoration: none; &:hover { color: ${({ theme }) => theme.color.foreground}; } }
`;

/* ── Data ────────────────────────────────────────────────────────────── */

const FEATURES = [
  { icon: MessageSquare, title: 'WhatsApp document collection', desc: 'Clients send documents on WhatsApp; Ledgr files them, you review with one tap, and rejections auto-reply with the reason.' },
  { icon: CalendarCheck, title: 'Filing Hub', desc: 'One workspace per GST period: chase data, verify, open the portal, mark filed. Deadlines update themselves.' },
  { icon: FileText, title: 'AI document extraction', desc: 'Upload any invoice or statement — Ledgr classifies it and pulls out the fields so you stop typing them in.' },
  { icon: Brain, title: 'AI assistant', desc: 'Ask about your clients and deadlines in plain English. It answers from your data and drafts the busywork for you to approve.' },
  { icon: Clock, title: 'Deadline calendar', desc: 'Auto-generated GST, TDS, ITR and ROC due dates for every client, colour-coded by urgency.' },
  { icon: Receipt, title: 'Billing & UPI invoices', desc: 'Raise invoices, attach a UPI QR, send on WhatsApp, and track who has paid — without leaving the app.' },
  { icon: Users, title: 'Client portal', desc: 'A private link where each client sees their deadlines, uploads files, and views invoices. No login to manage.' },
];

const FAQS = [
  { q: 'Is Ledgr built for Indian CAs?', a: 'Yes — it is purpose-built for Indian practice. GST, TDS, ITR and ROC deadlines, GSTR return workflows, UPI invoicing and WhatsApp are all first-class.' },
  { q: 'Do my clients need to install anything?', a: 'No. Clients interact through plain WhatsApp and a private portal link. There is nothing for them to download or learn.' },
  { q: 'How does the WhatsApp automation work?', a: 'You connect your WhatsApp Business number once. After that, documents clients send arrive in your review queue, reminders go out on each client’s schedule, and invoices can be delivered in the same chat.' },
  { q: 'Can I trust the AI with compliance?', a: 'The AI doesn’t file returns or decide compliance — you do. It answers questions from your own data, drafts reminders and summaries, and flags what needs attention. Every action that touches a client or the government waits for your approval, so it speeds you up without taking the wheel.' },
  { q: 'Is my data secure?', a: 'Every firm’s data is isolated, access is authenticated, and nothing is shared across practices. You stay in control of what clients can see.' },
  { q: 'What does it cost to start?', a: 'You can create your firm account and start for free. No card required to try it.' },
];

/* ── Page ────────────────────────────────────────────────────────────── */

export function LandingPage() {
  return (
    <Page>
      <Nav>
        <NavInner>
          <Brand><LogoBadge>L</LogoBadge> Ledgr</Brand>
          <NavLinks>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </NavLinks>
          <NavActions>
            <NavLogin to="/login">Log in</NavLogin>
            <CtaPrimary to="/login?mode=register">Start free <ArrowRight /></CtaPrimary>
          </NavActions>
        </NavInner>
      </Nav>

      {/* Hero */}
      <Hero>
        <HeroGrid>
          <div>
            <Eyebrow><Sparkles /> AI-assisted practice management for Indian CAs</Eyebrow>
            <H1>Stop chasing clients for <span>documents and deadlines</span>.</H1>
            <Lede>
              Ledgr collects documents over WhatsApp, tracks every GST, TDS, ITR and ROC deadline,
              and lets AI handle the busywork — chasing, drafting, data entry. You review and approve;
              nothing leaves your desk without your sign-off.
            </Lede>
            <HeroCtas>
              <CtaPrimary to="/login?mode=register">Start free <ArrowRight /></CtaPrimary>
              <CtaGhost to="/login">Log in</CtaGhost>
            </HeroCtas>
            <TrustLine><CheckCircle2 /> Free to start · No card required · Built for Indian practice</TrustLine>
          </div>

          <HeroVisual aria-hidden>
            <VisualHead><span>This month</span><span>Sharma &amp; Associates</span></VisualHead>
            <MiniStats>
              <MiniStat $tone="warning"><div className="v">12</div><div className="l">Returns due</div></MiniStat>
              <MiniStat $tone="success"><div className="v">38</div><div className="l">Filed</div></MiniStat>
              <MiniStat $tone="info"><div className="v">7</div><div className="l">Docs to review</div></MiniStat>
              <MiniStat $tone="primary"><div className="v">₹2.3L</div><div className="l">Collected</div></MiniStat>
            </MiniStats>
            <VisualRow>
              <MessageSquare />
              <div><strong>Ravi Constructions</strong> sent 3 documents on WhatsApp<div className="sub">Tap to review &amp; accept</div></div>
            </VisualRow>
            <VisualRow>
              <CheckCircle2 />
              <div><strong>GSTR-3B — May 2026</strong> filed<div className="sub">Invoice raised automatically</div></div>
            </VisualRow>
          </HeroVisual>
        </HeroGrid>
      </Hero>

      {/* Problem / Solution */}
      <Section>
        <SectionHead>
          <Kicker>The everyday grind</Kicker>
          <H2>Your practice runs on follow-ups. It shouldn’t.</H2>
          <SubText>Most of a CA’s day disappears into chasing documents, re-checking due dates, and remembering who paid. Ledgr takes that over.</SubText>
        </SectionHead>
        <TwoCol>
          <Panel>
            <PanelTitle>Without Ledgr</PanelTitle>
            <PointList>
              <Point><Clock /> Documents scattered across WhatsApp, email and drive folders.</Point>
              <Point><Clock /> Deadlines tracked in spreadsheets that go stale.</Point>
              <Point><Clock /> Manually messaging every client, every period, for the same files.</Point>
              <Point><Clock /> No clear view of who has paid and who hasn’t.</Point>
            </PointList>
          </Panel>
          <Panel $solution>
            <PanelTitle>With Ledgr</PanelTitle>
            <PointList>
              <Point $good><CheckCircle2 /> Every client document lands in one review queue.</Point>
              <Point $good><CheckCircle2 /> Deadlines generate and update themselves.</Point>
              <Point $good><CheckCircle2 /> Reminders go out automatically on each client’s schedule.</Point>
              <Point $good><CheckCircle2 /> Billing, UPI invoices and payment status in one place.</Point>
            </PointList>
          </Panel>
        </TwoCol>
      </Section>

      {/* Features */}
      <Section id="features" $alt>
        <SectionHead>
          <Kicker>Everything in one workspace</Kicker>
          <H2>Built around how a CA practice actually works</H2>
          <SubText>No bolt-on modules. Each part talks to the others, so a document accepted on WhatsApp updates the filing, and a filing raises the invoice.</SubText>
        </SectionHead>
        <FeatureGrid>
          {FEATURES.map((f) => (
            <Feature key={f.title}>
              <FeatureIcon><f.icon /></FeatureIcon>
              <FeatureTitle>{f.title}</FeatureTitle>
              <FeatureDesc>{f.desc}</FeatureDesc>
            </Feature>
          ))}
        </FeatureGrid>
      </Section>

      {/* WhatsApp how it works */}
      <Section id="how">
        <SectionHead>
          <Kicker>Signature feature</Kicker>
          <H2>Document collection that runs on WhatsApp</H2>
          <SubText>The place your clients already are. Connect your WhatsApp Business number once.</SubText>
        </SectionHead>
        <Steps>
          <Step>
            <StepNum>1</StepNum>
            <FeatureTitle>Client sends a file</FeatureTitle>
            <FeatureDesc>They reply to a reminder with their invoice or statement — no app, no portal login.</FeatureDesc>
          </Step>
          <Step>
            <StepNum>2</StepNum>
            <FeatureTitle>You review in one tap</FeatureTitle>
            <FeatureDesc>The file appears in your review queue. Accept it and it joins the client’s library and the right filing period.</FeatureDesc>
          </Step>
          <Step>
            <StepNum>3</StepNum>
            <FeatureTitle>Rejections explain themselves</FeatureTitle>
            <FeatureDesc>Reject with a reason and Ledgr messages the client back automatically, asking for the corrected document.</FeatureDesc>
          </Step>
        </Steps>
      </Section>

      {/* AI assistant */}
      <Section $alt>
        <SectionHead>
          <Kicker>AI that earns your trust</Kicker>
          <H2>An assistant that knows your practice — and waits for your call</H2>
          <SubText>Ask in plain English. It answers from your own clients and current Indian tax rules, and drafts the work — but it never files, sends or changes anything on its own.</SubText>
        </SectionHead>
        <AiGrid>
          <ChatPanel aria-hidden>
            <ChatHead><Brain /> Ledgr Assistant</ChatHead>
            <Bubble>Which clients haven’t sent GST data for May yet?</Bubble>
            <Bubble $ai>
              <span className="tag"><Sparkles /> From your data</span>
              4 clients are still pending for May 2026: Ravi Constructions, Meera Boutique, Sharma Traders and Krishna Enterprises. Want me to draft a WhatsApp reminder for each?
            </Bubble>
            <Bubble>Yes, draft them.</Bubble>
            <Bubble $ai>
              <span className="tag"><Sparkles /> Draft ready</span>
              4 reminders drafted and waiting in your queue. Review and send when you’re ready — nothing goes out until you approve.
            </Bubble>
          </ChatPanel>

          <TrustList>
            <TrustItem>
              <TrustIcon><BadgeCheck /></TrustIcon>
              <div>
                <TrustHd>Grounded in real facts</TrustHd>
                <SubText>Answers come from your own firm’s data and up-to-date Indian tax rules — not guesses. No made-up due dates.</SubText>
              </div>
            </TrustItem>
            <TrustItem>
              <TrustIcon><Lock /></TrustIcon>
              <div>
                <TrustHd>You approve everything</TrustHd>
                <SubText>AI drafts reminders, messages and summaries. They sit in a queue until you say send. It never files a return or messages a client on its own.</SubText>
              </div>
            </TrustItem>
            <TrustItem>
              <TrustIcon><ShieldCheck /></TrustIcon>
              <div>
                <TrustHd>Your data stays yours</TrustHd>
                <SubText>Every firm is isolated. Your clients’ information is never mixed with another practice’s or used to train anything.</SubText>
              </div>
            </TrustItem>
          </TrustList>
        </AiGrid>
      </Section>

      {/* In control */}
      <Section>
        <SectionHead>
          <Kicker>Automation, on your terms</Kicker>
          <H2>It does the chasing. You keep the judgement.</H2>
          <SubText>Ledgr automates the repetitive, low-risk work — and leaves every decision that needs a CA to the CA.</SubText>
        </SectionHead>
        <ControlBand>
          <ControlCard>
            <Zap />
            <FeatureTitle>Runs by itself</FeatureTitle>
            <FeatureDesc>Reminders on each client’s schedule, deadline tracking, document filing and data extraction — automatic, in the background.</FeatureDesc>
          </ControlCard>
          <ControlCard>
            <Send />
            <FeatureTitle>Waits for your nod</FeatureTitle>
            <FeatureDesc>Anything that reaches a client or the government — a message, an invoice, a filing — is drafted and held for your approval.</FeatureDesc>
          </ControlCard>
          <ControlCard>
            <ShieldCheck />
            <FeatureTitle>Always reversible</FeatureTitle>
            <FeatureDesc>You can see what was done and why, override any status, and stay fully in control of your practice at all times.</FeatureDesc>
          </ControlCard>
        </ControlBand>
      </Section>

      {/* Trust */}
      <Section $alt>
        <SectionHead>
          <Kicker>Made for India</Kicker>
          <H2>Speaks your compliance language</H2>
        </SectionHead>
        <ChipRow>
          <Chip><CalendarCheck /> GST / GSTR-1 / 3B / 9</Chip>
          <Chip><CalendarCheck /> TDS returns</Chip>
          <Chip><CalendarCheck /> ITR filing</Chip>
          <Chip><CalendarCheck /> ROC / MCA</Chip>
          <Chip><IndianRupee /> UPI invoicing</Chip>
          <Chip><MessageSquare /> WhatsApp Business</Chip>
          <Chip><ShieldCheck /> Per-firm data isolation</Chip>
          <Chip><Zap /> AI document extraction</Chip>
        </ChipRow>
      </Section>

      {/* Pricing teaser */}
      <Section id="pricing">
        <SectionHead>
          <Kicker>Pricing</Kicker>
          <H2>Start free. Upgrade when it’s saving you hours.</H2>
        </SectionHead>
        <PriceCard>
          <Kicker>Free to start</Kicker>
          <Price>₹0 <small>/ to try</small></Price>
          <SubText>Create your firm account and set up your first clients today.</SubText>
          <PriceList>
            <li><CheckCircle2 /> Unlimited deadline tracking</li>
            <li><CheckCircle2 /> Document library + AI extraction</li>
            <li><CheckCircle2 /> Filing Hub &amp; billing</li>
            <li><CheckCircle2 /> WhatsApp automation (connect your number)</li>
          </PriceList>
          <CtaPrimary to="/login?mode=register" style={{ width: '100%', justifyContent: 'center' }}>
            Create your free account <ArrowRight />
          </CtaPrimary>
        </PriceCard>
      </Section>

      {/* FAQ */}
      <Section id="faq" $alt>
        <SectionHead>
          <Kicker>Questions</Kicker>
          <H2>Frequently asked</H2>
        </SectionHead>
        <FaqList>
          {FAQS.map((f) => (
            <Faq key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </Faq>
          ))}
        </FaqList>
      </Section>

      {/* Final CTA */}
      <FinalCta>
        <Container>
          <H2>Give the follow-ups to Ledgr.</H2>
          <SubText style={{ color: 'inherit', opacity: 0.9, marginBottom: 24 }}>
            Set up your practice in minutes and let the reminders, deadlines and documents run themselves.
          </SubText>
          <FinalCtaPrimary to="/login?mode=register">Start free <ArrowRight /></FinalCtaPrimary>
        </Container>
      </FinalCta>

      <Footer>
        <FooterInner>
          <Brand style={{ fontSize: '1rem' }}><LogoBadge style={{ width: 24, height: 24, fontSize: 13 }}>L</LogoBadge> Ledgr</Brand>
          <div style={{ display: 'flex', gap: 20 }}>
            <Link to="/privacy">Privacy</Link>
            <Link to="/login">Log in</Link>
            <Link to="/login?mode=register">Start free</Link>
          </div>
          <span>© {new Date().getFullYear()} Ledgr</span>
        </FooterInner>
      </Footer>
    </Page>
  );
}

export default LandingPage;
