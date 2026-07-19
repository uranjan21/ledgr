import { create } from 'zustand';
import { queryClient } from './query';

const STORAGE_KEYS = ['token', 'userId', 'firmId', 'role', 'name', 'email'] as const;

interface AuthState {
  token: string | null;
  userId: string | null;
  firmId: string | null;
  role: string | null;
  name: string | null;
  email: string | null;
  isAuthenticated: boolean;
  login: (data: { access_token: string; user_id: string; firm_id: string; role: string; name: string; email?: string }) => void;
  /** Swap in a freshly-issued token for the SAME session (see /auth/refresh).
   *  Unlike login() this must not clear the query cache — it runs on a timer
   *  while the user is working, and wiping their loaded data every 30 minutes
   *  would be a visible, pointless refetch storm. */
  refreshSession: (data: { access_token: string; role: string; name: string; email?: string }) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  token: localStorage.getItem('token'),
  userId: localStorage.getItem('userId'),
  firmId: localStorage.getItem('firmId'),
  role: localStorage.getItem('role'),
  name: localStorage.getItem('name'),
  email: localStorage.getItem('email'),
  isAuthenticated: !!localStorage.getItem('token'),

  login: (data) => {
    // Wipe ALL cached queries from previous session before storing new identity
    queryClient.clear();

    STORAGE_KEYS.forEach(k => localStorage.removeItem(k));
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('userId', data.user_id);
    localStorage.setItem('firmId', data.firm_id);
    localStorage.setItem('role', data.role);
    localStorage.setItem('name', data.name);
    if (data.email) localStorage.setItem('email', data.email);

    set({
      token: data.access_token,
      userId: data.user_id,
      firmId: data.firm_id,
      role: data.role,
      name: data.name,
      email: data.email ?? null,
      isAuthenticated: true,
    });
  },

  refreshSession: (data) => {
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('role', data.role);
    localStorage.setItem('name', data.name);
    if (data.email) localStorage.setItem('email', data.email);

    set({
      token: data.access_token,
      role: data.role,
      name: data.name,
      ...(data.email ? { email: data.email } : {}),
      isAuthenticated: true,
    });
  },

  logout: () => {
    // Clear ALL React Query cache — prevents stale firm data from leaking to next user
    queryClient.clear();
    STORAGE_KEYS.forEach(k => localStorage.removeItem(k));
    set({ token: null, userId: null, firmId: null, role: null, name: null, email: null, isAuthenticated: false });
  },
}));
