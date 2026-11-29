import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { readJSON, writeJSON, KEYS } from '../utils/storage';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';
import { api, errorMessage } from '../services/api';

// Guests: watchlist in this browser. Logged in: stored in MongoDB per profile
// (GET/POST/DELETE /api/watchlist). A guest list is merged into the account on login.
const WatchlistContext = createContext(null);

export function WatchlistProvider({ children }) {
  const { user, activeProfile, booting } = useAuth();
  const toast = useToast();
  const [ids, setIds] = useState(() => readJSON(KEYS.watchlist, []));
  const [loading, setLoading] = useState(false);
  const remote = !!(user && activeProfile);
  const profileId = activeProfile?.id;
  const merged = useRef(new Set()); // profiles already merged in this session

  // Load (and merge the guest list once) whenever the logged-in profile changes
  useEffect(() => {
    if (booting) return undefined;
    if (!remote) {
      setIds(readJSON(KEYS.watchlist, []));
      return undefined;
    }
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const guest = readJSON(KEYS.watchlist, []);
        if (guest.length && !merged.current.has(profileId)) {
          await api.post('/watchlist', { contentIds: guest.slice(0, 200) });
          writeJSON(KEYS.watchlist, []);
        }
        merged.current.add(profileId);
        const r = await api.get('/watchlist', { params: { ids: 1 } });
        if (alive) setIds(r.data.data.ids);
      } catch {
        /* keep current list */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [remote, profileId, booting]);

  // Guests persist locally
  useEffect(() => {
    if (!remote && !booting) writeJSON(KEYS.watchlist, ids);
  }, [ids, remote, booting]);

  const has = useCallback((id) => ids.includes(id), [ids]);

  const toggle = useCallback(async (item) => {
    const saved = ids.includes(item.id);
    setIds((cur) => (saved ? cur.filter((x) => x !== item.id) : [item.id, ...cur])); // optimistic
    try {
      if (remote) {
        if (saved) await api.delete(`/watchlist/${item.id}`);
        else await api.post('/watchlist', { contentId: item.id });
      }
      if (saved) toast.info(`"${item.title}" removed from watchlist`);
      else toast.success(`"${item.title}" added to watchlist`);
    } catch (err) {
      setIds((cur) => (saved ? [item.id, ...cur] : cur.filter((x) => x !== item.id))); // roll back
      toast.error(errorMessage(err));
    }
  }, [ids, remote, toast]);

  const value = useMemo(() => ({ ids, has, toggle, loading }), [ids, has, toggle, loading]);
  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export const useWatchlist = () => useContext(WatchlistContext);
