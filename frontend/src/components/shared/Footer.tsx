import { Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Building2 className="h-5 w-5 text-indigo-600" />
          <span>RentEase</span>
        </div>
        <p className="text-sm text-slate-500">
          © {new Date().getFullYear()} RentEase. All rights reserved.
        </p>
        <div className="flex gap-4 text-sm text-slate-500">
          <Link to="/properties" className="hover:text-slate-900">
            Listings
          </Link>
          <Link to="/about" className="hover:text-slate-900">
            About
          </Link>
          <Link to="/login" className="hover:text-slate-900">
            Portal
          </Link>
        </div>
      </div>
    </footer>
  );
}
