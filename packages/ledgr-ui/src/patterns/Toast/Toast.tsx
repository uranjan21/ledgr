/**
 * Toast — fire-and-forget notifications.
 *
 * Usage: mount <Toaster /> once near the app root. Anywhere call:
 *   toast.success('Saved')
 *   toast.error('Failed')
 *   toast('Something happened', { description: 'Details', duration: 6000 })
 */
import { useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import styled, { keyframes } from 'styled-components';
import { Portal } from '../../utils/Portal';

export type ToastTone = 'default' | 'success' | 'warning' | 'destructive' | 'info';

export interface ToastOptions {
  description?: ReactNode;
  duration?: number;
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
}

interface ToastEntry extends ToastOptions {
  id: number;
  message: ReactNode;
  tone: ToastTone;
  duration: number;
}

type Listener = (toasts: ToastEntry[]) => void;
const listeners = new Set<Listener>();
let store: ToastEntry[] = [];
let nextId = 1;

function emit() { listeners.forEach(l => l(store)); }

function push(message: ReactNode, opts: ToastOptions = {}): number {
  const entry: ToastEntry = {
    id: nextId++,
    message,
    tone: opts.tone ?? 'default',
    duration: opts.duration ?? 4000,
    description: opts.description,
    action: opts.action,
  };
  store = [...store, entry];
  emit();
  return entry.id;
}

function dismiss(id: number) {
  store = store.filter(t => t.id !== id);
  emit();
}

export const toast = Object.assign(
  (message: ReactNode, opts?: ToastOptions) => push(message, opts),
  {
    success:     (message: ReactNode, opts?: ToastOptions) => push(message, { ...opts, tone: 'success' }),
    error:       (message: ReactNode, opts?: ToastOptions) => push(message, { ...opts, tone: 'destructive' }),
    warning:     (message: ReactNode, opts?: ToastOptions) => push(message, { ...opts, tone: 'warning' }),
    info:        (message: ReactNode, opts?: ToastOptions) => push(message, { ...opts, tone: 'info' }),
    dismiss,
  },
);

/* ── Toaster ─────────────────────────────────────────────────────────── */

const slideIn = keyframes`
  from { opacity: 0; transform: translateX(100%); }
  to   { opacity: 1; transform: translateX(0); }
`;
const slideOut = keyframes`
  from { opacity: 1; transform: translateX(0); }
  to   { opacity: 0; transform: translateX(100%); }
`;

const Stack = styled.div`
  position: fixed;
  top: ${({ theme }) => theme.spacing[5]};
  right: ${({ theme }) => theme.spacing[5]};
  z-index: ${({ theme }) => theme.zIndex.toast};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
  max-width: 380px;
  width: calc(100vw - ${({ theme }) => theme.spacing[10]});
  pointer-events: none;
`;

const toneStyle = (tone: ToastTone) => ({
  default:     { bg: 'card',        fg: 'foreground',           accent: 'primary'     },
  success:     { bg: 'card',        fg: 'foreground',           accent: 'success'     },
  destructive: { bg: 'card',        fg: 'foreground',           accent: 'destructive' },
  warning:     { bg: 'card',        fg: 'foreground',           accent: 'warning'     },
  info:        { bg: 'card',        fg: 'foreground',           accent: 'info'        },
}[tone]);

const Card = styled.div<{ $tone: ToastTone; $closing: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  background: ${({ theme, $tone }) => theme.color[toneStyle($tone).bg as 'card']};
  color: ${({ theme }) => theme.color.foreground};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-left: 4px solid ${({ theme, $tone }) => theme.color[toneStyle($tone).accent as 'primary']};
  border-radius: ${({ theme }) => theme.radii.md};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  pointer-events: auto;
  animation: ${({ $closing }) => $closing ? slideOut : slideIn} ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard} forwards;
`;

const Message = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
  min-width: 0;
`;

const Title = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  margin: 0;
`;

const Description = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

const ActionBtn = styled.button`
  flex-shrink: 0;
  background: transparent;
  border: none;
  padding: 0;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.primary};
  cursor: pointer;
  &:hover { text-decoration: underline; }
`;

const CloseBtn = styled.button`
  flex-shrink: 0;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  padding: 2px;
  border-radius: ${({ theme }) => theme.radii.sm};
  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 14px; height: 14px; }
`;

function ToastItem({ entry, onClose }: { entry: ToastEntry; onClose: () => void }) {
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => {
    setClosing(true);
    window.setTimeout(onClose, 200);
  }, [onClose]);
  useEffect(() => {
    const t = window.setTimeout(close, entry.duration);
    return () => window.clearTimeout(t);
  }, [entry.duration, close]);
  return (
    <Card $tone={entry.tone} $closing={closing} role="status" aria-live="polite">
      <Message>
        <Title>{entry.message}</Title>
        {entry.description && <Description>{entry.description}</Description>}
      </Message>
      {entry.action && (
        <ActionBtn onClick={() => { entry.action!.onClick(); close(); }}>
          {entry.action.label}
        </ActionBtn>
      )}
      <CloseBtn onClick={close} aria-label="Dismiss notification">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
      </CloseBtn>
    </Card>
  );
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastEntry[]>(store);
  useEffect(() => {
    const l: Listener = (t) => setToasts(t);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return (
    <Portal>
      <Stack aria-live="polite" aria-relevant="additions">
        {toasts.map(t => (
          <ToastItem key={t.id} entry={t} onClose={() => dismiss(t.id)} />
        ))}
      </Stack>
    </Portal>
  );
}
