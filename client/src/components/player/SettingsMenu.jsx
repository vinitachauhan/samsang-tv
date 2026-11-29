import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { SPEEDS } from './playerUtils';

// Settings panel: main list → Quality / Speed / Subtitles / Audio sub-menus.
export default function SettingsMenu({ view, setView, quality, speed, subtitles, audio }) {
  const row = 'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-100 hover:bg-white/10';

  if (view === 'main') {
    const items = [
      quality.options.length > 0 && ['quality', 'Quality', quality.currentLabel],
      ['speed', 'Playback speed', speed.value === 1 ? 'Normal' : `${speed.value}x`],
      subtitles.tracks.length > 0 && ['subtitles', 'Subtitles', subtitles.currentLabel],
      audio.tracks.length > 1 && ['audio', 'Audio language', audio.currentLabel],
    ].filter(Boolean);
    return (
      <div role="menu" aria-label="Settings">
        {items.map(([key, label, value]) => (
          <button key={key} type="button" role="menuitem" className={row} onClick={() => setView(key)}>
            <span className="flex-1">{label}</span>
            <span className="text-slate-400">{value}</span>
            <ChevronRight size={16} className="text-slate-500" />
          </button>
        ))}
      </div>
    );
  }

  const back = (title) => (
    <button type="button" className={`${row} mb-1 border-b border-white/10 font-semibold`} onClick={() => setView('main')}>
      <ChevronLeft size={16} /> {title}
    </button>
  );
  const option = (key, label, selected, onClick, hint) => (
    <button key={key} type="button" role="menuitemradio" aria-checked={selected} className={row} onClick={onClick}>
      <span className="w-4">{selected && <Check size={16} className="text-brand-400" />}</span>
      <span className="flex-1">{label}</span>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </button>
  );

  if (view === 'quality') {
    return (
      <div role="menu" aria-label="Quality">
        {back('Quality')}
        {option('auto', 'Auto', quality.manual === -1, () => quality.set(-1), quality.manual === -1 ? quality.autoLabel : 'Best for your internet')}
        {quality.options.map((q) => option(q.index, q.label, quality.manual === q.index, () => quality.set(q.index), `${(q.bitrate / 1e6).toFixed(1)} Mbps`))}
      </div>
    );
  }
  if (view === 'speed') {
    return (
      <div role="menu" aria-label="Speed">
        {back('Playback speed')}
        {SPEEDS.map((s) => option(s, s === 1 ? 'Normal' : `${s}x`, speed.value === s, () => speed.set(s)))}
      </div>
    );
  }
  if (view === 'subtitles') {
    return (
      <div role="menu" aria-label="Subtitles">
        {back('Subtitles')}
        {option('off', 'Off', subtitles.current === -1, () => subtitles.set(-1))}
        {subtitles.tracks.map((t) => option(t.id, t.label, subtitles.current === t.id, () => subtitles.set(t.id)))}
      </div>
    );
  }
  if (view === 'audio') {
    return (
      <div role="menu" aria-label="Audio">
        {back('Audio language')}
        {audio.tracks.map((t) => option(t.id, t.label, audio.current === t.id, () => audio.set(t.id)))}
      </div>
    );
  }
  return null;
}
