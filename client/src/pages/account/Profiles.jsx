import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2, Baby } from 'lucide-react';
import Avatar from '../../components/Avatar';
import Modal from '../../components/Modal';
import ParentalGate from '../../components/ParentalGate';
import { FormAlert, LANGUAGES, SelectField, SubmitButton, TextField } from '../../components/form/Fields';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { profileApi } from '../../services/authService';
import { errorMessage } from '../../services/api';
import { mediaUrl } from '../../utils/media';
import { safePath } from '../../utils/safePath';

const COLORS = ['#1d6ff2', '#e0434b', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777'];
const TYPES = [['adult', 'Adult'], ['family', 'Family'], ['kids', 'Kids']];
const KIDS_AGES = [[3, 'Up to age 3'], [7, 'Up to age 7'], [12, 'Up to age 12']];
const MAX = 5;

function ProfileForm({ initial, onSaved, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState(initial ?? { name: '', type: 'adult', avatarColor: COLORS[1], language: 'Hindi', kidsAgeLimit: 7 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const body = { name: form.name, type: form.type, avatarColor: form.avatarColor, language: form.language };
    if (form.type === 'kids') body.kidsAgeLimit = Number(form.kidsAgeLimit || 7);
    try {
      if (initial) await profileApi.update(initial.id, body);
      else await profileApi.create(body);
      toast.success(initial ? 'Profile updated' : 'Profile created');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 p-6">
      <h2 className="font-display text-xl font-bold text-white">{initial ? 'Edit profile' : 'New profile'}</h2>
      <FormAlert>{error}</FormAlert>
      <div className="flex items-center gap-4">
        <Avatar name={form.name || '?'} color={form.avatarColor} size="lg" />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Avatar colour">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={form.avatarColor === c}
              aria-label={c}
              onClick={() => setForm((f) => ({ ...f, avatarColor: c }))}
              className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-ink-900 ${form.avatarColor === c ? 'ring-white' : 'ring-transparent'}`}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <TextField label="Profile name" value={form.name} onChange={set('name')} maxLength={30} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Profile type" value={form.type} onChange={set('type')} options={TYPES} disabled={initial?.isDefault} />
        <SelectField label="Bhasha" value={form.language} onChange={set('language')} options={LANGUAGES} />
      </div>
      {form.type === 'kids' && (
        <SelectField label="Parental control: content limit" value={form.kidsAgeLimit ?? 7} onChange={set('kidsAgeLimit')} options={KIDS_AGES} />
      )}
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} className="rounded-md px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button>
        <SubmitButton loading={loading} disabled={!form.name.trim()}>Save</SubmitButton>
      </div>
    </form>
  );
}

export default function Profiles() {
  const { user, profiles, selectProfile, reloadProfiles, activeProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const next = useSearchParams()[0].get('next') || '/';
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState(null); // null | 'new' | profile
  const [deleting, setDeleting] = useState(null);
  const [gateFor, setGateFor] = useState(null);
  const kidsLocked = activeProfile?.type === 'kids';

  const enter = (p) => {
    selectProfile(p.id);
    const dest = p.type === 'kids' ? '/kids' : safePath(next);
    navigate(dest, { replace: true });
  };
  const choose = (p) => (kidsLocked && p.type !== 'kids' ? setGateFor(p) : enter(p));

  async function confirmDelete() {
    try {
      await profileApi.remove(deleting.id);
      toast.success(`"${deleting.name}" deleted`);
      await reloadProfiles();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(null);
    }
  }

  const closeForm = () => setEditing(null);
  const saved = async () => {
    await reloadProfiles();
    setEditing(null);
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-4xl flex-col items-center justify-center px-4 py-12 text-center">
      <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{manage ? 'Manage profiles' : 'Who is watching?'}</h1>
      <ul className="mt-10 flex flex-wrap justify-center gap-6 sm:gap-8">
        {profiles.map((p) => (
          <li key={p.id} className="relative w-28">
            <button
              type="button"
              onClick={() => (manage ? setEditing(p) : choose(p))}
              className="group flex w-full flex-col items-center"
              aria-label={manage ? `Edit ${p.name}` : `Watch as ${p.name}`}
            >
              <span className={`relative rounded-full ring-4 transition ${p.id === activeProfile?.id && !manage ? 'ring-brand-500' : 'ring-transparent group-hover:ring-white/60'}`}>
                <Avatar name={p.name} color={p.avatarColor} src={p.isDefault ? mediaUrl(user.avatar) : undefined} size="xl" />
                {manage && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50"><Pencil size={26} className="text-white" /></span>}
              </span>
              <span className="mt-3 max-w-full truncate text-sm font-medium text-slate-200">{p.name}</span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs capitalize text-slate-500">
                {p.type === 'kids' && <Baby size={12} />} {p.type}{p.type === 'kids' ? ` · ${p.kidsAgeLimit}+` : ''}
              </span>
            </button>
            {manage && !p.isDefault && (
              <button type="button" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`} className="absolute -right-1 top-0 rounded-full bg-red-500 p-1.5 text-white shadow hover:bg-red-600">
                <Trash2 size={14} />
              </button>
            )}
          </li>
        ))}
        {profiles.length < MAX && !kidsLocked && (
          <li className="w-28">
            <button type="button" onClick={() => setEditing('new')} className="group flex w-full flex-col items-center" aria-label="Add profile">
              <span className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-white/20 text-slate-400 transition group-hover:border-white/60 group-hover:text-white">
                <Plus size={36} />
              </span>
              <span className="mt-3 text-sm font-medium text-slate-400">Add profile</span>
            </button>
          </li>
        )}
      </ul>
      {!kidsLocked && <button type="button" onClick={() => setManage((m) => !m)} className="mt-12 rounded-md border border-white/20 px-6 py-2.5 text-sm font-semibold text-slate-200 hover:border-white/50 hover:text-white">
        {manage ? 'Done' : 'Manage Profiles'}
      </button>}

      <ParentalGate open={!!gateFor} onClose={() => setGateFor(null)} onSuccess={() => { const p = gateFor; setGateFor(null); enter(p); }} />

      <Modal open={!!editing} onClose={closeForm} title="Profile" size="max-w-lg">
        {editing && <ProfileForm initial={editing === 'new' ? null : editing} onSaved={saved} onCancel={closeForm} />}
      </Modal>

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete profile" size="max-w-sm">
        {deleting && (
          <div className="p-6 text-left">
            <h2 className="font-display text-lg font-bold text-white">Delete "{deleting.name}"?</h2>
            <p className="mt-2 text-sm text-slate-400">This profile's watch history and settings will be removed permanently.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleting(null)} className="rounded-md px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button>
              <button type="button" onClick={confirmDelete} className="rounded-md bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600">Delete</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
