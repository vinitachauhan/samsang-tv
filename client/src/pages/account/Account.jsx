import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, Trash2, LogOut, CheckCircle2, MailWarning } from 'lucide-react';
import Avatar from '../../components/Avatar';
import ContentCard from '../../components/ContentCard';
import { FormAlert, LANGUAGES, PasswordField, SelectField, SubmitButton, TextField } from '../../components/form/Fields';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useWatchlist } from '../../context/WatchlistContext';
import { userApi } from '../../services/authService';
import { errorMessage } from '../../services/api';
import { getContinueWatching, getLikedTitles, getRecentlyWatched, getTitlesByIds } from '../../services/catalogService';
import { mediaUrl } from '../../utils/media';
import useProgressVersion from '../../hooks/useProgressVersion';

const MAX_AVATAR = 2 * 1024 * 1024;

function Section({ title, children, action }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-ink-900 p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold text-white">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function AvatarPicker() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Choose a JPG, PNG or WEBP image');
    if (file.size > MAX_AVATAR) return toast.error('The image must be smaller than 2 MB');
    setBusy(true);
    try {
      const d = await userApi.uploadAvatar(file);
      setUser(d.user);
      toast.success('Profile picture updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const d = await userApi.deleteAvatar();
      setUser(d.user);
      toast.info('Profile picture removed');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-5">
      <div className="relative">
        <Avatar name={user.name} src={mediaUrl(user.avatar)} size="xl" />
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          aria-label="Change profile picture"
          className="absolute bottom-0 right-0 rounded-full bg-brand-500 p-2 text-white shadow-lg hover:bg-brand-600 disabled:opacity-60"
        >
          <Camera size={16} />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
      </div>
      <div>
        <p className="text-lg font-semibold text-white">{user.name}</p>
        <p className="text-sm text-slate-400">{user.email}</p>
        <p className="mt-1 inline-flex items-center gap-1 text-xs">
          {user.isEmailVerified
            ? <><CheckCircle2 size={14} className="text-emerald-400" /> <span className="text-emerald-300">Email verified</span></>
            : <><MailWarning size={14} className="text-amber-400" /> <span className="text-amber-300">Email not verified</span></>}
        </p>
        {user.avatar && (
          <button type="button" onClick={remove} disabled={busy} className="mt-2 inline-flex items-center gap-1 text-xs text-red-300 hover:text-red-200">
            <Trash2 size={12} /> Remove picture
          </button>
        )}
      </div>
    </div>
  );
}

function DetailsForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, preferredLanguage: user.preferredLanguage });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const dirty = form.name !== user.name || form.preferredLanguage !== user.preferredLanguage;

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const d = await userApi.updateMe(form);
      setUser(d.user);
      toast.success('Details saved');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormAlert>{error}</FormAlert>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} />
        <SelectField label="Preferred language" value={form.preferredLanguage} onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })} options={LANGUAGES} />
      </div>
      <TextField label="Email" value={user.email} disabled hint="Email cannot be changed right now" />
      <SubmitButton loading={loading} disabled={!dirty}>Save changes</SubmitButton>
    </form>
  );
}

function PasswordForm() {
  const { setAccessToken } = useAuth();
  const toast = useToast();
  const empty = { currentPassword: '', newPassword: '', confirm: '' };
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setError('The new passwords do not match');
    setError('');
    setLoading(true);
    try {
      const r = await userApi.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setAccessToken(r.data.accessToken);
      setForm(empty);
      toast.success(r.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormAlert>{error}</FormAlert>
      <PasswordField label="Current password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <PasswordField label="New password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} hint="8+ characters, a letter and a number" />
        <PasswordField label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
      </div>
      <SubmitButton loading={loading} disabled={!form.currentPassword || !form.newPassword}>Change password</SubmitButton>
    </form>
  );
}

function ActivityRow({ title, items, emptyText, link }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
        {link && items.length > 0 && <Link to={link} className="text-xs text-brand-300 hover:text-brand-400">See all</Link>}
      </div>
      {items.length ? (
        <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
          {items.map((item) => <ContentCard key={item.id} item={item} className="w-48" />)}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-white/10 px-4 py-4 text-sm text-slate-500">{emptyText}</p>
      )}
    </div>
  );
}

export default function Account() {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { ids } = useWatchlist();
  const [watchlist, setWatchlist] = useState([]);
  const progressVersion = useProgressVersion();
  const [history, setHistory] = useState([]);
  const [recent, setRecent] = useState([]);
  const [liked, setLiked] = useState([]);

  useEffect(() => {
    getContinueWatching().then(setHistory).catch(() => {});
    getRecentlyWatched().then(setRecent).catch(() => {});
  }, [progressVersion]);
  useEffect(() => {
    getLikedTitles().then(setLiked).catch(() => {});
  }, []);

  useEffect(() => {
    getTitlesByIds(ids.slice(0, 10)).then(setWatchlist).catch(() => {});
  }, [ids]);

  async function logoutEverywhere() {
    await logout(true);
    toast.success('Logged out from all devices');
    navigate('/login');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold text-white">My Account</h1>
      <Section title="Profile" action={<Link to="/profiles" className="text-sm text-brand-300 hover:text-brand-400">Manage Profiles</Link>}>
        <AvatarPicker />
        <div className="mt-6 border-t border-white/5 pt-6"><DetailsForm /></div>
      </Section>
      <Section title="My Activity">
        <div className="space-y-6">
          <ActivityRow title="Continue Watching" items={history} emptyText="Nothing in progress." />
          <ActivityRow title="Recently Watched (Watch History)" items={recent} emptyText="Nothing watched yet." />
          <ActivityRow title="Watchlist" items={watchlist} emptyText="Your watchlist is empty." link="/watchlist" />
          <ActivityRow title="Liked Videos" items={liked} emptyText="Press 👍 on a title page to like it." />
        </div>
      </Section>
      <Section title="Change password"><PasswordForm /></Section>
      <Section title="Security">
        <p className="text-sm text-slate-400">If you think someone else has used your account, log out from all devices.</p>
        <button type="button" onClick={logoutEverywhere} className="mt-4 inline-flex items-center gap-2 rounded-md bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/25">
          <LogOut size={16} /> Log out from all devices
        </button>
      </Section>
    </div>
  );
}
