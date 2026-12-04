import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

/**
 * Which optional features this deployment has switched on.
 *
 * Two are off for this release — the AI features and government-portal sync.
 * The backend owns that decision (`app/core/features.py`) and publishes it at
 * GET /api/features; this hook is the only place the interface reads it, so a
 * feature can't be dark in the API while a button for it is still on screen.
 *
 * Why the UI must gate on this rather than just letting the calls fail: an AI
 * route answers 503 when it's off, which the global query handler turns into a
 * toast. Firing those queries anyway would greet every dashboard load with a
 * notice about a feature we haven't shipped.
 */
export interface Features {
  ai: boolean;
  govt_portal_sync: boolean;
}

/** Off until proven on. If /api/features is unreachable we'd rather hide a
 *  working feature than render a button that goes nowhere. */
const ALL_OFF: Features = { ai: false, govt_portal_sync: false };

export function useFeatures(): Features {
  const { data } = useQuery<Features>({
    queryKey: ['features'],
    queryFn: () => api.get<Features>('/features'),
    // Flags change only on redeploy, and a redeploy reloads the app anyway.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  return data ?? ALL_OFF;
}
