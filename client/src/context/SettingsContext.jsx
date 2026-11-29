import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Wrench } from 'lucide-react';
import { api, setMaintenanceHandler } from '../services/api';
import { BRAND } from '../config/brand';
import Logo from '../components/Logo';

// Public site settings (announcement, signups, support email, maintenance) managed by the Super Admin.
const SettingsContext = createContext({ settings: {}, reload: () => {} });

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState({});
  const [maintenance, setMaintenance] = useState(null); // message when the API answers 503 MAINTENANCE

  const reload = useCallback(() => api.get('/settings/public').then((r) => {
    setSettings(r.data.data);
    if (!r.data.data.maintenanceMode) setMaintenance(null);
  }).catch(() => {}), []);

  useEffect(() => {
    setMaintenanceHandler((msg) => setMaintenance(msg));
    reload();
  }, [reload]);

  const value = useMemo(() => ({ settings, reload }), [settings, reload]);

  if (maintenance && !window.location.pathname.startsWith('/login')) {
    return (
      <SettingsContext.Provider value={value}>
        <div className="flex min-h-screen flex-col items-center justify-center bg-ink-950 px-6 text-center">
          <Logo size="lg" />
          <Wrench size={48} className="mt-10 text-brand-400" />
          <h1 className="mt-5 font-display text-2xl font-bold text-white">Back in a little while</h1>
          <p className="mt-2 max-w-md text-slate-400">{maintenance}</p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">Try again</button>
            <a href="/login" className="rounded-md bg-white/10 px-5 py-2.5 font-semibold text-white hover:bg-white/20">Admin login</a>
          </div>
          <p className="mt-12 text-xs text-slate-600">{BRAND.footer}</p>
        </div>
      </SettingsContext.Provider>
    );
  }
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const usePublicSettings = () => useContext(SettingsContext);
