import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/query';
import { useAuth } from '@/lib/auth';
import { Layout } from '@/components/Layout';
import { ErrorBoundary, Toaster, PageHeaderProvider } from '@ledgr/ui';
import { Loader2 } from 'lucide-react';
import { api } from '@/api/client';

/* Route-level code splitting — each page ships in its own chunk so the
   initial load no longer pulls every feature. Named exports are wrapped
   to the default shape React.lazy expects. */
const named = <K extends string>(p: Promise<Record<K, React.ComponentType>>, key: K) =>
  p.then(m => ({ default: m[key] }));

const DashboardPage    = lazy(() => named(import('@/features/dashboard/DashboardPage'), 'DashboardPage'));
const ClientsPage      = lazy(() => named(import('@/features/clients/ClientsPage'), 'ClientsPage'));
const ClientDetailPage = lazy(() => named(import('@/features/clients/ClientDetailPage'), 'ClientDetailPage'));
const CompliancePage   = lazy(() => named(import('@/features/compliance/CompliancePage'), 'CompliancePage'));
const DocumentsPage    = lazy(() => named(import('@/features/documents/DocumentsPage'), 'DocumentsPage'));
const WhatsAppPage     = lazy(() => named(import('@/features/whatsapp/WhatsAppPage'), 'WhatsAppPage'));
const BillingPage      = lazy(() => named(import('@/features/billing/BillingPage'), 'BillingPage'));
const SettingsPage     = lazy(() => named(import('@/features/settings/SettingsPage'), 'SettingsPage'));
const PrivacyPage      = lazy(() => named(import('@/features/legal/PrivacyPage'), 'PrivacyPage'));
const SupportPage      = lazy(() => named(import('@/features/support/SupportPage'), 'SupportPage'));
const GuidePage        = lazy(() => named(import('@/features/guide/GuidePage'), 'GuidePage'));
const AboutPage        = lazy(() => named(import('@/features/about/AboutPage'), 'AboutPage'));
const FilingHubPage    = lazy(() => named(import('@/features/filing/FilingHubPage'), 'FilingHubPage'));
const LandingPage      = lazy(() => named(import('@/features/landing/LandingPage'), 'LandingPage'));
// Lazy like every other page: LoginPage is the sole importer of framer-motion,
// so importing it eagerly pulled the whole animation lib into the initial bundle.
const LoginPage        = lazy(() => named(import('@/features/auth/LoginPage'), 'LoginPage'));
const ClientPortalPage = lazy(() => named(import('@/features/clients/ClientPortalPage'), 'ClientPortalPage'));
const TasksPage        = lazy(() => named(import('@/features/tasks/TasksPage'), 'TasksPage'));
const ReportsPage      = lazy(() => named(import('@/features/reports/ReportsPage'), 'ReportsPage'));
const AdminPage        = lazy(() => named(import('@/features/admin/AdminPage'), 'AdminPage'));
const EmployeePage     = lazy(() => named(import('@/features/admin/EmployeePage'), 'EmployeePage'));
const NotFoundPage     = lazy(() => named(import('@/features/misc/NotFoundPage'), 'NotFoundPage'));

function RouteFallback() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <Loader2 size={28} style={{ animation: 'spin 0.8s linear infinite', color: 'var(--ledgr-primary)' }} aria-label="Loading" />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  // Logged-out visitors to the app are sent to the marketing landing, not the
  // login wall — so first-time visitors learn what Ledgr is before signing up.
  return isAuthenticated ? <>{children}</> : <Navigate to="/welcome" replace />;
}

/**
 * Public marketing landing. Authenticated users never see it — they're bounced
 * straight to the dashboard, so regulars aren't forced through marketing.
 */
function WelcomeRoute() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/" replace /> : <LandingPage />;
}

/**
 * Bootstraps fresh user identity from the server on every app load.
 * Fixes stale name/role in localStorage and validates the token is still alive.
 */
function AuthBootstrap() {
  const { isAuthenticated, logout } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;

    api.get<{ user_id: string; name: string; role: string; email: string; firm_name: string | null }>('/auth/me')
      .then(me => {
        // Sync fresh server values into store + localStorage
        localStorage.setItem('name',  me.name  ?? '');
        localStorage.setItem('role',  me.role  ?? '');
        localStorage.setItem('email', me.email ?? '');
        useAuth.setState({ name: me.name, role: me.role, email: me.email });
      })
      .catch((err: { status?: number }) => {
        // 401 = token expired / revoked → force re-login
        if (err?.status === 401) logout();
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount

  return null;
}

/** How often an active session slides its token. Comfortably inside the
 *  backend's JWT_EXPIRE_MINUTES (480) so a working user is never logged out
 *  mid-task, while an abandoned tab's token still expires on schedule. */
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Keeps an active session alive against the shortened (8h) token lifetime.
 * Refreshes on an interval and when the user returns to the tab; a failure is
 * ignored here because api/client.ts already handles a 401 globally.
 */
function SessionRefresh() {
  const { isAuthenticated, refreshSession } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;
    const refresh = () => {
      api.post<{ access_token: string; role: string; name: string; email?: string }>('/auth/refresh')
        .then(res => { if (!cancelled) refreshSession(res); })
        .catch(() => { /* 401 handled globally in api/client.ts */ });
    };

    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAuthenticated, refreshSession]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PageHeaderProvider>
          <AuthBootstrap />
          <SessionRefresh />
          <a href="#main-content" className="skip-link">Skip to main content</a>
          <Toaster />
          <Suspense fallback={<RouteFallback />}>
          <Routes>
          {/* Public routes */}
          <Route path="/welcome" element={<WelcomeRoute />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/portal/:id" element={<ClientPortalPage />} />

          {/* Protected app routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/clients/:id" element={<ClientDetailPage />} />
            <Route path="/compliance" element={<CompliancePage />} />
            {/* ── Phase 1 — Core Filing Workflow ── */}
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/whatsapp" element={<WhatsAppPage />} />
            <Route path="/filing" element={<FilingHubPage />} />

            <Route path="/billing" element={<BillingPage />} />

            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/staff/:id" element={<EmployeePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/about" element={<AboutPage />} />
            {/* 404 inside the app shell — keeps nav/sidebar around */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          </Routes>
          </Suspense>
        </PageHeaderProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
