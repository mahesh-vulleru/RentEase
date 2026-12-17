import { Link, NavLink } from 'react-router-dom';
import {
  Bell,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

const roleNavItems: Record<UserRole, { label: string; to: string; icon: React.ComponentType<{ className?: string }> }[]> = {
  tenant: [
    { label: 'Overview', to: '/dashboard/tenant', icon: LayoutDashboard },
    { label: 'Browse Properties', to: '/properties', icon: Home },
    { label: 'Saved Properties', to: '/dashboard/tenant/saved', icon: Heart },
    { label: 'Applications', to: '/dashboard/tenant/applications', icon: FileText },
    { label: 'Rent Payments', to: '/dashboard/tenant/payments', icon: CreditCard },
    { label: 'Maintenance', to: '/dashboard/tenant/maintenance', icon: Wrench },
    { label: 'Profile', to: '/dashboard/profile', icon: UserCircle },
    { label: 'Settings', to: '/dashboard/tenant/settings', icon: Settings },
  ],
  owner: [
    { label: 'Portfolio', to: '/dashboard/owner', icon: LayoutDashboard },
    { label: 'My Properties', to: '/dashboard/owner', icon: Building2 },
    { label: 'Leases', to: '/dashboard/owner', icon: FileText },
    { label: 'Payments', to: '/dashboard/owner', icon: CreditCard },
    { label: 'Profile', to: '/dashboard/profile', icon: UserCircle },
  ],
  agent: [
    { label: 'Overview', to: '/dashboard/agent', icon: LayoutDashboard },
    { label: 'Assigned Properties', to: '/dashboard/agent/properties', icon: Building2 },
    { label: 'Clients & Leads', to: '/dashboard/agent/leads', icon: Users },
    { label: 'Visit Schedule', to: '/dashboard/agent/visits', icon: Calendar },
    { label: 'Rental Agreements', to: '/dashboard/agent/agreements', icon: FileText },
    { label: 'Payments', to: '/dashboard/agent/payments', icon: CreditCard },
    { label: 'Maintenance', to: '/dashboard/agent', icon: Wrench },
    { label: 'Messages', to: '/dashboard/agent', icon: MessageSquare },
    { label: 'Notifications', to: '/dashboard/agent', icon: Bell },
    { label: 'Profile', to: '/dashboard/profile', icon: UserCircle },
    { label: 'Settings', to: '/dashboard/agent', icon: Settings },
  ],
  admin: [
    { label: 'Platform Overview', to: '/dashboard/admin', icon: ShieldCheck },
    { label: 'Users', to: '/dashboard/admin/users', icon: Users },
    { label: 'Visit Bookings', to: '/dashboard/admin/bookings', icon: Calendar },
    { label: 'Verification Queue', to: '/dashboard/admin/properties', icon: Building2 },
    { label: 'Properties', to: '/properties', icon: Building2 },
    { label: 'Leases & Billing', to: '/dashboard/admin', icon: FileText },
    { label: 'Profile', to: '/dashboard/profile', icon: UserCircle },
  ],
};

export function Sidebar() {
  const { user, logout } = useAuth();
  const role: UserRole = user?.role || 'tenant';
  const items = roleNavItems[role];

  return (
    <aside className="flex w-64 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-6">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold text-indigo-600">
          <Building2 className="h-6 w-6" />
          <span>RentEase</span>
        </Link>
      </div>

      <div className="border-b border-slate-100 px-6 py-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{role} portal</p>
        <p className="mt-1 truncate text-sm font-medium text-slate-900">{user?.name || 'Guest'}</p>
        <p className="truncate text-xs text-slate-500">{user?.email}</p>
      </div>

      <nav className="flex-1 space-y-1 p-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.to === '/dashboard/admin'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
