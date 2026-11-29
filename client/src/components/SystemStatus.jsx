import { useEffect, useState } from 'react';
import { getHealth } from '../services/api';

const DB_LABEL = {
  connected: ['Connected', 'bg-emerald-400'],
  connecting: ['Connecting…', 'bg-amber-400'],
  disconnected: ['Disconnected', 'bg-red-400'],
  not_configured: ['Not configured (set MONGODB_URI)', 'bg-amber-400'],
};

function Dot({ color }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${color}`} />;
}

// Shows live API + database status, which confirms the frontend and backend are connected.
export default function SystemStatus() {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    const load = () =>
      getHealth()
        .then((data) => alive && setState({ data }))
        .catch(() => alive && setState({ error: true }));
    load();
    const id = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (state.loading) return <p className="text-xs text-slate-500">Checking system status…</p>;

  const [dbText, dbColor] = state.error ? ['Unknown', 'bg-slate-500'] : DB_LABEL[state.data.database] ?? [state.data.database, 'bg-slate-500'];

  return (
    <div className="inline-flex flex-wrap items-center gap-4 rounded-lg border border-white/10 bg-ink-800/60 px-4 py-2 text-xs text-slate-300">
      <span className="flex items-center gap-2">
        <Dot color={state.error ? 'bg-red-400' : 'bg-emerald-400'} /> API: {state.error ? 'Offline' : 'Online'}
      </span>
      <span className="flex items-center gap-2">
        <Dot color={dbColor} /> Database: {dbText}
      </span>
    </div>
  );
}
