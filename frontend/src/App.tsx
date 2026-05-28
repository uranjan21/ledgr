import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/query';
import { useAuth } from '@/lib/auth';
import { Layout } from '@/components/Layout';
import { ErrorBoundary, Toaster } from '@ledgr/ui';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ClientsPage } from '@/features/clients/ClientsPage';
import { ClientDetailPage } from '@/features/clients/ClientDetailPage';
import { CompliancePage } from '@/features/compliance/CompliancePage';
import { TasksPage } from '@/features/tasks/TasksPage';
import { DocumentsPage } from '@/features/documents/DocumentsPage';
import { BillingPage } from '@/features/billing/BillingPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { AdminPage } from '@/features/admin/AdminPage';
import { EmployeePage } from '@/features/admin/EmployeePage';
import { PrivacyPage } from '@/features/legal/PrivacyPage';
import { SupportPage } from '@/features/support/SupportPage';
import { GuidePage } from '@/features/guide/GuidePage';
import { AboutPage } from '@/features/about/AboutPage';
import { FilingHubPage } from '@/features/filing/FilingHubPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { ClientPortalPage } from '@/features/clients/ClientPortalPage';
import { ComingSoonPage } from '@/features/coming-soon/ComingSoonPage';
import { api } from '@/api/client';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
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

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AuthBootstrap />
          <a href="#main-content" className="skip-link">Skip to main content</a>
          <Toaster />
          <Routes>
          {/* Public routes */}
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
            <Route path="/filing" element={<FilingHubPage />} />

            {/* ── Phase 2 — Coming Soon ── */}
            <Route path="/tasks" element={<ComingSoonPage />} />
            <Route path="/billing" element={<ComingSoonPage />} />
            <Route path="/reports" element={<ComingSoonPage />} />
            <Route path="/admin" element={<ComingSoonPage />} />
            <Route path="/admin/staff/:id" element={<ComingSoonPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/guide" element={<GuidePage />} />
            <Route path="/about" element={<AboutPage />} />
          </Route>
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
