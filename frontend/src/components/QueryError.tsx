import { AlertTriangle } from 'lucide-react';
import { Button, EmptyState } from '@ledgr/ui';

interface QueryErrorProps {
  /** The `error` from a TanStack Query result. */
  error: unknown;
  /** Usually the query's `refetch`. Omit to hide the retry button. */
  onRetry?: () => void;
  /** What failed to load, e.g. "clients" → "Couldn't load clients". */
  what?: string;
  fullHeight?: boolean;
}

function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Standard failure state for a `useQuery`. Most pages previously rendered only a
 * skeleton or an empty state on error, so a failed fetch looked identical to
 * "no data yet" — with no way to retry short of reloading the page.
 *
 * 401s are handled globally (api/client.ts logs out and redirects), so this is
 * only for genuine load failures.
 */
export function QueryError({ error, onRetry, what, fullHeight = false }: QueryErrorProps) {
  return (
    <EmptyState
      icon={<AlertTriangle aria-hidden="true" />}
      title={what ? `Couldn't load ${what}` : "Couldn't load this"}
      description={messageOf(error)}
      fullHeight={fullHeight}
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : undefined
      }
    />
  );
}
