import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Calendar, CheckSquare, FileText,
  Receipt, Settings, LogOut, ChevronLeft, ChevronRight, ChevronDown,
  Menu, MessageSquare, Shield, Search, BookOpen, BarChart3,
  Bell, X, ArrowLeft, Home,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';

interface NavCategory {
  label: string;
  items: NavItem[];
}
interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  tooltip: string;
  ownerOnly?: boolean;
}

const NAV_CATEGORIES: NavCategory[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard', tooltip: 'Practice overview & daily brief' },
    ],
  },
  {
    label: 'Client Management',
    items: [
      { to: '/clients', icon: Users, label: 'Clients', tooltip: 'Manage client records & contacts' },
      { to: '/tasks', icon: CheckSquare, label: 'Tasks', tooltip: 'Track & assign work items' },
      { to: '/documents', icon: FileText, label: 'Documents', tooltip: 'Upload, analyze & manage docs' },
    ],
  },
  {
    label: 'Compliance & Filing',
    items: [
      { to: '/compliance', icon: Calendar, label: 'Compliance', tooltip: 'Track deadlines & events' },
      { to: '/filing', icon: BarChart3, label: 'Filing Hub', tooltip: 'GST filing, reminders & collection' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/billing', icon: Receipt, label: 'Billing', tooltip: 'Invoices & recurring billing' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/admin', icon: Shield, label: 'Admin', tooltip: 'Team, salary & payments', ownerOnly: true },
      { to: '/settings', icon: Settings, label: 'Settings', tooltip: 'Firm profile & audit settings' },
    ],
  },
  {
    label: 'Help',
    items: [
      { to: '/guide', icon: BookOpen, label: 'Guide', tooltip: 'Learn how to use Ledgr' },
    ],
  },
];

const BREADCRUMB_MAP: Record<string, { label: string; icon: React.ElementType }> = {
  '/': { label: 'Dashboard', icon: LayoutDashboard },
  '/clients': { label: 'Clients', icon: Users },
  '/compliance': { label: 'Compliance', icon: Calendar },
  '/tasks': { label: 'Tasks', icon: CheckSquare },
  '/documents': { label: 'Documents', icon: FileText },
  '/billing': { label: 'Billing', icon: Receipt },
  '/filing': { label: 'Filing Hub', icon: BarChart3 },
  '/admin': { label: 'Admin', icon: Shield },
  '/settings': { label: 'Settings', icon: Settings },
  '/support': { label: 'Support', icon: MessageSquare },
  '/guide': { label: 'Guide', icon: BookOpen },
};

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-[#e0c781] text-[#3a2c08]',
  maintainer: 'bg-blue-200 text-blue-900',
  staff: 'bg-gray-200 text-gray-700',
};

function NavLink({ to, icon: Icon, label, tooltip, collapsed }: NavItem & { collapsed: boolean }) {
  const location = useLocation();
  const active = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  return (
    <Link
      to={to}
      title={collapsed ? `${label} — ${tooltip}` : tooltip}
      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 group ${collapsed ? 'justify-center' : ''} ${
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
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (label: string) => {
    setCollapsedSections(prev => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className={`p-4 border-b border-sidebar-border ${collapsed ? 'items-center flex flex-col' : ''}`}>
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#0c372e] text-[#e0c781] font-serif font-bold text-sm shadow-lg ring-1 ring-[#e0c781]/20">
            L
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <h1 className="text-base font-bold text-white leading-tight">Ledgr</h1>
              <p className="text-[10px] text-[#c5d3cd] tracking-wide uppercase">Practice Management</p>
            </div>
          )}
        </div>
      </div>

      {/* Nav Categories */}
      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {NAV_CATEGORIES.map(cat => {
          const filteredItems = cat.items.filter(item => !item.ownerOnly || role === 'owner');
          if (filteredItems.length === 0) return null;

          const isCollapsedSection = collapsedSections[cat.label] ?? false;

          return (
            <div key={cat.label}>
              {!collapsed && (
                <button
                  onClick={() => toggleSection(cat.label)}
                  className="flex items-center justify-between w-full px-3 py-1.5 text-[10px] font-semibold text-[#c5d3cd]/60 uppercase tracking-wider hover:text-[#c5d3cd] transition-colors"
                >
                  <span>{cat.label}</span>
                  <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${isCollapsedSection ? '-rotate-90' : ''}`} />
                </button>
              )}
              {collapsed && <div className="my-1 mx-3 h-px bg-sidebar-border" />}
              {!isCollapsedSection && (
                <div className="space-y-0.5">
                  {filteredItems.map(item => (
                    <NavLink key={item.to} {...item} collapsed={collapsed} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Section */}
      <div className="p-2 border-t border-sidebar-border">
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
            <button
              onClick={() => { logout(); navigate('/login'); }}
              title="Sign out"
              className="text-[#c5d3cd] hover:text-[#e0c781] p-1"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Global Search ────────────────────────────────────────────────────────────
interface SearchResult {
  type: 'client' | 'task' | 'document';
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const { data: clients = [] } = useQuery<Array<{ id: string; name: string; email: string; phone: string }>>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
    staleTime: 60_000,
  });
  const { data: tasks = [] } = useQuery<Array<{ id: string; title: string; status: string; assignee_name: string | null }>>({
    queryKey: ['tasks'],
    queryFn: () => api.get('/tasks'),
    staleTime: 60_000,
  });
  const { data: documents = [] } = useQuery<Array<{ id: string; filename: string; client_name: string }>>({
    queryKey: ['documents'],
    queryFn: () => api.get('/documents'),
    staleTime: 60_000,
  });

  const results: SearchResult[] = useMemo(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.toLowerCase();
    const out: SearchResult[] = [];

    clients.forEach(c => {
      if (c.name.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.phone?.includes(q)) {
        out.push({ type: 'client', id: c.id, title: c.name, subtitle: c.email || c.phone || '', url: `/clients/${c.id}` });
      }
    });
    tasks.forEach(t => {
      if (t.title.toLowerCase().includes(q)) {
        out.push({ type: 'task', id: t.id, title: t.title, subtitle: `Status: ${t.status}`, url: '/tasks' });
      }
    });
    documents.forEach(d => {
      if (d.filename.toLowerCase().includes(q) || d.client_name?.toLowerCase().includes(q)) {
        out.push({ type: 'document', id: d.id, title: d.filename, subtitle: d.client_name || '', url: '/documents' });
      }
    });

    return out.slice(0, 8);
  }, [query, clients, tasks, documents]);

  const showDropdown = focused && query.length >= 2;

  const handleSelect = (result: SearchResult) => {
    navigate(result.url);
    setQuery('');
    inputRef.current?.blur();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        inputRef.current?.blur();
        setQuery('');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const TYPE_ICONS: Record<string, React.ElementType> = {
    client: Users, task: CheckSquare, document: FileText,
  };
  const TYPE_COLORS: Record<string, string> = {
    client: 'text-blue-500', task: 'text-amber-500', document: 'text-green-500',
  };

  return (
    <div className="relative flex-1 max-w-md">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 200)}
          placeholder="Search clients, tasks, docs...  ⌘K"
          className="w-full h-8 pl-8 pr-8 text-sm rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-ring transition-all"
        />
        {query && (
          <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
          {results.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              <Search className="h-5 w-5 mx-auto mb-2 opacity-30" />
              No results for "{query}"
            </div>
          ) : (
            <div className="py-1">
              {results.map(r => {
                const Icon = TYPE_ICONS[r.type];
                return (
                  <button
                    key={`${r.type}-${r.id}`}
                    onMouseDown={() => handleSelect(r)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/50 transition-colors"
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${TYPE_COLORS[r.type]}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{r.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{r.subtitle}</p>
                    </div>
                    <span className="text-[10px] text-muted-foreground/60 uppercase font-medium shrink-0">{r.type}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Breadcrumbs ──────────────────────────────────────────────────────────────
function Breadcrumbs() {
  const location = useLocation();
  const navigate = useNavigate();

  const crumbs = useMemo(() => {
    const path = location.pathname;
    if (path === '/') return [];

    const segments = path.split('/').filter(Boolean);
    const result: Array<{ label: string; href: string; icon?: React.ElementType }> = [];

    let currentPath = '';
    for (let i = 0; i < segments.length; i++) {
      currentPath += '/' + segments[i];
      const mapped = BREADCRUMB_MAP[currentPath];

      if (mapped) {
        result.push({ label: mapped.label, href: currentPath, icon: mapped.icon });
      } else if (segments[i - 1] === 'clients') {
        result.push({ label: 'Client Details', href: currentPath });
      } else if (segments[i - 1] === 'staff') {
        result.push({ label: 'Employee', href: currentPath });
      }
    }

    return result;
  }, [location.pathname]);

  if (crumbs.length === 0) return null;

  const canGoBack = location.pathname !== '/';

  return (
    <div className="flex items-center gap-1.5 text-sm">
      {canGoBack && (
        <button
          onClick={() => navigate(-1)}
          title="Go back"
          className="flex items-center gap-1 text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded-md hover:bg-accent transition-colors mr-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
      )}
      <Link to="/" className="text-muted-foreground hover:text-foreground transition-colors" title="Go to Dashboard">
        <Home className="h-3.5 w-3.5" />
      </Link>
      {crumbs.map((crumb, i) => (
        <div key={crumb.href} className="flex items-center gap-1.5">
          <ChevronRight className="h-3 w-3 text-muted-foreground/50" />
          {i === crumbs.length - 1 ? (
            <span className="font-medium text-foreground flex items-center gap-1.5">
              {crumb.icon && <crumb.icon className="h-3.5 w-3.5" />}
              {crumb.label}
            </span>
          ) : (
            <Link to={crumb.href} className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5">
              {crumb.icon && <crumb.icon className="h-3.5 w-3.5" />}
              {crumb.label}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Header ───────────────────────────────────────────────────────────────────
function Header({ onMobileMenuClick }: { onMobileMenuClick: () => void }) {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const initials = name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'CA';

  return (
    <header className="border-b border-border bg-card/80 backdrop-blur-sm shrink-0 z-30">
      <div className="h-14 flex items-center px-4 gap-3">
        <button onClick={onMobileMenuClick} className="md:hidden text-muted-foreground hover:text-foreground">
          <Menu className="h-5 w-5" />
        </button>

        {/* Breadcrumbs */}
        <div className="hidden md:flex items-center flex-1 min-w-0">
          <Breadcrumbs />
        </div>

        {/* Search */}
        <div className="hidden sm:block flex-1 md:flex-none">
          <GlobalSearch />
        </div>

        {/* Quick Actions */}
        <div className="ml-auto flex items-center gap-1">
          <button className="sm:hidden text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-accent transition-colors" title="Search">
            <Search className="h-4 w-4" />
          </button>

          <button
            className="relative text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-accent transition-colors"
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1 right-1 h-2 w-2 bg-red-500 rounded-full ring-2 ring-card" />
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
              <DropdownMenuItem onClick={() => navigate('/guide')}>
                <BookOpen className="h-4 w-4 mr-2" /> Guide
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/support')}>
                <MessageSquare className="h-4 w-4 mr-2" /> Support
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { logout(); navigate('/login'); }} className="text-destructive">
                <LogOut className="h-4 w-4 mr-2" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

// ── Layout ───────────────────────────────────────────────────────────────────
export function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const sidebarWidth = collapsed ? 'w-16' : 'w-56';

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className={`hidden md:flex flex-col ${sidebarWidth} transition-all duration-200 bg-sidebar border-r border-sidebar-border relative shrink-0`}>
        <div className="absolute inset-x-0 top-0 h-44 bg-[radial-gradient(circle_at_80%_0%,rgba(200,164,73,.18),transparent_55%)] pointer-events-none" />
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={() => setCollapsed(c => !c)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-20 z-10 h-6 w-6 rounded-full bg-sidebar border border-sidebar-border flex items-center justify-center text-[#c5d3cd] hover:text-white shadow-md transition-colors"
        >
          {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </button>
      </aside>

      {/* Mobile Sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0 bg-sidebar border-sidebar-border">
          <SidebarContent collapsed={false} />
        </SheetContent>
      </Sheet>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header onMobileMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>

      {/* Floating AI Chat Button */}
      <button
        onClick={() => setAssistantOpen(true)}
        title="AI Assistant"
        className="fixed bottom-6 right-6 z-40 h-13 w-13 rounded-full bg-[#114b3f] text-white shadow-[0_8px_32px_-8px_rgba(17,75,63,0.7)] flex items-center justify-center hover:bg-[#0c372e] transition-all duration-200 hover:scale-105"
        aria-label="Open AI Assistant"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      {assistantOpen && <AssistantPanel onClose={() => setAssistantOpen(false)} />}
    </div>
  );
}
