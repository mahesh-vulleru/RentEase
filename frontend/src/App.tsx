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
import { OwnerPropertiesPage } from './pages/dashboards/OwnerPropertiesPage';
import { AgentDashboard } from './pages/dashboards/AgentDashboard';
import { AgentPropertiesPage } from './pages/dashboards/AgentPropertiesPage';
import { AgentLeadsPage } from './pages/dashboards/AgentLeadsPage';
import { AgentVisitsPage } from './pages/dashboards/AgentVisitsPage';
import { AgentAgreementsPage } from './pages/dashboards/AgentAgreementsPage';
import { AgentPaymentsPage } from './pages/dashboards/AgentPaymentsPage';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { AdminUsers } from './pages/dashboards/AdminUsers';
import { TenantSupport } from './pages/dashboards/TenantSupport';
import { AdminBookings } from './pages/dashboards/AdminBookings';
import { PropertyVerification } from './pages/dashboards/PropertyVerification';
import { OwnerVerification } from './pages/dashboards/OwnerVerification';
import { SystemHealth } from './pages/dashboards/SystemHealth';
import { AccountVerification } from './pages/dashboards/AccountVerification';
import { ProfilePage } from './pages/dashboards/ProfilePage';
import { PlaceholderPage } from './pages/dashboards/PlaceholderPage';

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
              <Route path="/dashboard/tenant/rentals" element={<PlaceholderPage title="My Rentals" />} />
              <Route path="/dashboard/tenant/visits" element={<PlaceholderPage title="Bookings & Visits" />} />
              <Route path="/dashboard/tenant/agreements" element={<PlaceholderPage title="Agreements" />} />
              <Route path="/dashboard/tenant/messages" element={<PlaceholderPage title="Messages" />} />
              <Route path="/dashboard/tenant/notifications" element={<PlaceholderPage title="Notifications" />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['owner', 'admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/owner" element={<OwnerDashboard />} />
              <Route path="/dashboard/owner/properties" element={<OwnerPropertiesPage />} />
              <Route path="/dashboard/owner/properties/new" element={<PlaceholderPage title="Add Property" />} />
              <Route path="/dashboard/owner/tenants" element={<PlaceholderPage title="Tenants" />} />
              <Route path="/dashboard/owner/bookings" element={<PlaceholderPage title="Bookings & Enquiries" />} />
              <Route path="/dashboard/owner/visits" element={<PlaceholderPage title="Property Visits" />} />
              <Route path="/dashboard/owner/agreements" element={<PlaceholderPage title="Rental Agreements" />} />
              <Route path="/dashboard/owner/payments" element={<PlaceholderPage title="Rent & Payments" />} />
              <Route path="/dashboard/owner/reports" element={<PlaceholderPage title="Income & Reports" />} />
              <Route path="/dashboard/owner/maintenance" element={<PlaceholderPage title="Maintenance" />} />
              <Route path="/dashboard/owner/messages" element={<PlaceholderPage title="Messages" />} />
              <Route path="/dashboard/owner/notifications" element={<PlaceholderPage title="Notifications" />} />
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
              <Route path="/dashboard/agent/maintenance" element={<PlaceholderPage title="Maintenance Operations" />} />
              <Route path="/dashboard/agent/messages" element={<PlaceholderPage title="Messages" />} />
              <Route path="/dashboard/agent/reports" element={<PlaceholderPage title="Performance Reports" />} />
              <Route path="/dashboard/agent/notifications" element={<PlaceholderPage title="Notifications" />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/admin" element={<AdminDashboard />} />
              <Route path="/dashboard/admin/users" element={<AdminUsers />} />
              <Route path="/dashboard/admin/tenant-support" element={<TenantSupport />} />
              <Route path="/dashboard/admin/bookings" element={<AdminBookings />} />
              <Route path="/dashboard/admin/properties" element={<PropertyVerification />} />
              <Route path="/dashboard/admin/owner-verification" element={<OwnerVerification />} />
              <Route path="/dashboard/admin/agent-verification" element={<AccountVerification key="agent-v" role="agent" />} />
              <Route path="/dashboard/admin/directory" element={<PlaceholderPage title="All Properties Directory" />} />
              <Route path="/dashboard/admin/health" element={<SystemHealth />} />
              <Route path="/dashboard/admin/owner-verifications" element={<AccountVerification key="owner" role="owner" />} />
              <Route path="/dashboard/admin/agent-verifications" element={<AccountVerification key="agent" role="agent" />} />
              <Route path="/dashboard/admin/enquiries" element={<PlaceholderPage title="Enquiries" />} />
              <Route path="/dashboard/admin/agreements" element={<PlaceholderPage title="Rental Agreements" />} />
              <Route path="/dashboard/admin/payments" element={<PlaceholderPage title="Payments" />} />
              <Route path="/dashboard/admin/maintenance" element={<PlaceholderPage title="Maintenance" />} />
              <Route path="/dashboard/admin/reports" element={<PlaceholderPage title="Reports & Analytics" />} />
              <Route path="/dashboard/admin/notifications" element={<PlaceholderPage title="Notifications" />} />
              <Route path="/dashboard/admin/settings" element={<PlaceholderPage title="Settings" />} />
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
