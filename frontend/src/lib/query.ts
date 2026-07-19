import { QueryClient, MutationCache, QueryCache } from '@tanstack/react-query';
import { toast } from '@ledgr/ui';

/** Pull a human-readable message out of whatever a mutation threw. */
function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return 'Something went wrong. Please try again.';
}

/** 401s are handled globally in api/client.ts (logout + redirect) — retrying
 *  them just delays that, and toasting them duplicates the redirect. */
function isAuthError(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { status?: number }).status === 401;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
  // Global safety net for reads: many pages render only a skeleton or an empty
  // state on fetch failure, so without this a failed query is silent.
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (isAuthError(error)) return;
      // Don't re-toast a query that already has data on screen — a failed
      // background refetch shouldn't nag when the user can still see content.
      if (query.state.data !== undefined) return;
      toast.error("Couldn't load data", { description: errorMessage(error) });
    },
  }),
  // Global safety net: any mutation that fails without its own onError still
  // surfaces feedback to the user instead of silently doing nothing.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      // Skip if the mutation defines its own onError — it owns the UX there.
      if (mutation.options.onError) return;
      if (isAuthError(error)) return; // handled globally by api/client.ts

      toast.error('Action failed', { description: errorMessage(error) });
    },
  }),
});
