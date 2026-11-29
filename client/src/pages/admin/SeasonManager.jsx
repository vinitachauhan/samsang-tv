import { useState } from 'react';
import { Pencil, Plus, Trash2, AlertTriangle } from 'lucide-react';
import Modal from '../../components/Modal';
import { FormAlert } from '../../components/form/Fields';
import { Badge, Button, Card, Field, ImageField, Toggle, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi } from '../../services/adminApi';
import { errorMessage } from '../../services/api';
import { AGE_RATINGS } from './TitleEditor';

// Seasons & episodes for a TV serial / web series.
export default function SeasonManager({ type, show, videos, onChange }) {
  const run = useAction();
  const confirm = useConfirm();
  const seasons = show.seasons ?? [];
  const [episodeForm, setEpisodeForm] = useState(null); // { season, episode? , data }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function addSeason() {
    const number = (seasons.at(-1)?.number ?? 0) + 1;
    if (await run(() => adminApi.createSeason(type, show._id, { number, year: show.year }), `Season ${number} created`)) onChange();
  }
  async function editSeasonYear(s) {
    const year = window.prompt(`Year of season ${s.number}`, s.year ?? show.year);
    if (!year) return;
    if (await run(() => adminApi.updateSeason(s._id, { year: Number(year) }), 'Season updated')) onChange();
  }
  async function removeSeason(s) {
    if (!(await confirm({ title: `Delete season ${s.number}?`, message: `Its ${s.episodes.length} episodes will also be deleted.` }))) return;
    if (await run(() => adminApi.deleteSeason(s._id), 'Season deleted')) onChange();
  }
  async function removeEpisode(e) {
    if (!(await confirm({ title: `Delete "${e.title}"?` }))) return;
    if (await run(() => adminApi.deleteEpisode(e._id), 'Episode deleted')) onChange();
  }

  const openEpisode = (season, ep) => {
    setError('');
    setEpisodeForm({
      season,
      episode: ep,
      data: ep
        ? { ...ep, description: ep.description ?? '', thumbnail: ep.thumbnail ?? '', videoKey: ep.videoKey ?? '', videoUrl: ep.videoUrl ?? '' }
        : { number: (season.episodes.at(-1)?.number ?? 0) + 1, title: '', description: '', durationMin: '', year: season.year ?? show.year, ageRating: show.ageRating, advisory: false, thumbnail: '', videoKey: '', videoUrl: '' },
    });
  };
  const setEp = (k, v) => setEpisodeForm((f) => ({ ...f, data: { ...f.data, [k]: v } }));

  async function saveEpisode(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    const d = episodeForm.data;
    const body = {
      number: Number(d.number), title: d.title, description: d.description, durationMin: Number(d.durationMin),
      year: d.year ? Number(d.year) : undefined, ageRating: d.ageRating, advisory: !!d.advisory, thumbnail: d.thumbnail,
      videoKey: d.videoKey || null, videoUrl: d.videoUrl || null,
    };
    try {
      if (episodeForm.episode) await adminApi.updateEpisode(episodeForm.episode._id, body);
      else await adminApi.createEpisode(episodeForm.season._id, body);
      setEpisodeForm(null);
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="mt-8">
      <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
        <h2 className="font-display text-lg font-bold text-white">Seasons & Episodes</h2>
        <Button onClick={addSeason}><Plus size={16} /> Add season {(seasons.at(-1)?.number ?? 0) + 1}</Button>
      </div>
      {!seasons.length && <p className="p-6 text-sm text-slate-500">No seasons yet. Use the button above to create the first one.</p>}
      <div className="divide-y divide-white/5">
        {seasons.map((s) => (
          <div key={s._id} className="p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-white">Season {s.number}</h3>
              <span className="text-sm text-slate-500">{s.year ?? ''} · {s.episodes.length} episodes</span>
              <div className="ml-auto flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => editSeasonYear(s)}><Pencil size={14} /> Year</Button>
                <Button variant="secondary" size="sm" onClick={() => openEpisode(s)}><Plus size={14} /> Episode</Button>
                <Button variant="ghost" size="sm" onClick={() => removeSeason(s)} aria-label={`Delete season ${s.number}`}><Trash2 size={14} className="text-red-300" /></Button>
              </div>
            </div>
            <ol className="space-y-1">
              {s.episodes.map((e) => (
                <li key={e._id} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-white/[0.03]">
                  <span className="w-8 tabular-nums text-slate-500">{e.number}.</span>
                  <span className="flex-1 truncate text-slate-200">{e.title}</span>
                  {e.advisory && <AlertTriangle size={14} className="text-amber-300" aria-label="Advisory" />}
                  <span className="text-xs text-slate-500">{e.durationMin}m · {e.ageRating}</span>
                  {e.videoKey || e.videoUrl ? <Badge value="ready" label="video" /> : <Badge value="draft" label="no video" />}
                  <Button variant="ghost" size="sm" onClick={() => openEpisode(s, e)} aria-label={`Edit ${e.title}`}><Pencil size={14} /></Button>
                  <Button variant="ghost" size="sm" onClick={() => removeEpisode(e)} aria-label={`Delete ${e.title}`}><Trash2 size={14} className="text-red-300" /></Button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <Modal open={!!episodeForm} onClose={() => setEpisodeForm(null)} title="Episode" size="max-w-2xl">
        {episodeForm && (
          <form onSubmit={saveEpisode} className="grid gap-4 p-6 sm:grid-cols-2">
            <h2 className="font-display text-xl font-bold text-white sm:col-span-2">
              Season {episodeForm.season.number} · {episodeForm.episode ? 'Edit episode' : 'New episode'}
            </h2>
            <div className="sm:col-span-2"><FormAlert>{error}</FormAlert></div>
            <Field label="Episode number *"><input type="number" min={1} className={inputClass} value={episodeForm.data.number} onChange={(e) => setEp('number', e.target.value)} required /></Field>
            <Field label="Duration (min) *"><input type="number" min={1} max={600} className={inputClass} value={episodeForm.data.durationMin} onChange={(e) => setEp('durationMin', e.target.value)} required /></Field>
            <Field label="Title *" className="sm:col-span-2"><input className={inputClass} value={episodeForm.data.title} onChange={(e) => setEp('title', e.target.value)} required maxLength={200} /></Field>
            <Field label="Description" className="sm:col-span-2"><textarea className={`${inputClass} min-h-20`} value={episodeForm.data.description} onChange={(e) => setEp('description', e.target.value)} maxLength={2000} /></Field>
            <Field label="Year"><input type="number" className={inputClass} value={episodeForm.data.year ?? ''} onChange={(e) => setEp('year', e.target.value)} /></Field>
            <Field label="Age rating" hint="Can be stricter than the show">
              <select className={inputClass} value={episodeForm.data.ageRating} onChange={(e) => setEp('ageRating', e.target.value)}>{AGE_RATINGS.map((a) => <option key={a}>{a}</option>)}</select>
            </Field>
            <div className="sm:col-span-2"><Toggle checked={episodeForm.data.advisory} onChange={(v) => setEp('advisory', v)} label="Content advisory (purane stereotypes / sensitive content)" /></div>
            <Field label="Thumbnail" className="sm:col-span-2"><ImageField value={episodeForm.data.thumbnail} onChange={(v) => setEp('thumbnail', v)} kind="thumbnail" /></Field>
            <Field label="Processed video">
              <select className={inputClass} value={episodeForm.data.videoKey} onChange={(e) => setEp('videoKey', e.target.value)}>
                <option value="">- none -</option>
                {videos.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            <Field label="Or an external stream URL"><input className={inputClass} value={episodeForm.data.videoUrl} onChange={(e) => setEp('videoUrl', e.target.value)} placeholder="https://…" /></Field>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button variant="ghost" onClick={() => setEpisodeForm(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
