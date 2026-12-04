/**
 * AssistantPanel — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Resizable AI chat panel with markdown rendering, edit, restore, file attach.
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styled, { keyframes, css } from 'styled-components';
import { Tooltip } from '@ledgr/ui';
import {
  X, Send, Sparkles, User as UserIcon, Paperclip,
  GripVertical, Copy, Check, Edit2, RotateCcw,
  Zap, BookOpen, MessageCircle,
} from 'lucide-react';
import { api } from '@/api/client';
import { useAuth } from '@/lib/auth';

type MsgSource = 'faq' | 'data' | 'ai' | 'needs_ai' | 'coming_soon';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: MsgSource;
  /** For a needs_ai prompt: the original user question to resend with force_ai. */
  pendingQuestion?: string;
}

/** Suggestion chips grouped by what they hit — so the user learns the free paths. */
const SUGGESTION_GROUPS: { label: string; items: string[] }[] = [
  {
    label: '⚡ Your data',
    items: [
      'Which clients have GST due this week?',
      'Show me the backlog',
      'Who has unpaid invoices?',
      'How many active clients do I have?',
    ],
  },
  {
    label: '📚 Quick answers',
    items: [
      'What is the late fee for GSTR-3B?',
      'Advance tax due dates',
      'Tax audit threshold under 44AB',
      'TDS late filing fee (234E)',
    ],
  },
];

const SOURCE_META: Record<MsgSource, { label: string; tone: 'data' | 'faq' | 'ai' }> = {
  data:     { label: 'From your data', tone: 'data' },
  faq:      { label: 'Quick answer',   tone: 'faq' },
  ai:       { label: 'AI',             tone: 'ai' },
  needs_ai: { label: 'Needs AI',       tone: 'ai' },
  // Returned when the assistant has no deterministic answer and AI is off.
  // The FAQ and live-data replies above are real features, so this is one
  // unanswerable question, not a broken panel.
  coming_soon: { label: 'Coming soon',  tone: 'faq' },
};

const STORAGE_KEY = 'assistant-conversation';

const MIN_WIDTH = 340;
const MAX_WIDTH = 800;
const DEFAULT_WIDTH = 460;

let msgCounter = 0;
const nextId = () => `msg_${++msgCounter}`;

/* ── Markdown components ────────────────────────────────────────────── */

const MdTable = styled.div`
  overflow-x: auto;
  margin: ${({ theme }) => theme.spacing[4]} 0;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  & table { width: 100%; border-collapse: collapse; font-size: ${({ theme }) => theme.typography.fontSize.base}; }
  & tr { border-bottom: 1px solid ${({ theme }) => theme.color.border}; }
  & tr:last-child { border-bottom: 0; }
  & tr:nth-child(even) { background: ${({ theme }) => theme.color.muted + '30'}; }
  & th {
    padding: 10px ${({ theme }) => theme.spacing[4]};
    text-align: left;
    font-size: ${({ theme }) => theme.typography.fontSize.xs};
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    text-transform: uppercase;
    letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
    background: ${({ theme }) => theme.color.muted};
    color: ${({ theme }) => theme.color.mutedForeground};
    border-right: 1px solid ${({ theme }) => theme.color.border};
  }
  & th:last-child { border-right: 0; }
  & td {
    padding: 10px ${({ theme }) => theme.spacing[4]};
    font-size: ${({ theme }) => theme.typography.fontSize.base};
    border-right: 1px solid ${({ theme }) => theme.color.border};
  }
  & td:last-child { border-right: 0; }
`;

const Md = styled.div`
  font-size: ${({ theme }) => theme.typography.fontSize.base};

  & h1 { font-size: ${({ theme }) => theme.typography.fontSize.xl}; font-weight: 700; margin: ${({ theme }) => `${theme.spacing[5]} 0 ${theme.spacing[2]}`}; padding-bottom: 6px; border-bottom: 1px solid ${({ theme }) => theme.color.border}; }
  & h2 { font-size: ${({ theme }) => theme.typography.fontSize.lg}; font-weight: 700; margin: ${({ theme }) => `${theme.spacing[4]} 0 ${theme.spacing[2]}`}; }
  & h3 { font-size: ${({ theme }) => theme.typography.fontSize.md}; font-weight: 600; margin: ${({ theme }) => `${theme.spacing[3]} 0 6px`}; }
  & h4 { font-size: ${({ theme }) => theme.typography.fontSize.base}; font-weight: 600; margin: ${({ theme }) => `${theme.spacing[2]} 0 4px`}; }
  & p { margin: ${({ theme }) => `${theme.spacing[2]} 0`}; line-height: 1.75; color: ${({ theme }) => theme.color.foreground}; }
  & strong { font-weight: 600; color: ${({ theme }) => theme.color.foreground}; }
  & em { font-style: italic; }
  & ul, & ol { margin: 10px 0; padding-left: 20px; display: flex; flex-direction: column; gap: 4px; }
  & ul { list-style: disc; }
  & ol { list-style: decimal; }
  & ul li::marker, & ol li::marker { color: ${({ theme }) => theme.color.primary + '99'}; }
  & li { line-height: 1.6; color: ${({ theme }) => theme.color.foreground}; }
  & code {
    background: ${({ theme }) => theme.color.primary + '14'};
    color: ${({ theme }) => theme.color.primary};
    border: 1px solid ${({ theme }) => theme.color.primary + '26'};
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 0.82em;
    font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  }
  & pre {
    background: #0d1117;
    color: #e6edf3;
    border-radius: ${({ theme }) => theme.radii.lg};
    padding: ${({ theme }) => theme.spacing[4]};
    margin: 14px 0;
    overflow-x: auto;
    font-size: 0.82em;
    font-family: ${({ theme }) => theme.typography.fontFamily.mono};
    line-height: 1.5;
    border: 1px solid #30363d;
  }
  & pre code { background: transparent; border: 0; color: inherit; padding: 0; }
  & blockquote {
    border-left: 4px solid ${({ theme }) => theme.color.primary + '66'};
    padding: 8px 12px 8px 16px;
    margin: ${({ theme }) => theme.spacing[3]} 0;
    color: ${({ theme }) => theme.color.mutedForeground};
    font-style: italic;
    background: ${({ theme }) => theme.color.primary + '0D'};
    border-radius: 0 ${({ theme }) => theme.radii.md} ${({ theme }) => theme.radii.md} 0;
  }
  & hr { margin: ${({ theme }) => theme.spacing[4]} 0; border: 0; border-top: 1px solid ${({ theme }) => theme.color.border}; }
  & a {
    color: ${({ theme }) => theme.color.primary};
    text-decoration: underline;
    text-underline-offset: 2px;
    transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  }
  & a:hover { color: ${({ theme }) => theme.color.primaryHover}; }
`;

const mdComponents: React.ComponentProps<typeof ReactMarkdown>['components'] = {
  table: ({ children }) => <MdTable><table>{children}</table></MdTable>,
  code: ({ children, ...props }) => <code {...props}>{children}</code>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
};

/* ── Layout chrome ──────────────────────────────────────────────────── */

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: flex-end;
  align-items: flex-end;
  pointer-events: none;

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    align-items: flex-start;
  }
`;

const PanelShell = styled.div`
  pointer-events: auto;
  position: relative;
  width: 100%;
  height: 100%;
  background: ${({ theme }) => theme.color.background};
  border-left: 1px solid ${({ theme }) => theme.color.border};
  box-shadow: ${({ theme }) => theme.shadow.xl};
  display: flex;
  flex-direction: column;

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    height: 100vh;
  }
`;

const ResizeHandle = styled.div`
  display: none;
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 6px;
  cursor: col-resize;
  align-items: center;
  justify-content: center;
  z-index: 10;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.primary + '33'}; }
  &:hover svg { color: ${({ theme }) => theme.color.primary + '99'}; }

  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.mutedForeground + '50'}; }

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    display: flex;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: linear-gradient(135deg, ${({ theme }) => theme.palette.teal[800]} 0%, ${({ theme }) => theme.palette.teal[700]} 100%);
  flex-shrink: 0;
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const HeaderBadge = styled.div`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.palette.teal[900]};
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: ${({ theme }) => theme.shadow.sm};
  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.accent}; }
`;

const HeaderTitle = styled.h2`
  margin: 0;
  font-size: 13px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.primaryForeground};
  line-height: 1.2;
`;

const HeaderSub = styled.p`
  margin: 0;
  font-size: 10px;
  text-transform: capitalize;
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const HeaderIconBtn = styled.button`
  padding: 6px;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.palette.teal[100]};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: rgba(255, 255, 255, 0.1); color: ${({ theme }) => theme.color.primaryForeground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.accent}; outline-offset: 2px; }
  & svg { width: 14px; height: 14px; }
`;

const MessagesList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: ${({ theme }) => `${theme.spacing[5]} ${theme.spacing[5]}`};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[6]};
`;

const MessageRow = styled.div<{ $isUser: boolean }>`
  display: flex;
  gap: ${({ theme }) => theme.spacing[3]};
  flex-direction: ${({ $isUser }) => ($isUser ? 'row-reverse' : 'row')};

  & .actions { opacity: 0; transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard}; }
  &:hover .actions { opacity: 1; }
`;

const MessageAvatar = styled.div<{ $isUser: boolean }>`
  flex-shrink: 0;
  margin-top: 2px;
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.full};
  display: flex;
  align-items: center;
  justify-content: center;
  ${({ theme, $isUser }) => $isUser
    ? css`background: ${theme.color.primary}; box-shadow: ${theme.shadow.sm};`
    : css`background: ${theme.color.primary + '15'}; border: 1px solid ${theme.color.primary + '33'};`}
  & svg { width: 14px; height: 14px; color: ${({ theme, $isUser }) => $isUser ? theme.color.primaryForeground : theme.color.primary}; }
`;

const MessageContent = styled.div<{ $isUser: boolean }>`
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: ${({ $isUser }) => ($isUser ? 'flex-end' : 'stretch')};
  gap: 6px;
  ${({ $isUser }) => !$isUser && css`flex: 1;`}
`;

const UserBubble = styled.div`
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii['2xl']};
  border-top-right-radius: 4px;
  padding: 10px ${({ theme }) => theme.spacing[4]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  max-width: 85%;
  box-shadow: ${({ theme }) => theme.shadow.sm};

  & p { margin: 0; white-space: pre-wrap; line-height: 1.6; }
`;

const ActionBar = styled.div<{ $isUser: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  justify-content: ${({ $isUser }) => ($isUser ? 'flex-end' : 'flex-start')};
`;

const ActionBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
  background: ${({ theme }) => theme.color.muted};
  border: 1px solid ${({ theme }) => theme.color.border + '99'};
  padding: 4px 8px;
  border-radius: 5px;
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.foreground}; background: ${({ theme }) => theme.color.muted + 'CC'}; }
  & svg { width: 10px; height: 10px; }
  & .check { color: ${({ theme }) => theme.color.success}; }
`;

const bounce = keyframes`
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
  40% { transform: scale(1); opacity: 1; }
`;

const TypingRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const TypingDots = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  & span {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ theme }) => theme.color.primary + '66'};
    animation: ${bounce} 1.2s infinite ease-in-out;
  }
`;

const SuggestionList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
  padding-top: 4px;
`;

const SuggestionChip = styled.button`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  background: ${({ theme }) => theme.color.muted + '99'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: 8px 12px;
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  text-align: left;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover {
    border-color: ${({ theme }) => theme.color.primary + '80'};
    color: ${({ theme }) => theme.color.primary};
    background: ${({ theme }) => theme.color.primary + '0F'};
  }
`;

const SourceChip = styled.span<{ $tone: 'data' | 'faq' | 'ai' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  padding: 2px 7px;
  border-radius: ${({ theme }) => theme.radii.full};
  ${({ theme, $tone }) => {
    const map = {
      data: { c: theme.color.success, b: theme.color.success },
      faq:  { c: theme.palette.teal[700], b: theme.palette.teal[700] },
      ai:   { c: theme.color.accent, b: theme.color.accent },
    } as const;
    const { c, b } = map[$tone];
    return css`color: ${c}; background: ${b}14; border: 1px solid ${b}33;`;
  }}
  & svg { width: 10px; height: 10px; }
`;

const AskAiBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  margin-top: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.primaryForeground};
  background: ${({ theme }) => theme.color.primary};
  border: none;
  padding: 7px 12px;
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: pointer;
  transition: background ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme }) => theme.color.primaryHover}; }
  & svg { width: 13px; height: 13px; }
`;

const SuggestionGroupLabel = styled.p`
  margin: ${({ theme }) => `${theme.spacing[3]} 0 2px`};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const EditBanner = styled.div`
  padding: 10px ${({ theme }) => theme.spacing[4]};
  background: ${({ theme }) => theme.color.warning + '15'};
  border-top: 1px solid ${({ theme }) => theme.color.warning + '4D'};
  flex-shrink: 0;
`;

const EditBannerHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  & span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: ${({ theme }) => theme.typography.fontSize.xs};
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    color: ${({ theme }) => theme.color.warning};
  }
  & svg { width: 12px; height: 12px; }
  & button {
    background: transparent;
    border: none;
    color: ${({ theme }) => theme.color.mutedForeground};
    cursor: pointer;
    &:hover { color: ${({ theme }) => theme.color.foreground}; }
  }
`;

const EditRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const EditInput = styled.input`
  flex: 1;
  height: 32px;
  padding: 0 ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.background};
  color: ${({ theme }) => theme.color.foreground};
  outline: none;
  transition: border-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:focus { border-color: ${({ theme }) => theme.color.primary}; }
`;

const ResendBtn = styled.button`
  flex-shrink: 0;
  padding: 0 ${({ theme }) => theme.spacing[3]};
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  border: none;
  cursor: pointer;
  transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:disabled { opacity: 0.5; cursor: not-allowed; }
  &:hover:not(:disabled) { background: ${({ theme }) => theme.color.primaryHover}; }
`;

const Footer = styled.div`
  padding: ${({ theme }) => theme.spacing[3]};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  flex-shrink: 0;
`;

const InputBox = styled.div`
  display: flex;
  align-items: flex-end;
  gap: ${({ theme }) => theme.spacing[2]};
  background: ${({ theme }) => theme.color.muted + '80'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii['2xl']};
  padding: 8px ${({ theme }) => theme.spacing[3]};
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:focus-within {
    border-color: ${({ theme }) => theme.color.primary + '80'};
    background: ${({ theme }) => theme.color.background};
  }
`;

const AttachBtn = styled.button`
  flex-shrink: 0;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  margin-bottom: 2px;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.primary}; }
  & svg { width: 16px; height: 16px; }
`;

const StyledTextarea = styled.textarea`
  flex: 1;
  resize: none;
  background: transparent;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.foreground};
  outline: none;
  border: none;
  min-height: 36px;
  max-height: 160px;
  padding: 8px 0;
  line-height: 1.6;

  &::placeholder { color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const SendBtn = styled.button`
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  margin-bottom: 2px;
  transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:disabled { opacity: 0.3; cursor: not-allowed; }
  &:hover:not(:disabled) { background: ${({ theme }) => theme.color.primaryHover}; }
  & svg { width: 14px; height: 14px; }
`;

const FooterHint = styled.p`
  margin: 6px ${({ theme }) => theme.spacing[1]} 0;
  text-align: center;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground + '99'};
`;

/* ── Copy button ────────────────────────────────────────────────────── */

/** Strip markdown to plain text for pasting into WhatsApp/email. */
function toPlainText(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')         // headings
    .replace(/\*\*(.+?)\*\*/g, '$1')     // bold
    .replace(/\*(.+?)\*/g, '$1')         // italic
    .replace(/`(.+?)`/g, '$1')           // inline code
    .replace(/^\s*>\s?/gm, '')           // blockquote
    .replace(/^\s*[-*]\s+/gm, '• ')      // bullets
    .replace(/\|/g, ' ')                 // table pipes
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function CopyBtn({ text, plain, label }: { text: string; plain?: boolean; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <ActionBtn type="button" onClick={() => {
      navigator.clipboard.writeText(plain ? toPlainText(text) : text);
      setCopied(true); setTimeout(() => setCopied(false), 1500);
    }}>
      {copied
        ? <><Check className="check" /> Copied</>
        : <>{plain ? <MessageCircle /> : <Copy />} {label ?? 'Copy'}</>}
    </ActionBtn>
  );
}

/* ── Message bubble ─────────────────────────────────────────────────── */

const SOURCE_ICON = { data: <Zap />, faq: <BookOpen />, ai: <Sparkles /> } as const;

function MessageBubble({
  msg, onEdit, onRestore, onAskAi, isLast,
}: {
  msg: Message;
  onEdit: (msg: Message) => void;
  onRestore: (msgId: string) => void;
  onAskAi: (question: string) => void;
  isLast: boolean;
}) {
  const isUser = msg.role === 'user';
  const meta = msg.source ? SOURCE_META[msg.source] : null;
  const showChip = !isUser && meta && msg.source !== 'needs_ai';

  return (
    <MessageRow $isUser={isUser}>
      <MessageAvatar $isUser={isUser}>
        {isUser ? <UserIcon /> : <Sparkles />}
      </MessageAvatar>

      <MessageContent $isUser={isUser}>
        {showChip && meta && (
          <SourceChip $tone={meta.tone}>{SOURCE_ICON[meta.tone]}{meta.label}</SourceChip>
        )}

        {isUser ? (
          <UserBubble><p>{msg.content}</p></UserBubble>
        ) : (
          <Md>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
              {msg.content}
            </ReactMarkdown>
          </Md>
        )}

        {msg.source === 'needs_ai' && msg.pendingQuestion && (
          <AskAiBtn type="button" onClick={() => onAskAi(msg.pendingQuestion!)}>
            <Sparkles /> Ask AI anyway (uses credits)
          </AskAiBtn>
        )}

        <ActionBar className="actions" $isUser={isUser}>
          <CopyBtn text={msg.content} />
          {!isUser && <CopyBtn text={msg.content} plain label="Copy for WhatsApp" />}
          {isUser && (
            <ActionBtn type="button" onClick={() => onEdit(msg)}><Edit2 />Edit</ActionBtn>
          )}
          {!isLast && (
            <Tooltip content="Restore conversation to this point">
              <ActionBtn type="button" onClick={() => onRestore(msg.id)}><RotateCcw />Restore</ActionBtn>
            </Tooltip>
          )}
        </ActionBar>
      </MessageContent>
    </MessageRow>
  );
}

/* ── Typing ─────────────────────────────────────────────────────────── */

function TypingIndicator() {
  return (
    <TypingRow>
      <MessageAvatar $isUser={false}><Sparkles /></MessageAvatar>
      <TypingDots>
        {[0, 120, 240].map(d => <span key={d} style={{ animationDelay: `${d}ms` }} />)}
      </TypingDots>
    </TypingRow>
  );
}

/* ── Auto-grow textarea ─────────────────────────────────────────────── */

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
    <StyledTextarea
      ref={ref}
      rows={1}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSubmit(); } }}
      disabled={disabled}
      placeholder={placeholder}
    />
  );
}

/* ── Main panel ─────────────────────────────────────────────────────── */

export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { role, name } = useAuth();
  const greeting = (): Message => ({
    id: nextId(),
    role: 'assistant',
    content: `Hello **${name || 'there'}**! 👋 I'm your Ledgr assistant.\n\n**Most answers are instant and free** — I read your live data and a built-in compliance FAQ. I only use AI credits for open-ended questions.\n\n- ⚡ **Your data** — clients, deadlines, backlog, unpaid invoices\n- 📚 **Quick answers** — late fees, due dates, audit limits, TDS\n- ✨ **AI** — anything else (drafting, advice, novel questions)\n\nWhat would you like to know?`,
  });
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) return parsed as Message[];
      }
    } catch { /* ignore corrupt storage */ }
    return [greeting()];
  });

  // Persist the conversation so it survives closing/reopening the panel.
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages)); } catch { /* quota / private mode */ }
  }, [messages]);
  const [input, setInput] = useState('');
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    let nextW = startW;
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      nextW = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startW + (startX - ev.clientX)));
      setPanelWidth(nextW);
    };
    const onUp = () => {
      isResizing.current = false;
      localStorage.setItem('assistant-panel-width', String(nextW));
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [panelWidth]);

  const buildHistory = (msgs: Message[]) =>
    msgs.slice(1)
      .filter(m => m.source !== 'needs_ai')  // don't feed the "needs AI" prompt back in
      .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

  const chat = useMutation({
    mutationFn: ({ message, history, forceAi }: { message: string; history: Array<{ role: string; content: string }>; forceAi?: boolean }) =>
      api.post<{ response: string; source?: MsgSource }>('/ai/chat', { message, history, force_ai: forceAi ?? false }),
    onSuccess: (data, variables) => {
      setMessages(prev => [...prev, {
        id: nextId(),
        role: 'assistant',
        content: data.response,
        source: data.source,
        pendingQuestion: data.source === 'needs_ai' ? variables.message : undefined,
      }]);
    },
    onError: () => {
      setMessages(prev => [...prev, { id: nextId(), role: 'assistant', content: '⚠️ Something went wrong. Please try again.' }]);
    },
  });

  const sendMessage = (text: string, historyOverride?: Message[], forceAi?: boolean) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const history = buildHistory(historyOverride ?? messages);
    // On an AI opt-in resend the user's question bubble is already on screen — don't duplicate it.
    if (!forceAi) {
      setMessages(prev => [...(historyOverride ?? prev), { id: nextId(), role: 'user', content: trimmed }]);
    }
    setInput('');
    chat.mutate({ message: trimmed, history, forceAi });
  };

  const handleAskAi = (question: string) => sendMessage(question, undefined, true);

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

  // Track viewport width so the fixed panel width applies only on wide screens
  // and stays correct across resize/orientation changes (full-width on mobile).
  const [isWide, setIsWide] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 640);
  useEffect(() => {
    const onResize = () => setIsWide(window.innerWidth >= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const panelStyle: React.CSSProperties = isWide ? { width: `${panelWidth}px` } : {};

  return (
    <Overlay>
      <PanelShell style={panelStyle}>
        <ResizeHandle onMouseDown={startResize}>
          <GripVertical />
        </ResizeHandle>

        <Header>
          <HeaderLeft>
            <HeaderBadge><Sparkles /></HeaderBadge>
            <div>
              <HeaderTitle>Ledgr AI</HeaderTitle>
              <HeaderSub>{role} · Practice Assistant</HeaderSub>
            </div>
          </HeaderLeft>
          <HeaderActions>
            <Tooltip content="Clear conversation">
              <HeaderIconBtn type="button" onClick={() => setMessages([greeting()])} aria-label="Clear conversation">
                <RotateCcw />
              </HeaderIconBtn>
            </Tooltip>
            <HeaderIconBtn type="button" onClick={onClose} aria-label="Close assistant"><X /></HeaderIconBtn>
          </HeaderActions>
        </Header>

        <MessagesList ref={scrollRef}>
          {messages.map((msg, i) => (
            <MessageBubble
              key={msg.id}
              msg={msg}
              onEdit={handleEdit}
              onRestore={handleRestore}
              onAskAi={handleAskAi}
              isLast={i === messages.length - 1}
            />
          ))}

          {chat.isPending && <TypingIndicator />}

          {messages.length === 1 && (
            <div>
              {SUGGESTION_GROUPS.map(group => (
                <div key={group.label}>
                  <SuggestionGroupLabel>{group.label}</SuggestionGroupLabel>
                  <SuggestionList>
                    {group.items.map(s => (
                      <SuggestionChip key={s} type="button" onClick={() => sendMessage(s)}>{s}</SuggestionChip>
                    ))}
                  </SuggestionList>
                </div>
              ))}
            </div>
          )}
        </MessagesList>

        {editingMsg && (
          <EditBanner>
            <EditBannerHead>
              <span><Edit2 />Editing — everything after this will be replaced</span>
              <button type="button" onClick={() => setEditingMsg(null)} aria-label="Cancel edit">
                <X style={{ width: 14, height: 14 }} />
              </button>
            </EditBannerHead>
            <EditRow>
              <EditInput
                value={editText}
                onChange={e => setEditText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitEdit(); } }}
                autoFocus
              />
              <ResendBtn type="button" onClick={submitEdit} disabled={!editText.trim() || chat.isPending}>
                Resend
              </ResendBtn>
            </EditRow>
          </EditBanner>
        )}

        <Footer>
          <InputBox>
            <input
              ref={fileRef}
              type="file"
              style={{ display: 'none' }}
              onChange={e => { if (e.target.files?.[0]) uploadAndOrganize.mutate(e.target.files[0]); }}
            />
            <Tooltip content="Attach document">
              <AttachBtn type="button" onClick={() => fileRef.current?.click()} aria-label="Attach document">
                <Paperclip />
              </AttachBtn>
            </Tooltip>
            <AutoTextarea
              value={input}
              onChange={setInput}
              onSubmit={() => sendMessage(input)}
              disabled={chat.isPending}
              placeholder="Ask anything about your practice… (Shift+Enter for new line)"
            />
            <SendBtn type="button" onClick={() => sendMessage(input)} disabled={!input.trim() || chat.isPending} aria-label="Send message">
              <Send />
            </SendBtn>
          </InputBox>
          <FooterHint>⚡ Data &amp; FAQ answers are instant and free · ✨ AI used only when needed · Always verify statutory dates</FooterHint>
        </Footer>
      </PanelShell>
    </Overlay>
  );
}
