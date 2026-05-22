import { Link, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Calendar, CheckSquare, FileText, Receipt, MessageSquare, Settings, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useState } from 'react';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/clients', icon: Users, label: 'Clients' },
  { to: '/compliance', icon: Calendar, label: 'Compliance' },
  { to: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { to: '/documents', icon: FileText, label: 'Documents' },
  { to: '/billing', icon: Receipt, label: 'Billing' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export function Layout() {
  const location = useLocation();
  const { name, logout } = useAuth();
  const [assistantOpen, setAssistantOpen] = useState(false);

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="w-64 border-r border-sidebar-border bg-sidebar text-sidebar-foreground flex flex-col shadow-[18px_0_44px_-34px_rgba(12,55,46,.75)] relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-44 bg-[radial-gradient(circle_at_80%_0%,rgba(200,164,73,.22),transparent_55%)] pointer-events-none" />
        <div className="p-6 border-b border-sidebar-border relative">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-[10px] bg-[#0c372e] text-[#e0c781] font-serif font-bold shadow-[0_18px_38px_-24px_rgba(0,0,0,.8)]">
              CA
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">CA-Desk</h1>
              <p className="text-xs text-[#c5d3cd] mt-0.5">Practice Management</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 relative">
          {navItems.map(({ to, icon: Icon, label }) => {
            const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#c8a449] text-[#3a2c08] shadow-[0_16px_32px_-24px_rgba(0,0,0,.9)]'
                    : 'text-[#c5d3cd] hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-sidebar-border space-y-1 relative">
          <button
            onClick={() => setAssistantOpen(true)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#c5d3cd] hover:bg-white/8 hover:text-white w-full"
          >
            <MessageSquare className="h-4 w-4" />
            AI Assistant
          </button>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-sm text-[#c5d3cd] truncate">{name}</span>
            <button onClick={logout} className="text-[#c5d3cd] hover:text-[#e0c781]">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
      <main className="flex-1 overflow-auto bg-transparent">
        <Outlet />
      </main>
      {assistantOpen && <AssistantPanel onClose={() => setAssistantOpen(false)} />}
    </div>
  );
}
