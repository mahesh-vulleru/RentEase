import { Building2, Mail, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer id="contact" className="border-t border-slate-200 bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4 sm:px-6 lg:px-8">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold text-white">
            <Building2 className="h-5 w-5 text-teal-400" />
            <span>RentEase</span>
          </div>
          <p className="mt-3 text-sm text-slate-400">
            Modern property rental and management platform connecting tenants, owners, and agents.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Navigation</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/" className="hover:text-teal-400">Home</Link></li>
            <li><Link to="/properties" className="hover:text-teal-400">Properties</Link></li>
            <li><Link to="/about" className="hover:text-teal-400">About</Link></li>
            <li><Link to="/login" className="hover:text-teal-400">Login</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-teal-400" /> support@rentease.example</li>
            <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-teal-400" /> San Francisco, CA</li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Social</h3>
          <div className="mt-3 flex gap-4 text-sm">
            <a href="https://github.com" target="_blank" rel="noreferrer" className="hover:text-teal-400">GitHub</a>
            <a href="https://linkedin.com" target="_blank" rel="noreferrer" className="hover:text-teal-400">LinkedIn</a>
            <a href="https://x.com" target="_blank" rel="noreferrer" className="hover:text-teal-400">X</a>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} RentEase. All rights reserved.
      </div>
    </footer>
  );
}
