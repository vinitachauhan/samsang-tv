import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Menu, X, Search, UserCircle2 } from 'lucide-react';
import Logo from './Logo';
import { BRAND } from '../config/brand';
import { NAV_ITEMS } from '../routes/navItems';
import UserMenu from './UserMenu';
import NotificationBell from './NotificationBell';
import { useAuth } from '../context/AuthContext';

const linkClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'text-white bg-white/10' : 'text-slate-300 hover:text-white hover:bg-white/5'
  }`;

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { booting, isAuthenticated } = useAuth();

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <div className="flex flex-col leading-none">
          <span className="mb-1 text-[10px] font-medium uppercase tracking-widest text-brand-300">{BRAND.headerKicker}</span>
          <Logo />
        </div>

        <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.path} to={item.path} end={item.path === '/'} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link to="/search" aria-label="Search" className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white">
            <Search size={20} />
          </Link>
          {booting ? (
            <span className="h-8 w-8 animate-pulse rounded-full bg-white/10" />
          ) : isAuthenticated ? (
            <>
              <NotificationBell />
              <UserMenu />
            </>
          ) : (
            <>
              <Link to="/login" aria-label="Login" className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white sm:hidden">
                <UserCircle2 size={22} />
              </Link>
              <Link to="/login" className="hidden rounded-md bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 sm:block">
                Login / Signup
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className="rounded-md p-2 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-white/5 px-4 pb-4 pt-2 lg:hidden" aria-label="Mobile">
          <div className="flex flex-col gap-1">
            {[...NAV_ITEMS, isAuthenticated ? { label: 'My Account', path: '/profile' } : { label: 'Login / Signup', path: '/login' }].map((item) => (
              <NavLink key={item.path} to={item.path} end={item.path === '/'} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
