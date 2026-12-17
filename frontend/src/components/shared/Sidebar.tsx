import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bookmark,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  PlusSquare,
  Search,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

interface NavItem {
  label: string;
  to?: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  disabled?: boolean;
}

const roleNavItems: Record<UserRole, NavItem[]> = {
  admin: [
    { label: 'Dashboard', to: '/dashboard/admin', icon: ShieldCheck, end: true },
    { label: 'User Management', to: '/dashboard/admin/users', icon: Users },
    { label: 'Owner Verification', to: '/dashboard/admin/owner-verifications', icon: ShieldCheck },
    { label: 'Property Management', to: '/dashboard/admin/properties', icon: Building2 },
    { label: 'Booking Management', to: '/dashboard/admin/bookings', icon: Calendar },
    { label: 'Enquiries', to: '/dashboard/admin/enquiries', icon: MessageSquare },
    { label: 'Rental Agreements', to: '/dashboard/admin/agreements', icon: FileText },
    { label: 'Payments', to: '/dashboard/admin/payments', icon: CreditCard },
    { label: 'Maintenance', to: '/dashboard/admin/maintenance', icon: Wrench },
    { label: 'Reports & Analytics', to: '/dashboard/admin/reports', icon: BarChart3 },
    { label: 'Notifications', to: '/dashboard/admin/notifications', icon: Bell },
    { label: 'Settings', to: '/dashboard/admin/settings', icon: Settings },
  ],
  owner: [
    { label: 'Dashboard', to: '/dashboard/owner', icon: LayoutDashboard, end: true },
    { label: 'My Properties', to: '/dashboard/owner/properties', icon: Building2 },
    { label: 'Add Property', icon: PlusSquare, disabled: true },
    { label: 'Tenants', icon: Users, disabled: true },
    { label: 'Bookings & Enquiries', icon: ClipboardList, disabled: true },
    { label: 'Property Visits', icon: Calendar, disabled: true },
    { label: 'Rental Agreements', icon: FileText, disabled: true },
    { label: 'Rent & Payments', icon: CreditCard, disabled: true },
    { label: 'Income & Reports', icon: BarChart3, disabled: true },
    { label: 'Maintenance', icon: Wrench, disabled: true },
    { label: 'Messages', icon: MessageSquare, disabled: true },
    { label: 'Notifications', icon: Bell, disabled: true },
    { label: 'Profile & Settings', to: '/dashboard/profile', icon: Settings },
  ],
  tenant: [
    { label: 'Dashboard', to: '/dashboard/tenant', icon: LayoutDashboard, end: true },
    { label: 'Find Properties', to: '/properties', icon: Search },
    { label: 'Saved Properties', to: '/dashboard/tenant/saved', icon: Bookmark },
    { label: 'My Rentals', to: '/dashboard/tenant/rentals', icon: Home },
    { label: 'Bookings & Visits', to: '/dashboard/tenant/visits', icon: Calendar },
    { label: 'Rental Applications', to: '/dashboard/tenant/applications', icon: ClipboardList },
    { label: 'Agreements', to: '/dashboard/tenant/agreements', icon: FileText },
    { label: 'Rent Payments', to: '/dashboard/tenant/payments', icon: CreditCard },
    { label: 'Maintenance Requests', to: '/dashboard/tenant/maintenance', icon: Wrench },
    { label: 'Messages', to: '/dashboard/tenant/messages', icon: MessageSquare },
    { label: 'Notifications', to: '/dashboard/tenant/notifications', icon: Bell },
    { label: 'My Profile', to: '/dashboard/profile', icon: UserCircle },
  ],
  agent: [
    { label: 'Dashboard', to: '/dashboard/agent', icon: LayoutDashboard, end: true },
    { label: 'Assigned Properties', to: '/dashboard/agent/properties', icon: Building2 },
    { label: 'Leads & Clients', to: '/dashboard/agent/leads', icon: Users },
    { label: 'Property Visits', to: '/dashboard/agent/visits', icon: Calendar },
    { label: 'Rental Agreements', to: '/dashboard/agent/agreements', icon: FileText },
    { label: 'Rent Payments', to: '/dashboard/agent/payments', icon: CreditCard },
    { label: 'Maintenance Operations', to: '/dashboard/agent/maintenance', icon: Wrench },
    { label: 'Messages', to: '/dashboard/agent/messages', icon: MessageSquare },
    { label: 'Performance Reports', to: '/dashboard/agent/reports', icon: BarChart3 },
    { label: 'Notifications', to: '/dashboard/agent/notifications', icon: Bell },
    { label: 'My Profile', to: '/dashboard/profile', icon: UserCircle },
  ],
};

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();
  const role: UserRole = user?.role || 'tenant';
  const items = roleNavItems[role];

  const content = (
    <aside
      className={`flex h-full flex-col border-r border-slate-200 bg-white transition-all duration-200 ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold text-indigo-600">
          <Building2 className="h-6 w-6 shrink-0" />
          {!collapsed && <span>RentEase</span>}
        </Link>
        <button
          onClick={onToggleCollapse}
          className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:inline-flex"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!collapsed && (
        <div className="border-b border-slate-100 px-5 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{role} portal</p>
          <p className="mt-0.5 truncate text-sm font-medium text-slate-900">{user?.name || 'Guest'}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {items.map((item) => {
          const Icon = item.icon;
          if (item.disabled || !item.to) {
            return (
              <div
                key={item.label}
                title={collapsed ? `${item.label} (Coming soon)` : undefined}
                aria-disabled="true"
                className={`flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-400 ${
                  collapsed ? 'justify-center' : ''
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-400">
                    Soon
                  </span>
                )}
              </div>
            );
          }
          return (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                } ${collapsed ? 'justify-center' : ''}`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <button
          onClick={logout}
          title={collapsed ? 'Sign out' : undefined}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
