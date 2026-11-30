import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL, getAccessToken, refreshSession, setAccessToken, setProfileHeader, setSessionExpiredHandler } from '../services/api';
import { api } from '../services/api';
import { mergeServerHistory, setProgressProfile, setProgressPusher, setProgressRemover } from '../utils/progressStore';
import { authApi, profileApi } from '../services/authService';
import { readJSON, writeJSON } from '../utils/storage';

const AuthContext = createContext(null);

// keepalive fetch so the last position is saved even while the tab is closing
setProgressPusher((body, { keepalive }) => {
  const token = getAccessToken();
  if (!token) return Promise.resolve();
  if (!keepalive) return api.post('/watch-history', body);
  return fetch(`${API_BASE_URL}/watch-history`, {
    method: 'POST', keepalive: true, credentials: 'include',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
});
setProgressRemover((profileId, contentId) => (getAccessToken() ? api.delete('/watch-history', { params: { profileId, contentId } }) : Promise.resolve()));

const ACTIVE_PROFILE_KEY = 'stv:activeProfile';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(() => readJSON(ACTIVE_PROFILE_KEY, null));
  const [booting, setBooting] = useState(true);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setProfiles([]);
    setActiveProfileId(null);
    writeJSON(ACTIVE_PROFILE_KEY, null);
  }, []);

  const applySession = useCallback((d) => {
    if (d.accessToken) setAccessToken(d.accessToken);
    if (d.user) setUser(d.user);
    if (d.profiles) setProfiles(d.profiles);
  }, []);

  // On page load, restore the session from the httpOnly refresh cookie.
  useEffect(() => {
    setSessionExpiredHandler(clear);
    refreshSession()
      .then(applySession)
      .catch(() => clear())
      .finally(() => setBooting(false));
  }, [applySession, clear]);

  // Keep the active profile valid when the profile list changes.
  useEffect(() => {
    if (!profiles.length) return;
    if (!profiles.some((p) => p.id === activeProfileId)) {
      const fallback = profiles.find((p) => p.isDefault) ?? profiles[0];
      setActiveProfileId(fallback.id);
      writeJSON(ACTIVE_PROFILE_KEY, fallback.id);
    }
  }, [profiles, activeProfileId]);

  // Watch progress: per-profile cache + MongoDB sync for logged-in users
  const activeId = user ? activeProfileId : null;
  // Set during render (not in an effect) so child pages' first requests already carry the profile
  setProfileHeader(activeId);
  useEffect(() => {
    setProgressProfile(activeId && profiles.some((p) => p.id === activeId) ? activeId : null);
    if (!activeId || !profiles.some((p) => p.id === activeId)) return;
    api.get('/watch-history', { params: { profileId: activeId, limit: 200 } })
      .then((r) => mergeServerHistory(r.data.data.items))
      .catch(() => {});
  }, [activeId, profiles]);

  const login = useCallback(async (body) => {
    const d = await authApi.login(body);
    applySession(d);
    return d;
  }, [applySession]);

  const register = useCallback(async (body) => {
    const d = await authApi.register(body);
    applySession(d);
    return d;
  }, [applySession]);

  const logout = useCallback(async (everywhere = false) => {
    try {
      await (everywhere ? authApi.logoutAll() : authApi.logout());
    } finally {
      clear();
    }
  }, [clear]);

  const selectProfile = useCallback((id) => {
    setActiveProfileId(id);
    writeJSON(ACTIVE_PROFILE_KEY, id);
  }, []);

  const reloadProfiles = useCallback(async () => {
    const d = await profileApi.list();
    setProfiles(d.profiles);
    return d;
  }, []);

  const value = useMemo(() => {
    const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;
    const perms = new Set(user?.permissions ?? []);
    const can = (p) => user?.role === 'superadmin' || perms.has(p);
    return {
      user, profiles, activeProfile, booting,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'admin' || user?.role === 'superadmin',
      isSuperAdmin: user?.role === 'superadmin',
      can, login, register, logout, selectProfile, reloadProfiles,
      setUser, setAccessToken,
    };
  }, [user, profiles, activeProfileId, booting, login, register, logout, selectProfile, reloadProfiles]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
