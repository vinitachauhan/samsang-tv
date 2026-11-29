import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { getReaction, setReaction } from '../services/catalogService';
import { errorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

// Like / Dislike with counts. Clicking the active button again removes the reaction.
export default function ReactionButtons({ item }) {
  const { isAuthenticated, activeProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [state, setState] = useState({ likes: 0, dislikes: 0, mine: 0 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReaction(item.id).then(setState).catch(() => {});
  }, [item.id, activeProfile?.id]);

  async function react(v) {
    if (!isAuthenticated) {
      toast.info('Log in to like titles');
      navigate('/login', { state: { from: `/title/${item.id}` } });
      return;
    }
    const value = state.mine === v ? 0 : v;
    const prev = state;
    // optimistic update
    setState((s) => ({
      likes: s.likes - (s.mine === 1 ? 1 : 0) + (value === 1 ? 1 : 0),
      dislikes: s.dislikes - (s.mine === -1 ? 1 : 0) + (value === -1 ? 1 : 0),
      mine: value,
    }));
    setBusy(true);
    try {
      setState(await setReaction(item.id, value));
    } catch (err) {
      setState(prev);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const btn = (on) => `inline-flex items-center gap-2 rounded-md px-4 py-3 font-semibold transition disabled:opacity-60 ${on ? 'bg-brand-500/20 text-brand-300 ring-1 ring-brand-500/50' : 'bg-white/10 text-white hover:bg-white/20'}`;
  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => react(1)} aria-pressed={state.mine === 1} aria-label={`Like (${state.likes})`} className={btn(state.mine === 1)}>
        <ThumbsUp size={18} className={state.mine === 1 ? 'fill-current' : ''} /> <span className="tabular-nums">{state.likes}</span>
      </button>
      <button type="button" disabled={busy} onClick={() => react(-1)} aria-pressed={state.mine === -1} aria-label={`Dislike (${state.dislikes})`} className={btn(state.mine === -1)}>
        <ThumbsDown size={18} className={state.mine === -1 ? 'fill-current' : ''} /> <span className="tabular-nums">{state.dislikes}</span>
      </button>
    </div>
  );
}
