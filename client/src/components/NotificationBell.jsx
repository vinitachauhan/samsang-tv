import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Film, Megaphone, ListVideo, TrendingUp, UserCog } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { safePath } from '../utils/safePath';

const ICON = { announcement: Megaphone, 'new-movie': Film, 'new-episode': ListVideo, trending: TrendingUp, account: UserCog };
const POLL_MS = 60_000;

function timeAgo(d) {
  const s = Math.round((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

// Header bell: unread badge, dropdown list, mark read / mark all read. Polls every minute.
export default function NotificationBell() {
  const { activeProfile } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [data, setData] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const load = useCallback(() => api.get('/notifications').then((r) => setData(r.data.data)).catch(() => {}), []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    return () => clearInterval(t);
  }, [load, activeProfile?.id]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  async function openItem(n) {
    if (!n.read) {
      setData((d) => ({ unread: Math.max(0, d.unread - 1), items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) }));
      api.post(`/notifications/${n.id}/read`).catch(() => {});
    }
    setOpen(false);
    const to = safePath(n.link, null);
    if (to) navigate(to);
  }
  async function readAll() {
    setData((d) => ({ unread: 0, items: d.items.map((x) => ({ ...x, read: true })) }));
    await api.post('/notifications/read-all').catch(() => {});
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => { setOpen((o) => !o); if (!open) load(); }} aria-label={`Notifications${data.unread ? ` (${data.unread} unread)` : ''}`} aria-expanded={open}
        className="relative rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white">
        <Bell size={20} />
        {data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="modal-pop absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-white/10 bg-ink-900 shadow-2xl" role="dialog" aria-label="Notifications">
          <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
            <p className="font-semibold text-white">Notifications</p>
            {data.unread > 0 && <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs text-brand-300 hover:text-brand-400"><CheckCheck size={14} /> Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data.items.map((n) => {
              const Icon = ICON[n.type] ?? Bell;
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-white/5 ${n.read ? '' : 'bg-brand-500/5'}`}>
                    <span className={`mt-0.5 rounded-full p-1.5 ${n.read ? 'bg-white/5 text-slate-400' : 'bg-brand-500/20 text-brand-300'}`}><Icon size={14} /></span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read ? 'text-slate-300' : 'font-semibold text-white'}`}>{n.title}</span>
                      <span className="line-clamp-2 block text-xs text-slate-400">{n.message}</span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-400" aria-label="unread" />}
                  </button>
                </li>
              );
            })}
            {!data.items.length && <li className="px-4 py-10 text-center text-sm text-slate-500">No notifications yet</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
