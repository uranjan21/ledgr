/**
 * Auth store — the tenant boundary on the client side.
 *
 * The dangerous bug class here is one user's cached data surviving into another
 * user's session (every query is firm-scoped server-side, but a stale cache
 * would still *render* the previous firm's rows). login/logout must therefore
 * clear the query cache; refreshSession must NOT, since it runs on a timer
 * during normal use.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock is hoisted above module-level consts, so the spy has to be created
// inside vi.hoisted to exist by the time the factory runs.
const { clearSpy } = vi.hoisted(() => ({ clearSpy: vi.fn() }));
vi.mock('./query', () => ({ queryClient: { clear: clearSpy } }));

import { useAuth } from './auth';

const SESSION = {
  access_token: 'token-a',
  user_id: 'user-1',
  firm_id: 'firm-1',
  role: 'owner',
  name: 'CA Rajesh Sharma',
  email: 'demo@ledgr.in',
};

beforeEach(() => {
  localStorage.clear();
  clearSpy.mockClear();
  useAuth.setState({
    token: null, userId: null, firmId: null,
    role: null, name: null, email: null, isAuthenticated: false,
  });
});

describe('login', () => {
  it('stores identity in both the store and localStorage', () => {
    useAuth.getState().login(SESSION);

    const s = useAuth.getState();
    expect(s.isAuthenticated).toBe(true);
    expect(s.token).toBe('token-a');
    expect(s.firmId).toBe('firm-1');
    expect(s.role).toBe('owner');
    // api/client.ts reads the token straight out of localStorage, not the store.
    expect(localStorage.getItem('token')).toBe('token-a');
    expect(localStorage.getItem('firmId')).toBe('firm-1');
  });

  it('clears the query cache so the previous session’s data cannot leak', () => {
    useAuth.getState().login(SESSION);
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('does not retain the previous user’s fields when a different user logs in', () => {
    useAuth.getState().login(SESSION);
    useAuth.getState().login({
      access_token: 'token-b', user_id: 'user-2', firm_id: 'firm-2',
      role: 'staff', name: 'Priya Mehta',
      // no email on this session
    });

    const s = useAuth.getState();
    expect(s.firmId).toBe('firm-2');
    expect(s.role).toBe('staff');
    expect(s.email).toBeNull();
    expect(localStorage.getItem('email')).toBeNull();
  });
});

describe('logout', () => {
  it('wipes the store, localStorage, and the query cache', () => {
    useAuth.getState().login(SESSION);
    clearSpy.mockClear();

    useAuth.getState().logout();

    const s = useAuth.getState();
    expect(s.isAuthenticated).toBe(false);
    expect(s.token).toBeNull();
    expect(s.firmId).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('role')).toBeNull();
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });
});

describe('refreshSession', () => {
  it('swaps in the new token while keeping the session identity', () => {
    useAuth.getState().login(SESSION);

    useAuth.getState().refreshSession({
      access_token: 'token-refreshed',
      role: 'owner',
      name: 'CA Rajesh Sharma',
      email: 'demo@ledgr.in',
    });

    const s = useAuth.getState();
    expect(s.token).toBe('token-refreshed');
    expect(localStorage.getItem('token')).toBe('token-refreshed');
    expect(s.isAuthenticated).toBe(true);
    // Same session — firm/user must survive a refresh.
    expect(s.firmId).toBe('firm-1');
    expect(s.userId).toBe('user-1');
  });

  it('does NOT clear the query cache', () => {
    useAuth.getState().login(SESSION);
    clearSpy.mockClear();

    useAuth.getState().refreshSession({
      access_token: 'token-refreshed', role: 'owner', name: 'CA Rajesh Sharma',
    });

    // This runs every 30 minutes while the user works — clearing here would
    // blow away all loaded data and trigger a full refetch storm.
    expect(clearSpy).not.toHaveBeenCalled();
  });

  it('picks up a role change from the server', () => {
    useAuth.getState().login(SESSION);

    useAuth.getState().refreshSession({
      access_token: 'token-refreshed', role: 'maintainer', name: 'CA Rajesh Sharma',
    });

    expect(useAuth.getState().role).toBe('maintainer');
    expect(localStorage.getItem('role')).toBe('maintainer');
  });
});
