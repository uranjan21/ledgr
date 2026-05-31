import { QueryClient, MutationCache } from '@tanstack/react-query';
import { toast } from '@ledgr/ui';

/** Pull a human-readable message out of whatever a mutation threw. */
function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return 'Something went wrong. Please try again.';
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
  // Global safety net: any mutation that fails without its own onError still
  // surfaces feedback to the user instead of silently doing nothing.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      // Skip if the mutation defines its own onError — it owns the UX there.
      if (mutation.options.onError) return;
      toast.error('Action failed', { description: errorMessage(error) });
    },
  }),
});
