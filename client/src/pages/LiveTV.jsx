import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Radio } from 'lucide-react';
import VideoPlayer from '../components/player/VideoPlayer';
import useMaturity from '../hooks/useMaturity';
import { getLiveChannels } from '../services/catalogService';

export default function LiveTV() {
  const { maxAge } = useMaturity();
  const [sp, setSp] = useSearchParams();
  const [channels, setChannels] = useState(null);

  useEffect(() => {
    getLiveChannels().then(setChannels).catch(() => setChannels([]));
  }, [maxAge]);

  const current = channels?.find((c) => c.id === sp.get('channel')) ?? channels?.[0];

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-3 font-display text-3xl font-bold text-white sm:text-4xl">
        <Radio className="text-red-500" /> Live TV
      </h1>
      <p className="mt-2 text-slate-400">Only channels that can legally be shown for free.</p>

      {channels && !channels.length && <p className="mt-8 text-slate-400">No channels are available right now.</p>}

      {current && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div>
            <div className="overflow-hidden rounded-xl ring-1 ring-white/10">
              <VideoPlayer key={current.id} src={current.streamUrl} title={current.name} subtitle={current.category} live />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold text-white">{current.name}</h2>
            <p className="mt-1 text-sm text-slate-400">{current.category} · {current.language} · {current.age}</p>
            <p className="mt-3 text-slate-300">{current.description}</p>
            <p className="mt-2 text-xs text-slate-500">{current.license}</p>
          </div>

          <ul className="space-y-2" aria-label="Channels">
            {channels.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSp({ channel: c.id }, { replace: true })}
                  aria-current={c.id === current.id}
                  className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition ${c.id === current.id ? 'bg-brand-500/20 ring-1 ring-brand-500' : 'bg-ink-900 hover:bg-ink-800'}`}
                >
                  <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-md font-display text-xs font-bold text-white" style={{ background: `linear-gradient(135deg, ${c.palette[0]}, ${c.palette[1]})` }}>
                    {c.name.split(' ')[0]}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-white">{c.name}</span>
                    <span className="block truncate text-xs text-slate-400">{c.category} · {c.language}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
