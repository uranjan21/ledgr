import { create } from 'zustand';

interface AuthState {
  token: string | null;
  userId: string | null;
  firmId: string | null;
  role: string | null;
  name: string | null;
  isAuthenticated: boolean;
  login: (data: { access_token: string; user_id: string; firm_id: string; role: string; name: string }) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  token: localStorage.getItem('token'),
  userId: localStorage.getItem('userId'),
  firmId: localStorage.getItem('firmId'),
  role: localStorage.getItem('role'),
  name: localStorage.getItem('name'),
  isAuthenticated: !!localStorage.getItem('token'),
  login: (data) => {
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('userId', data.user_id);
    localStorage.setItem('firmId', data.firm_id);
    localStorage.setItem('role', data.role);
    localStorage.setItem('name', data.name);
    set({
      token: data.access_token,
      userId: data.user_id,
      firmId: data.firm_id,
      role: data.role,
      name: data.name,
      isAuthenticated: true,
    });
  },
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    localStorage.removeItem('firmId');
    localStorage.removeItem('role');
    localStorage.removeItem('name');
    set({ token: null, userId: null, firmId: null, role: null, name: null, isAuthenticated: false });
  },
}));
