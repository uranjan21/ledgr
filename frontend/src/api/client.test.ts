/**
 * API client — auth header handling and the global 401 (session-expiry) path.
 *
 * The 401 path is easy to get subtly wrong in a way that's invisible until it
 * hurts: too eager and a failed login logs you out mid-typing or loops on
 * /login; too lax and an expired token leaves the user on a silently broken app.
 */
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';

const { logoutSpy } = vi.hoisted(() => ({ logoutSpy: vi.fn() }));
vi.mock('../lib/auth', () => ({
  useAuth: { getState: () => ({ logout: logoutSpy }) },
}));

const assignSpy = vi.fn();

function mockResponse(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'x',
    json: async () => body,
    blob: async () => new Blob(),
  } as unknown as Response;
}

async function freshClient() {
  // The module keeps a `sessionExpiryHandled` latch, so each test needs a
  // clean module instance or the second 401 in the suite would be swallowed.
  vi.resetModules();
  return (await import('./client')).api;
}

beforeEach(() => {
  localStorage.clear();
  logoutSpy.mockClear();
  assignSpy.mockClear();
  vi.stubGlobal('fetch', vi.fn());
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { pathname: '/clients', assign: assignSpy },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('auth header', () => {
  it('attaches a Bearer token when one is stored', async () => {
    localStorage.setItem('token', 'tok-123');
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(200, { ok: true }));

    const api = await freshClient();
    await api.get('/clients');

    const headers = (fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].headers;
    expect(headers.Authorization).toBe('Bearer tok-123');
  });

  it('omits the header entirely when unauthenticated', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(200, {}));

    const api = await freshClient();
    await api.get('/health');

    const headers = (fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].headers;
    expect(headers.Authorization).toBeUndefined();
  });
});

describe('401 handling', () => {
  it('logs out and redirects when an authenticated request expires', async () => {
    localStorage.setItem('token', 'expired-token');
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(401, { detail: 'Not authenticated' }));

    const api = await freshClient();
    await expect(api.get('/clients')).rejects.toMatchObject({ status: 401 });

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(assignSpy).toHaveBeenCalledWith('/login?expired=1');
  });

  it('does NOT log out on a 401 from an unauthenticated request', async () => {
    // This is the failed-login case: wrong password returns 401, but there is
    // no session to expire. Treating it as expiry would fight the login form.
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(401, { detail: 'Invalid credentials' }));

    const api = await freshClient();
    await expect(api.post('/auth/login', { email: 'a@b.c', password: 'nope' }))
      .rejects.toMatchObject({ status: 401 });

    expect(logoutSpy).not.toHaveBeenCalled();
    expect(assignSpy).not.toHaveBeenCalled();
  });

  it('handles only the first 401 when several requests fail together', async () => {
    // A dashboard fires many queries at once; every one of them 401s. Without
    // the latch the user gets N logouts and N navigations.
    localStorage.setItem('token', 'expired-token');
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(401, {}));

    const api = await freshClient();
    await Promise.allSettled([api.get('/a'), api.get('/b'), api.get('/c')]);

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(assignSpy).toHaveBeenCalledTimes(1);
  });

  it('does not redirect when already on /login', async () => {
    localStorage.setItem('token', 'expired-token');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { pathname: '/login', assign: assignSpy },
    });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(401, {}));

    const api = await freshClient();
    await expect(api.get('/auth/me')).rejects.toMatchObject({ status: 401 });

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(assignSpy).not.toHaveBeenCalled(); // no redirect loop
  });
});

describe('other failures', () => {
  it('surfaces the server detail message and status', async () => {
    localStorage.setItem('token', 'tok');
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(
      mockResponse(503, { detail: 'AI not configured: ANTHROPIC_API_KEY is not configured.' }),
    );

    const api = await freshClient();
    await expect(api.get('/ai/backlog-plan')).rejects.toMatchObject({
      status: 503,
      message: 'AI not configured: ANTHROPIC_API_KEY is not configured.',
    });
    // A 503 is not an auth problem — it must never sign the user out.
    expect(logoutSpy).not.toHaveBeenCalled();
  });

  it('returns undefined for 204 No Content instead of parsing a body', async () => {
    localStorage.setItem('token', 'tok');
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValue(mockResponse(204));

    const api = await freshClient();
    await expect(api.delete('/clients/abc')).resolves.toBeUndefined();
  });
});
