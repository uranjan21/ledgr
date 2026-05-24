import { useState, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Calendar, CheckSquare, FileText,
  Receipt, Settings, LogOut, ChevronLeft, ChevronRight,
  Menu, MessageSquare, Shield, Search, HelpCircle, BookOpen, BarChart3,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent } from '@/components/ui/sheet';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/clients', icon: Users, label: 'Clients' },
  { to: '/compliance', icon: Calendar, label: 'Compliance' },
  { to: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { to: '/documents', icon: FileText, label: 'Documents' },
  { to: '/billing', icon: Receipt, label: 'Billing' },
  { to: '/filing', icon: BarChart3, label: 'Filing Hub' },
];

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-[#e0c781] text-[#3a2c08]',
  maintainer: 'bg-blue-200 text-blue-900',
  staff: 'bg-gray-200 text-gray-700',
};

function NavLink({ to, icon: Icon, label, collapsed }: { to: string; icon: React.ElementType; label: string; collapsed: boolean }) {
  const location = useLocation();
  const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
  return (
    <Link
      to={to}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all duration-150 ${collapsed ? 'justify-center' : ''} ${
        active
          ? 'bg-[#c8a449] text-[#3a2c08] shadow-md'
          : 'text-[#c5d3cd] hover:bg-white/10 hover:text-white'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span>{label}</span>}
    </Link>
  );
}

function SidebarContent({ collapsed }: { collapsed: boolean }) {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const initials = name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'CA';

  return (
    <div className="flex flex-col h-full">
      <div className={`p-4 border-b border-sidebar-border ${collapsed ? 'items-center flex flex-col' : ''}`}>
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#0c372e] text-[#e0c781] font-serif font-bold text-sm shadow-lg">
            L
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <h1 className="text-base font-bold text-white leading-tight">Ledgr</h1>
              <p className="text-xs text-[#c5d3cd]">Practice Management</p>
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
        {navItems.map(item => <NavLink key={item.to} {...item} collapsed={collapsed} />)}
        {(role === 'owner') && (
          <NavLink to="/admin" icon={Shield} label="Admin" collapsed={collapsed} />
        )}
        <NavLink to="/guide" icon={BookOpen} label="Guide" collapsed={collapsed} />
        <NavLink to="/settings" icon={Settings} label="Settings" collapsed={collapsed} />
      </nav>

      <div className="p-2 border-t border-sidebar-border space-y-1">
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2 px-2 py-1.5'}`}>
          <Avatar className="h-7 w-7 shrink-0">
            <AvatarFallback className="text-xs bg-[#3d7a5f] text-white">{initials}</AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="text-xs text-white font-medium truncate">{name}</p>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${ROLE_COLORS[role || 'staff'] || ROLE_COLORS.staff}`}>
                {role}
              </span>
            </div>
          )}
          {!collapsed && (
            <button onClick={() => { logout(); navigate('/login'); }} className="text-[#c5d3cd] hover:text-[#e0c781] p-1">
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  // Close mobile drawer on navigation
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const sidebarWidth = collapsed ? 'w-16' : 'w-64';

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* ── Desktop Sidebar ── */}
      <aside className={`hidden md:flex flex-col ${sidebarWidth} transition-all duration-200 bg-sidebar border-r border-sidebar-border relative shrink-0`}>
        <div className="absolute inset-x-0 top-0 h-44 bg-[radial-gradient(circle_at_80%_0%,rgba(200,164,73,.18),transparent_55%)] pointer-events-none" />
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={() => setCollapsed(c => !c)}
          className="absolute -right-3 top-20 z-10 h-6 w-6 rounded-full bg-sidebar border border-sidebar-border flex items-center justify-center text-[#c5d3cd] hover:text-white shadow-md"
        >
          {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </button>
      </aside>

      {/* ── Mobile Sidebar (Sheet) ── */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0 bg-sidebar border-sidebar-border">
          <SidebarContent collapsed={false} />
        </SheetContent>
      </Sheet>

      {/* ── Main Area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* ── Header ── */}
        <Header onMobileMenuClick={() => setMobileOpen(true)} />

        {/* ── Page Content ── */}
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>

      {/* ── Floating AI Chat Button ── */}
      <button
        onClick={() => setAssistantOpen(true)}
        className="fixed bottom-6 right-6 z-40 h-13 w-13 rounded-full bg-[#114b3f] text-white shadow-[0_8px_32px_-8px_rgba(17,75,63,0.7)] flex items-center justify-center hover:bg-[#0c372e] transition-all duration-200 hover:scale-105"
        title="AI Assistant"
        aria-label="Open AI Assistant"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      {/* ── AI Assistant Panel ── */}
      {assistantOpen && <AssistantPanel onClose={() => setAssistantOpen(false)} />}
    </div>
  );
}

function Header({ onMobileMenuClick }: { onMobileMenuClick: () => void }) {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initials = name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'CA';

  // Derive page title from path
  const PAGE_TITLES: Record<string, string> = {
    '/': 'Dashboard', '/clients': 'Clients', '/compliance': 'Compliance',
    '/tasks': 'Tasks', '/documents': 'Documents', '/billing': 'Billing',
    '/settings': 'Settings', '/admin': 'Admin', '/support': 'Support',
    '/privacy': 'Privacy Policy',
  };
  const key = Object.keys(PAGE_TITLES).sort((a, b) => b.length - a.length).find(k => location.pathname.startsWith(k)) || '/';
  const pageTitle = PAGE_TITLES[key];

  return (
    <header className="h-14 border-b border-border bg-card/80 backdrop-blur-sm flex items-center px-4 gap-3 shrink-0 z-30">
      {/* Mobile menu button */}
      <button onClick={onMobileMenuClick} className="md:hidden text-muted-foreground hover:text-foreground">
        <Menu className="h-5 w-5" />
      </button>

      <h2 className="font-heading font-semibold text-foreground hidden md:block">{pageTitle}</h2>

      {/* Search */}
      <div className="flex-1 max-w-sm ml-4 hidden sm:block">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search clients, tasks, docs..."
            className="w-full h-8 pl-8 pr-3 text-sm rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {/* Search icon on mobile */}
        <button className="sm:hidden text-muted-foreground hover:text-foreground">
          <Search className="h-4 w-4" />
        </button>

        {/* User avatar + dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-accent transition-colors">
              <Avatar className="h-7 w-7">
                <AvatarFallback className="text-xs bg-[#3d7a5f] text-white">{initials}</AvatarFallback>
              </Avatar>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-medium text-foreground leading-tight">{name}</p>
                <p className="text-[10px] text-muted-foreground capitalize">{role}</p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="font-normal">
              <p className="font-semibold">{name}</p>
              <p className="text-xs text-muted-foreground capitalize">{role}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/settings')}>
              <Settings className="h-4 w-4 mr-2" /> Settings
            </DropdownMenuItem>
            {role === 'owner' && (
              <DropdownMenuItem onClick={() => navigate('/admin')}>
                <Shield className="h-4 w-4 mr-2" /> Admin Panel
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => navigate('/support')}>
              <HelpCircle className="h-4 w-4 mr-2" /> Support
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => { logout(); navigate('/login'); }} className="text-destructive">
              <LogOut className="h-4 w-4 mr-2" /> Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
