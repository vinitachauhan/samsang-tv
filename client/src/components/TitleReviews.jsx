import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Star, Trash2 } from 'lucide-react';
import Avatar from './Avatar';
import Modal from './Modal';
import { FormAlert, SubmitButton } from './form/Fields';
import { api, errorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { mediaUrl } from '../utils/media';

function Stars({ value, onChange, size = 22 }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1" role={onChange ? 'radiogroup' : undefined} aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= (hover || value);
        const icon = <Star size={size} className={on ? 'fill-amber-400 text-amber-400' : 'text-slate-600'} />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star`}
            onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => onChange(n)}>{icon}</button>
        ) : <span key={n}>{icon}</span>;
      })}
    </div>
  );
}

const REASONS = [['playback', 'Video does not play'], ['subtitles', 'Subtitles are wrong'], ['wrong-info', 'Wrong information'], ['inappropriate', 'Inappropriate content'], ['copyright', 'Copyright problem'], ['other', 'Something else']];

export function ReportButton({ item }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('playback');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/reports', { contentId: item.id, reason, details });
      toast.success(r.data.message);
      setOpen(false);
      setDetails('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <Flag size={15} /> Report
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Report" size="max-w-md">
        <form onSubmit={submit} className="space-y-4 p-6">
          <h2 className="font-display text-lg font-bold text-white">What is wrong with "{item.title}"?</h2>
          <FormAlert>{error}</FormAlert>
          <div className="space-y-2">
            {REASONS.map(([v, l]) => (
              <label key={v} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-white/5">
                <input type="radio" name="reason" value={v} checked={reason === v} onChange={() => setReason(v)} className="accent-brand-500" /> {l}
              </label>
            ))}
          </div>
          <textarea className="w-full rounded-md border border-white/10 bg-ink-800 p-3 text-sm text-white" rows={3} maxLength={1000}
            placeholder="Add some details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-md px-4 py-2 text-sm text-slate-300 hover:bg-white/10">Cancel</button>
            <SubmitButton loading={busy}>Send report</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export default function TitleReviews({ item }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(`/titles/${item.id}/reviews`, { params: { page } }).then((r) => {
      const d = r.data.data;
      setData((prev) => (page > 1 && prev ? { ...d, items: [...prev.items, ...d.items] } : d));
      if (page === 1 && d.mine) {
        setRating(d.mine.rating);
        setText(d.mine.text);
      }
    }).catch(() => setData({ items: [], total: 0 }));
  }, [item.id, page]);
  useEffect(() => { load(); }, [load]);

  async function submit(e) {
    e.preventDefault();
    if (!rating) return toast.error('Choose a star rating first');
    setBusy(true);
    try {
      await api.put(`/titles/${item.id}/reviews`, { rating, text });
      toast.success('Review saved. Thank you!');
      setPage(1);
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  async function removeMine() {
    try {
      await api.delete(`/titles/${item.id}/reviews`);
      setRating(0);
      setText('');
      toast.info('Your review was removed');
      setPage(1);
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6" aria-label="Reviews">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-xl font-bold text-white">Reviews</h2>
        {data?.average && <span className="inline-flex items-center gap-1 text-sm text-amber-300"><Star size={16} className="fill-amber-400" /> {data.average} / 5 · {data.total} reviews</span>}
        <span className="ml-auto"><ReportButton item={item} /></span>
      </div>

      {isAuthenticated ? (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-ink-900 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-300">{data?.mine ? 'Your review' : 'How did you like it?'}</span>
            <Stars value={rating} onChange={setRating} />
            {data?.mine?.status === 'hidden' && <span className="text-xs text-amber-300">A moderator has hidden this review</span>}
          </div>
          <textarea className="w-full rounded-md border border-white/10 bg-ink-800 p-3 text-sm text-white" rows={2} maxLength={1000}
            placeholder="Share your thoughts (optional)" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex justify-end gap-2">
            {data?.mine && <button type="button" onClick={removeMine} className="inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm text-red-300 hover:bg-red-500/10"><Trash2 size={14} /> Remove</button>}
            <SubmitButton loading={busy}>{data?.mine ? 'Update' : 'Post review'}</SubmitButton>
          </div>
        </form>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-400">
          <Link to="/login" className="text-brand-300">Log in</Link> to write a review.
        </p>
      )}

      <ul className="mt-5 space-y-4">
        {data?.items.map((r) => (
          <li key={r.id} className="flex gap-3">
            <Avatar name={r.user.name} src={mediaUrl(r.user.avatar)} size="sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-white">{r.user.name}</span>
                <Stars value={r.rating} size={13} />
                <span className="text-xs text-slate-500">{new Date(r.createdAt).toLocaleDateString('en-IN')}</span>
              </div>
              {r.text && <p className="mt-1 text-sm text-slate-300">{r.text}</p>}
            </div>
          </li>
        ))}
        {data && !data.items.length && <li className="text-sm text-slate-500">No reviews yet. Be the first to write one!</li>}
      </ul>
      {data && data.page < data.pages && (
        <button type="button" onClick={() => setPage((p) => p + 1)} className="mt-4 text-sm font-semibold text-brand-300 hover:text-brand-400">More reviews</button>
      )}
    </section>
  );
}
