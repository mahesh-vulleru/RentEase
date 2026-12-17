import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PublicLayout } from './components/shared/PublicLayout';
import { DashboardLayout } from './components/shared/DashboardLayout';
import { ProtectedRoute } from './components/shared/ProtectedRoute';
import { HomePage } from './pages/public/HomePage';
import { PropertiesPage } from './pages/public/PropertiesPage';
import { PropertyDetailPage } from './pages/public/PropertyDetailPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/public/ResetPasswordPage';
import { UnauthorizedPage } from './pages/public/UnauthorizedPage';
import { AboutPage } from './pages/public/AboutPage';
import { TenantDashboard } from './pages/dashboards/TenantDashboard';
import { SavedPropertiesPage } from './pages/dashboards/SavedPropertiesPage';
import { TenantApplicationsPage } from './pages/dashboards/TenantApplicationsPage';
import { TenantMaintenancePage } from './pages/dashboards/TenantMaintenancePage';
import { TenantPaymentsPage } from './pages/dashboards/TenantPaymentsPage';
import { TenantSettingsPage } from './pages/dashboards/TenantSettingsPage';
import { OwnerDashboard } from './pages/dashboards/OwnerDashboard';
import { AgentDashboard } from './pages/dashboards/AgentDashboard';
import { AgentPropertiesPage } from './pages/dashboards/AgentPropertiesPage';
import { AgentLeadsPage } from './pages/dashboards/AgentLeadsPage';
import { AgentVisitsPage } from './pages/dashboards/AgentVisitsPage';
import { AgentAgreementsPage } from './pages/dashboards/AgentAgreementsPage';
import { AgentPaymentsPage } from './pages/dashboards/AgentPaymentsPage';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { AdminUsers } from './pages/dashboards/AdminUsers';
import { AdminBookings } from './pages/dashboards/AdminBookings';
import { PropertyVerification } from './pages/dashboards/PropertyVerification';
import { ProfilePage } from './pages/dashboards/ProfilePage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/properties" element={<PropertiesPage />} />
            <Route path="/properties/:id" element={<PropertyDetailPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['tenant', 'admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/tenant" element={<TenantDashboard />} />
              <Route path="/dashboard/tenant/saved" element={<SavedPropertiesPage />} />
              <Route path="/dashboard/tenant/applications" element={<TenantApplicationsPage />} />
              <Route path="/dashboard/tenant/payments" element={<TenantPaymentsPage />} />
              <Route path="/dashboard/tenant/maintenance" element={<TenantMaintenancePage />} />
              <Route path="/dashboard/tenant/settings" element={<TenantSettingsPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['owner', 'admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/owner" element={<OwnerDashboard />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['agent', 'admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/agent" element={<AgentDashboard />} />
              <Route path="/dashboard/agent/properties" element={<AgentPropertiesPage />} />
              <Route path="/dashboard/agent/leads" element={<AgentLeadsPage />} />
              <Route path="/dashboard/agent/visits" element={<AgentVisitsPage />} />
              <Route path="/dashboard/agent/agreements" element={<AgentAgreementsPage />} />
              <Route path="/dashboard/agent/payments" element={<AgentPaymentsPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/admin" element={<AdminDashboard />} />
              <Route path="/dashboard/admin/users" element={<AdminUsers />} />
              <Route path="/dashboard/admin/bookings" element={<AdminBookings />} />
              <Route path="/dashboard/admin/properties" element={<PropertyVerification />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute requiredPermissions={['profile:read']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
