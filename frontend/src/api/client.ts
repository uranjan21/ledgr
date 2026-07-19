// In dev the Vite proxy forwards /api → http://localhost:8000/api (no CORS).
// In production set VITE_API_URL to the full backend URL.
import { useAuth } from '../lib/auth';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * The JWT lasts 24h. Without this, a token expiring mid-session left every
 * query 401ing while `isAuthenticated` stayed true (the token is still in
 * localStorage) — the user sat on a permanently broken app until they
 * happened to reload.
 *
 * Only fires when a token was actually sent: a 401 from /auth/login is bad
 * credentials, not an expired session, and must not trigger a redirect loop.
 */
let sessionExpiryHandled = false;

function handleUnauthorized() {
  if (sessionExpiryHandled) return;
  sessionExpiryHandled = true;

  useAuth.getState().logout();

  if (window.location.pathname !== '/login') {
    window.location.assign('/login?expired=1');
  }
}

function assertOk(res: Response, sentToken: boolean) {
  if (res.ok) return;
  if (res.status === 401 && sentToken) handleUnauthorized();
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    assertOk(res, !!token);
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new ApiError(res.status, body.detail || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

async function download(path: string): Promise<Blob> {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    assertOk(res, !!token);
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new ApiError(res.status, body.detail || res.statusText);
  }
  return res.blob();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, formData: FormData) =>
    request<T>(path, { method: 'POST', body: formData }),
  download,
};
