import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Captions, Play, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import Modal from '../../components/Modal';
import { FormAlert } from '../../components/form/Fields';
import { Badge, Button, Card, Field, PageHeader, Table, Toggle, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatBytes, formatDate } from '../../services/adminApi';
import { errorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);
const LANGS = [['hi', 'Hindi'], ['en', 'English'], ['ta', 'Tamil'], ['te', 'Telugu'], ['bn', 'Bengali'], ['pa', 'Punjabi'], ['mr', 'Marathi'], ['kn', 'Kannada'], ['ml', 'Malayalam'], ['gu', 'Gujarati']];

function UploadForm({ onUploaded }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [license, setLicense] = useState('');
  const [downloadable, setDownloadable] = useState(false);
  const [replace, setReplace] = useState(false);
  const [subs, setSubs] = useState([]); // [{file, lang, label}]
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  const reset = () => {
    setFile(null); setTitle(''); setKey(''); setKeyTouched(false); setLicense(''); setDownloadable(false); setReplace(false); setSubs([]);
    if (fileRef.current) fileRef.current.value = '';
  };

  async function submit(e) {
    e.preventDefault();
    if (!file) return setError('Choose a video file');
    setError('');
    const form = new FormData();
    form.append('video', file);
    subs.forEach((s) => form.append('subtitles', s.file));
    form.append('key', key);
    form.append('title', title);
    form.append('license', license);
    form.append('downloadable', String(downloadable));
    form.append('replace', String(replace));
    form.append('subtitleLangs', JSON.stringify(subs.map((s) => s.lang)));
    form.append('subtitleLabels', JSON.stringify(subs.map((s) => s.label)));
    setProgress(0);
    try {
      const r = await adminApi.uploadVideo(form, setProgress);
      toast.success(`Uploaded. ${r.message}`);
      reset();
      onUploaded();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold text-white"><UploadCloud size={18} /> Upload a video</h2>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><FormAlert>{error}</FormAlert></div>
        <Field label="Video file *" hint="MP4, MOV, MKV, WEBM… The server converts it to 360p-1080p HLS with FFmpeg" className="md:col-span-2">
          <input ref={fileRef} type="file" accept="video/*,.mkv" className={inputClass}
            onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) { const t = f.name.replace(/\.[^.]+$/, ''); setTitle(t); if (!keyTouched) setKey(slugify(t)); } }} />
          {file && <span className="mt-1 block text-xs text-slate-400">{file.name} · {formatBytes(file.size)}</span>}
        </Field>
        <Field label="Title *"><input className={inputClass} value={title} required onChange={(e) => { setTitle(e.target.value); if (!keyTouched) setKey(slugify(e.target.value)); }} /></Field>
        <Field label="Video key *" hint="Movies and episodes link to the video by this key"><input className={inputClass} value={key} required onChange={(e) => { setKeyTouched(true); setKey(slugify(e.target.value)); }} /></Field>
        <Field label="Licence" className="md:col-span-2"><input className={inputClass} value={license} onChange={(e) => setLicense(e.target.value)} placeholder="CC BY 4.0 / Public Domain / licence agreement ref" /></Field>
        <div className="flex flex-wrap gap-6 md:col-span-2">
          <Toggle checked={downloadable} onChange={setDownloadable} label="Licence allows offline download (creates an MP4)" />
          <Toggle checked={replace} onChange={setReplace} label="Replace the existing video with this key" />
        </div>

        <div className="md:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Subtitles (.vtt)</span>
            <Button variant="ghost" size="sm" disabled={subs.length >= 5} onClick={() => setSubs([...subs, { file: null, lang: 'hi', label: 'Hindi' }])}><Plus size={14} /> Subtitle</Button>
          </div>
          {subs.map((s, i) => (
            <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
              <select className={`${inputClass} w-36`} value={s.lang} aria-label="Subtitle language"
                onChange={(e) => setSubs(subs.map((x, j) => (j === i ? { ...x, lang: e.target.value, label: LANGS.find(([c]) => c === e.target.value)[1] } : x)))}>
                {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
              <input type="file" accept=".vtt" className={`${inputClass} flex-1`} aria-label="Subtitle file" onChange={(e) => setSubs(subs.map((x, j) => (j === i ? { ...x, file: e.target.files?.[0] } : x)))} />
              <Button variant="ghost" size="sm" onClick={() => setSubs(subs.filter((_, j) => j !== i))} aria-label="Remove subtitle"><X size={14} /></Button>
            </div>
          ))}
        </div>

        {progress != null && (
          <div className="md:col-span-2">
            <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 text-xs text-slate-400">Upload {progress}%{progress === 100 ? ' · server is checking…' : ''}</p>
          </div>
        )}
        <div className="flex justify-end md:col-span-2">
          <Button type="submit" loading={progress != null} disabled={!file || subs.some((s) => !s.file)}>Upload & process</Button>
        </div>
      </form>
    </Card>
  );
}

function SubtitleManager({ video, onClose, onChanged }) {
  const run = useAction();
  const [lang, setLang] = useState('en');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  async function add(e) {
    e.preventDefault();
    const form = new FormData();
    form.append('subtitle', file);
    form.append('lang', lang);
    form.append('label', LANGS.find(([c]) => c === lang)[1]);
    setBusy(true);
    const ok = await run(() => adminApi.addSubtitle(video.key, form), 'Subtitle added');
    setBusy(false);
    if (ok) { setFile(null); onChanged(); }
  }
  async function remove(l) {
    if (await run(() => adminApi.removeSubtitle(video.key, l), 'Subtitle removed')) onChanged();
  }
  return (
    <div className="space-y-4 p-6">
      <h2 className="font-display text-xl font-bold text-white">Subtitles · {video.title}</h2>
      <ul className="space-y-1">
        {video.subtitles.length ? video.subtitles.map((s) => (
          <li key={s.lang} className="flex items-center justify-between rounded-md bg-white/5 px-3 py-2 text-sm text-slate-200">
            {s.label} <span className="text-xs text-slate-500">({s.lang})</span>
            <Button variant="ghost" size="sm" onClick={() => remove(s.lang)} aria-label={`Remove ${s.label}`}><Trash2 size={14} className="text-red-300" /></Button>
          </li>
        )) : <li className="text-sm text-slate-500">No subtitles yet.</li>}
      </ul>
      <form onSubmit={add} className="flex flex-wrap items-end gap-2 border-t border-white/5 pt-4">
        <Field label="Language"><select className={`${inputClass} w-36`} value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
        <Field label=".vtt file" className="flex-1"><input type="file" accept=".vtt" className={inputClass} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Button type="submit" loading={busy} disabled={!file}>Add / replace</Button>
      </form>
      <div className="flex justify-end"><Button variant="ghost" onClick={onClose}>Close</Button></div>
    </div>
  );
}

export default function Videos() {
  const [videos, setVideos] = useState(null);
  const [subsFor, setSubsFor] = useState(null);
  const run = useAction();
  const confirm = useConfirm();

  const load = useCallback(() => adminApi.videos().then((v) => {
    setVideos(v);
    setSubsFor((cur) => (cur ? v.find((x) => x.key === cur.key) ?? null : null));
  }).catch(() => setVideos([])), []);
  useEffect(() => { load(); }, [load]);

  // Live status while anything is queued / processing
  const busy = videos?.some((v) => ['queued', 'processing'].includes(v.status));
  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [busy, load]);

  async function remove(v) {
    const used = v.usedBy.length ? ` It is used by ${v.usedBy.join(', ')} and will be removed from there.` : '';
    if (!(await confirm({ title: `Delete "${v.title}"?`, message: `All HLS files will be deleted.${used}` }))) return;
    if (await run(() => adminApi.deleteVideo(v.key), 'Video deleted')) load();
  }

  const columns = [
    { key: 'title', label: 'Video', render: (v) => (
      <div>
        <p className="font-semibold text-white">{v.title}</p>
        <p className="text-xs text-slate-500">{v.key} · {formatDate(v.createdAt)}</p>
      </div>
    ) },
    { key: 'status', label: 'Status', render: (v) => (
      <div className="min-w-32">
        <Badge value={v.status} />
        {['queued', 'processing'].includes(v.status) && (
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-400 transition-all" style={{ width: `${v.progress}%` }} /></div>
        )}
        {v.status === 'processing' && <span className="text-xs text-slate-400">{v.progress}%</span>}
        {v.status === 'failed' && <p className="mt-1 max-w-60 text-xs text-red-300">{v.error}</p>}
      </div>
    ) },
    { key: 'details', label: 'Details', render: (v) => v.status === 'ready' && (
      <div className="text-xs text-slate-400">
        <p>{v.renditions.map((r) => `${r.height}p`).join(' · ')} · {Math.round(v.durationSec / 60) || '<1'} min</p>
        <p>Audio: {v.audioTracks.map((a) => a.name).join(', ') || '-'} · Subs: {v.subtitles.map((s) => s.label).join(', ') || '-'}</p>
        <p>{formatBytes(v.sizeBytes)}{v.downloadable ? ' · download allowed' : ''}</p>
      </div>
    ) },
    { key: 'used', label: 'Linked to', mobile: false, render: (v) => <span className="text-xs text-slate-400">{v.usedBy.join(', ') || '-'}</span> },
    { key: 'actions', label: '', className: 'text-right', render: (v) => (
      <div className="flex justify-end gap-1">
        {v.status === 'ready' && <Button variant="ghost" size="sm" onClick={() => setSubsFor(v)} title="Subtitles"><Captions size={14} /></Button>}
        <Button variant="ghost" size="sm" onClick={() => remove(v)} title="Delete" disabled={['queued', 'processing'].includes(v.status)}><Trash2 size={14} className="text-red-300" /></Button>
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Videos & Processing" subtitle="Upload → FFmpeg (HLS 360p-1080p) → storage. Select a ready video in the Movie or Episode form." />
      <UploadForm onUploaded={load} />
      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
          <h2 className="font-semibold text-white">All videos {videos && <span className="text-sm font-normal text-slate-500">({videos.length})</span>}</h2>
          {busy && <span className="text-xs text-amber-300">Processing - the status updates automatically</span>}
        </div>
        <Table columns={columns} rows={videos} rowKey={(v) => v.key} empty="No videos yet" />
        <p className="border-t border-white/5 px-4 py-3 text-xs text-slate-500">
          <Play size={12} className="inline" /> Test: <Link to="/watch/player-test" className="text-brand-300">player-test</Link> was made by the video pipeline.
        </p>
      </Card>
      <Modal open={!!subsFor} onClose={() => setSubsFor(null)} title="Subtitles" size="max-w-lg">
        {subsFor && <SubtitleManager video={subsFor} onClose={() => setSubsFor(null)} onChanged={load} />}
      </Modal>
    </>
  );
}
