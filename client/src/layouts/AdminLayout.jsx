import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Film, Tv, Clapperboard, UploadCloud, Tags, Radio, Users, Megaphone, Bell, MessageSquare, Flag, ArrowLeft, Menu, X,
  CheckSquare, Crown, Shield, KeyRound, Settings, HardDrive, DatabaseBackup, ScrollText, Activity, BarChart3, Lock, BadgeDollarSign,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { useAuth } from '../context/AuthContext';

// `perm`: any one of these permissions shows the item (Super Admin sees everything).
export const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: ['dashboard:view'] },
  { to: '/admin/movies', label: 'Movies', icon: Film, perm: ['content:manage', 'content:publish'] },
  { to: '/admin/tv-shows', label: 'TV Serials', icon: Tv, perm: ['content:manage', 'content:publish'] },
  { to: '/admin/web-series', label: 'Web Series', icon: Clapperboard, perm: ['content:manage', 'content:publish'] },
  { to: '/admin/approvals', label: 'Content Approval', icon: CheckSquare, perm: ['content:publish'] },
  { to: '/admin/videos', label: 'Videos & Processing', icon: UploadCloud, perm: ['videos:manage'] },
  { to: '/admin/taxonomy', label: 'Categories, Genres, Languages', icon: Tags, perm: ['taxonomy:manage'] },
  { to: '/admin/live', label: 'Live TV', icon: Radio, perm: ['live:manage'] },
  { to: '/admin/users', label: 'Users', icon: Users, perm: ['users:view', 'users:manage'] },
  { to: '/admin/ads', label: 'Advertisements', icon: Megaphone, perm: ['ads:manage'] },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell, perm: ['notifications:manage'] },
  { to: '/admin/reviews', label: 'Reviews & Comments', icon: MessageSquare, perm: ['reviews:moderate'] },
  { to: '/admin/reports', label: 'Content Reports', icon: Flag, perm: ['reports:manage'] },
];

export const SUPER_NAV = [
  { to: '/super-admin', label: 'Main Dashboard', icon: LayoutDashboard, end: true },
  { to: '/super-admin/admins', label: 'Admin Management', icon: Shield },
  { to: '/super-admin/roles', label: 'Roles & Permissions', icon: KeyRound },
  { to: '/super-admin/users', label: 'User Management', icon: Users },
  { to: '/super-admin/approvals', label: 'Content Approval', icon: CheckSquare },
  { to: '/super-admin/categories', label: 'Category Management', icon: Tags },
  { to: '/super-admin/settings/site', label: 'Website Settings', icon: Settings },
  { to: '/super-admin/settings/ads', label: 'Advertisement Settings', icon: BadgeDollarSign },
  { to: '/super-admin/storage', label: 'Storage Management', icon: HardDrive },
  { to: '/super-admin/settings/api', label: 'API Settings', icon: Activity },
  { to: '/super-admin/settings/security', label: 'Security Settings', icon: Lock },
  { to: '/super-admin/backups', label: 'Database Backup', icon: DatabaseBackup },
  { to: '/super-admin/activity', label: 'Activity Logs', icon: ScrollText },
  { to: '/super-admin/health', label: 'System Health', icon: Activity },
  { to: '/super-admin/analytics', label: 'Analytics & Reports', icon: BarChart3 },
];

export default function AdminLayout({ variant = 'admin' }) {
  const { user, can } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const isSuper = variant === 'super';
  const title = isSuper ? BRAND.superAdminTitle : BRAND.adminTitle;
  const items = isSuper ? SUPER_NAV : ADMIN_NAV.filter((i) => i.perm.some(can));
  const switchLink = isSuper
    ? { to: '/admin', label: 'Admin Panel', icon: Shield }
    : user?.role === 'superadmin' && { to: '/super-admin', label: 'Super Admin', icon: Crown };

  const nav = (
    <nav className="space-y-1 p-3" aria-label={isSuper ? 'Super Admin' : 'Admin'}>
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive ? `${isSuper ? 'bg-purple-500/15 text-purple-300' : 'bg-brand-500/15 text-brand-300'} font-semibold` : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}
        >
          <Icon size={18} /> {label}
        </NavLink>
      ))}
      {switchLink && (
        <Link to={switchLink.to} className="mt-4 flex items-center gap-3 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 hover:text-white">
          <switchLink.icon size={18} /> {switchLink.label}
        </Link>
      )}
    </nav>
  );

  const header = (
    <div className="border-b border-white/5 px-5 py-4">
      <p className={`font-display text-base font-bold ${isSuper ? 'text-purple-200' : 'text-white'}`}>{title}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{user?.email}{user?.adminRole ? ` · ${user.adminRole}` : ''}</p>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-ink-950">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-y-auto border-r border-white/5 bg-ink-900 lg:block">
        {header}
        {nav}
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-ink-900 shadow-2xl">
            <div className="flex items-start justify-between">
              {header}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="p-4 text-slate-400"><X size={20} /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/5 bg-ink-950/90 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"><Menu size={22} /></button>
          <p className="font-display font-bold text-white lg:hidden">{title}</p>
          <Link to="/" className="ml-auto inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} /> Back to site</Link>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
        <footer className="border-t border-white/5 py-3 text-center text-xs text-slate-600">{BRAND.footer}</footer>
      </div>
    </div>
  );
}

// Route guard for one admin page: shows a friendly message instead of a broken page.
export function RequirePerm({ perm, children }) {
  const { can } = useAuth();
  if (perm.some(can)) return children;
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <Lock size={44} className="text-slate-600" />
      <h1 className="mt-4 text-xl font-bold text-white">You do not have access to this module</h1>
      <p className="mt-2 text-sm text-slate-400">Ask your Super Admin to add this permission to your role.</p>
    </div>
  );
}
