import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Badge, Button, Card, ChipSelect, Field, ImageField, PageHeader, Toggle, inputClass, useAction } from '../../components/admin/ui';
import { FormAlert } from '../../components/form/Fields';
import SeasonManager from './SeasonManager';
import { TYPE_INFO } from './TitlesList';
import { adminApi } from '../../services/adminApi';
import { api, errorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export const AGE_RATINGS = ['U', 'U/A 7+', 'U/A 13+', 'U/A 16+', 'A'];
const INDUSTRIES = ['Bollywood', 'Hollywood', 'Tollywood', 'Kollywood', 'Mollywood', 'Sandalwood', 'Bhojpuri', 'Punjabi', 'Bengali', 'Marathi', 'International'];
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);

const EMPTY = {
  title: '', slug: '', description: '', year: new Date().getFullYear(), ageRating: 'U/A 13+', industry: 'International',
  genres: [], languages: [], director: '', cast: '', license: '', image: '', banner: '', palette: ['#1d6ff2', '#0b1222'],
  featured: false, kids: false, kidsCategory: '', trendingScore: 50, status: 'draft', unlisted: false,
  durationMin: '', videoKey: '', videoUrl: '', offline: false, downloadUrl: '',
  trailerUrl: '', watchOnLabel: '', watchOnUrl: '',
};

// Options for dropdowns: genres, languages, kids categories, ready videos
export function useContentOptions() {
  const [opts, setOpts] = useState({ genres: [], languages: [], kidsCategories: [], videos: [] });
  useEffect(() => {
    Promise.all([
      api.get('/genres', { params: { all: 1 } }), api.get('/languages', { params: { all: 1 } }),
      api.get('/categories', { params: { section: 'kids' } }), adminApi.videos(),
    ]).then(([g, l, k, v]) => setOpts({
      genres: g.data.data.items.map((x) => x.name),
      languages: l.data.data.items.map((x) => x.name),
      kidsCategories: k.data.data.items.map((x) => [x.slug, x.name]),
      videos: v.filter((x) => x.status === 'ready').map((x) => [x.key, `${x.title} (${x.key})`]),
    })).catch(() => {});
  }, []);
  return opts;
}

export default function TitleEditor({ type }) {
  const { id } = useParams();
  const isNew = id === 'new';
  const info = TYPE_INFO[type];
  const navigate = useNavigate();
  const toast = useToast();
  const run = useAction();
  const opts = useContentOptions();
  const { can } = useAuth();
  const canPublish = can('content:publish');
  const [form, setForm] = useState(isNew ? EMPTY : null);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!isNew);

  const load = useMemo(() => async () => {
    const t = await adminApi.getTitle(type, id);
    setRecord(t);
    setForm({
      ...EMPTY, ...t,
      cast: (t.cast ?? []).join(', '), kidsCategory: t.kidsCategory ?? '', videoKey: t.videoKey ?? '', videoUrl: t.videoUrl ?? '',
      downloadUrl: t.downloadUrl ?? '', durationMin: t.durationMin ?? '',
      trailerUrl: t.trailerUrl ?? '', watchOnLabel: t.watchOn?.label ?? '', watchOnUrl: t.watchOn?.url ?? '', palette: t.palette?.length === 2 ? t.palette : EMPTY.palette,
    });
  }, [type, id]);

  useEffect(() => {
    if (isNew) return;
    load().catch((err) => setError(errorMessage(err)));
  }, [isNew, load]);

  const set = (k, v) => setForm((f) => {
    const next = { ...f, [k]: v };
    if (k === 'title' && !slugTouched) next.slug = slugify(v);
    return next;
  });

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    const body = {
      title: form.title, slug: form.slug || undefined, description: form.description, year: Number(form.year),
      ageRating: form.ageRating, industry: form.industry, genres: form.genres, languages: form.languages,
      director: form.director, cast: form.cast.split(',').map((c) => c.trim()).filter(Boolean), license: form.license,
      image: form.image, banner: form.banner, palette: form.palette, featured: form.featured, kids: form.kids,
      kidsCategory: form.kids && form.kidsCategory ? form.kidsCategory : null, trendingScore: Number(form.trendingScore) || 0,
      status: form.status, unlisted: form.unlisted,
      trailerUrl: form.trailerUrl.trim(), watchOn: { label: form.watchOnLabel.trim(), url: form.watchOnUrl.trim() },
    };
    if (type === 'movie') {
      Object.assign(body, {
        durationMin: Number(form.durationMin), videoKey: form.videoKey || null, videoUrl: form.videoUrl || null,
        offline: form.offline, downloadUrl: form.offline ? form.downloadUrl || null : null,
      });
    }
    try {
      if (isNew) {
        const created = await adminApi.createTitle(type, body);
        toast.success(`${info.single} created${created.status === 'pending' ? ' and sent for approval' : ''}${type !== 'movie' ? '. Now add seasons and episodes.' : ''}`);
        navigate(`/admin/${info.path}/${created._id}`, { replace: true });
      } else {
        await adminApi.updateTitle(type, record._id, body);
        toast.success(body.status === 'published' && !canPublish && record.status !== 'published' ? 'Saved and sent for approval' : 'Saved');
        await load();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (!form) return error ? <FormAlert>{error}</FormAlert> : <p className="text-slate-500">Loading…</p>;

  const field = (name, label, props = {}) => (
    <Field label={label} hint={props.hint} className={props.className}>
      <input className={inputClass} value={form[name] ?? ''} onChange={(e) => set(name, e.target.value)} {...props.input} />
    </Field>
  );

  return (
    <>
      <PageHeader
        title={isNew ? `New ${info.single}` : form.title}
        subtitle={!isNew && <span className="inline-flex items-center gap-2">{record?.slug} <Badge value={record?.status} /></span>}
        actions={(
          <>
            <Link to={`/admin/${info.path}`}><Button variant="ghost"><ArrowLeft size={16} /> List</Button></Link>
            {!isNew && record?.status === 'published' && <Link to={`/title/${record.slug}`} target="_blank"><Button variant="secondary"><ExternalLink size={16} /> View on site</Button></Link>}
          </>
        )}
      />

      <form onSubmit={save} className="space-y-6">
        <FormAlert>{error}</FormAlert>
        <Card className="grid gap-4 p-5 md:grid-cols-2">
          {field('title', 'Title *', { input: { required: true, maxLength: 200 } })}
          <Field label="Slug (URL)" hint={`/title/${form.slug || '…'}`}>
            <input className={inputClass} value={form.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)); }} />
          </Field>
          <Field label="Description" className="md:col-span-2">
            <textarea className={`${inputClass} min-h-24`} value={form.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} />
          </Field>
          {field('year', 'Release year *', { input: { type: 'number', min: 1880, max: 2100, required: true } })}
          {type === 'movie' && field('durationMin', 'Duration (minutes) *', { input: { type: 'number', min: 1, max: 600, required: true } })}
          <Field label="Age rating *">
            <select className={inputClass} value={form.ageRating} onChange={(e) => set('ageRating', e.target.value)}>{AGE_RATINGS.map((a) => <option key={a}>{a}</option>)}</select>
          </Field>
          <Field label="Industry">
            <select className={inputClass} value={form.industry} onChange={(e) => set('industry', e.target.value)}>{INDUSTRIES.map((a) => <option key={a}>{a}</option>)}</select>
          </Field>
          <Field label="Genres" className="md:col-span-2"><ChipSelect options={opts.genres} value={form.genres} onChange={(v) => set('genres', v)} /></Field>
          <Field label="Languages" className="md:col-span-2"><ChipSelect options={opts.languages} value={form.languages} onChange={(v) => set('languages', v)} /></Field>
          {field('director', 'Director')}
          {field('cast', 'Cast', { hint: 'Separate with commas' })}
          {field('license', 'Licence *', { className: 'md:col-span-2', hint: 'E.g. "CC BY 4.0 - Blender Foundation", "Public Domain" or your licence agreement', input: { required: true } })}
          {field('trailerUrl', 'Official trailer (YouTube)', { className: 'md:col-span-2', hint: "Only the rights holder's official upload. Without a link, the title page offers a YouTube search.", input: { type: 'url', placeholder: 'https://www.youtube.com/watch?v=...' } })}
          {field('watchOnLabel', 'Full title streams on', { hint: 'E.g. JioHotstar, Netflix', input: { placeholder: 'JioHotstar' } })}
          {field('watchOnUrl', 'Link to that service', { input: { type: 'url', placeholder: 'https://...' } })}
        </Card>

        <Card className="grid gap-4 p-5 md:grid-cols-2">
          <h2 className="font-semibold text-white md:col-span-2">Artwork</h2>
          <Field label="Poster / thumbnail"><ImageField value={form.image} onChange={(v) => set('image', v)} kind="poster" /></Field>
          <Field label="Banner (hero)"><ImageField value={form.banner} onChange={(v) => set('banner', v)} kind="banner" /></Field>
          <Field label="Fallback colours" hint="Used to draw the artwork when there is no image">
            <div className="flex gap-2">
              {[0, 1].map((i) => (
                <input key={i} type="color" aria-label={`Colour ${i + 1}`} className="h-10 w-16 cursor-pointer rounded border border-white/10 bg-ink-800" value={form.palette[i]}
                  onChange={(e) => set('palette', form.palette.map((c, j) => (j === i ? e.target.value : c)))} />
              ))}
            </div>
          </Field>
        </Card>

        {type === 'movie' && (
          <Card className="grid gap-4 p-5 md:grid-cols-2">
            <h2 className="font-semibold text-white md:col-span-2">Video</h2>
            <Field label="Processed video" hint={<>Upload it in <Link to="/admin/videos" className="text-brand-300">Videos</Link> first</>}>
              <select className={inputClass} value={form.videoKey} onChange={(e) => set('videoKey', e.target.value)}>
                <option value="">- none -</option>
                {opts.videos.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                {form.videoKey && !opts.videos.some(([k]) => k === form.videoKey) && <option value={form.videoKey}>{form.videoKey}</option>}
              </select>
            </Field>
            {field('videoUrl', 'Or an external stream URL (HLS / MP4)', { hint: 'Licensed sources only. https:// required' })}
            <div className="md:col-span-2"><Toggle checked={form.offline} onChange={(v) => set('offline', v)} label="Licence allows offline download" /></div>
            {form.offline && field('downloadUrl', 'Download URL', { className: 'md:col-span-2', hint: 'Can be left empty if the processed video is "downloadable"' })}
          </Card>
        )}

        <Card className="grid gap-4 p-5 md:grid-cols-3">
          <h2 className="font-semibold text-white md:col-span-3">Visibility</h2>
          <Field label="Status">
            <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="draft">Draft (admins only)</option>
              {form.status === 'pending' && <option value="pending">Pending approval</option>}
              <option value="published">{canPublish || record?.status === 'published' ? 'Published (everyone)' : 'Publish (goes live after approval)'}</option>
            </select>
            {record?.review?.note && <span className="mt-1 block text-xs text-amber-300">Reviewer note: {record.review.note}</span>}
          </Field>
          {field('trendingScore', 'Trending score (0-1000)', { input: { type: 'number', min: 0, max: 1000 } })}
          <div className="space-y-2 pt-5">
            <Toggle checked={form.featured} onChange={(v) => set('featured', v)} label="Show in the Home hero" />
            <Toggle checked={form.unlisted} onChange={(v) => set('unlisted', v)} label="Unlisted (link only)" />
            <Toggle checked={form.kids} onChange={(v) => set('kids', v)} label="Show in Kids Zone" />
          </div>
          {form.kids && (
            <Field label="Kids category">
              <select className={inputClass} value={form.kidsCategory} onChange={(e) => set('kidsCategory', e.target.value)}>
                <option value="">-</option>
                {opts.kidsCategories.map(([s, n]) => <option key={s} value={s}>{n}</option>)}
              </select>
            </Field>
          )}
        </Card>

        <div className="flex justify-end gap-2">
          <Link to={`/admin/${info.path}`}><Button variant="ghost">Cancel</Button></Link>
          <Button type="submit" loading={saving}>{isNew ? `Create ${info.single}` : 'Save changes'}</Button>
        </div>
      </form>

      {!isNew && type !== 'movie' && record && (
        <SeasonManager type={type} show={record} videos={opts.videos} onChange={() => run(load)} />
      )}
    </>
  );
}
