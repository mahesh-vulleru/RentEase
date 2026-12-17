import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Building2, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-orange-600' : 'text-emerald-950/80 hover:text-emerald-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-[#FAF7F2]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2 text-xl font-bold text-emerald-900">
          <Building2 className="h-6 w-6 text-orange-600" />
          <span>RentEase</span>
        </Link>

        <nav className="hidden items-center gap-5 lg:flex">
          <NavLink to="/" end className={navLinkClass}>Home</NavLink>
          <NavLink to="/properties" className={navLinkClass}>Properties</NavLink>
          <a href="#why-rentease" className="text-sm font-medium text-emerald-950/80 hover:text-emerald-900">For Owners</a>
          <a href="#how-it-works" className="text-sm font-medium text-emerald-950/80 hover:text-emerald-900">For Tenants</a>
          <a href="#why-rentease" className="text-sm font-medium text-emerald-950/80 hover:text-emerald-900">For Agents</a>
          <NavLink to="/about" className={navLinkClass}>About</NavLink>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link
                to={`/dashboard/${user.role}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900/10 px-3 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-900/15"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-emerald-950 hover:bg-stone-100"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-emerald-950 hover:bg-stone-100"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setMobileOpen((o) => !o)}
          className="rounded-lg p-2 text-emerald-950 hover:bg-stone-100 lg:hidden"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-stone-200 bg-[#FAF7F2] px-4 py-4 lg:hidden">
          <div className="flex flex-col space-y-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">Home</Link>
            <Link to="/properties" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">Properties</Link>
            <a href="#why-rentease" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">For Owners</a>
            <a href="#how-it-works" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">For Tenants</a>
            <a href="#why-rentease" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">For Agents</a>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-emerald-950">About</Link>
            <div className="flex gap-3 border-t border-stone-200 pt-3">
              {user ? (
                <Link
                  to={`/dashboard/${user.role}`}
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-emerald-900 px-3 py-2 text-center text-sm font-semibold text-white"
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-center text-sm font-medium text-emerald-950"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-orange-600 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
