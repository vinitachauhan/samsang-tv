import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Settings, Users, Shield, Crown, Bookmark } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { mediaUrl } from '../utils/media';

export default function UserMenu() {
  const { user, profiles, activeProfile, selectProfile, logout, isAdmin, isSuperAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  async function onLogout() {
    await logout();
    toast.info('Logged out');
    navigate('/');
  }

  const item = 'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-200 hover:bg-white/10';
  const display = activeProfile ?? { name: user.name, avatarColor: '#1d6ff2' };
  const avatarSrc = activeProfile?.isDefault ? mediaUrl(user.avatar) : undefined;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 hover:bg-white/10"
      >
        <Avatar name={display.name} color={display.avatarColor} src={avatarSrc} size="sm" />
        <ChevronDown size={16} className="hidden text-slate-400 sm:block" />
      </button>

      {open && (
        <div role="menu" className="modal-pop absolute right-0 mt-2 w-64 rounded-xl border border-white/10 bg-ink-900 p-2 shadow-2xl">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
          {profiles.length > 1 && (
            <div className="border-t border-white/5 py-1">
              <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wider text-slate-500">Switch profile</p>
              {profiles.map((p) => (
                <button key={p.id} type="button" role="menuitem" className={item} onClick={() => { selectProfile(p.id); setOpen(false); toast.info(`Switched to ${p.name}`); }}>
                  <Avatar name={p.name} color={p.avatarColor} size="sm" />
                  <span className="flex-1 truncate">{p.name}</span>
                  {p.id === activeProfile?.id && <span className="h-2 w-2 rounded-full bg-brand-400" />}
                </button>
              ))}
            </div>
          )}
          <div className="border-t border-white/5 py-1">
            <Link to="/profiles" role="menuitem" className={item}><Users size={16} /> Manage Profiles</Link>
            <Link to="/profile" role="menuitem" className={item}><Settings size={16} /> Account</Link>
            <Link to="/watchlist" role="menuitem" className={item}><Bookmark size={16} /> My Watchlist</Link>
            {isAdmin && <Link to="/admin" role="menuitem" className={item}><Shield size={16} /> Admin Panel</Link>}
            {isSuperAdmin && <Link to="/super-admin" role="menuitem" className={item}><Crown size={16} /> Super Admin</Link>}
          </div>
          <div className="border-t border-white/5 pt-1">
            <button type="button" role="menuitem" onClick={onLogout} className={`${item} text-red-300`}><LogOut size={16} /> Logout</button>
          </div>
        </div>
      )}
    </div>
  );
}
