import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Eye, Search, Trash2, ShieldCheck } from 'lucide-react';
import Modal from '../../components/Modal';
import Avatar from '../../components/Avatar';
import { Badge, Button, Card, Field, PageHeader, Pagination, Table, Toggle, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';
import { mediaUrl } from '../../utils/media';
import { useAuth } from '../../context/AuthContext';

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function UserDetail({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const [d, setD] = useState(null);
  const [name, setName] = useState('');
  const [verified, setVerified] = useState(false);
  const run = useAction();
  const confirm = useConfirm();

  const load = useCallback(() => adminApi.user(id).then((x) => {
    setD(x);
    setName(x.user.name);
    setVerified(x.user.isEmailVerified);
  }), [id]);
  useEffect(() => { load(); }, [load]);

  if (!d) return <p className="p-6 text-slate-500">Loading…</p>;
  const u = d.user;
  const manageable = u.id !== me.id && u.role !== 'superadmin' && (u.role !== 'admin' || me.role === 'superadmin');

  async function save() {
    if (await run(() => adminApi.updateUser(u.id, { name, isEmailVerified: verified }), 'User updated')) { load(); onChanged(); }
  }
  async function toggleBlock() {
    const blocking = u.status !== 'blocked';
    if (blocking && !(await confirm({ title: `Block ${u.name}?`, message: 'They will be logged out on all devices right away and will not be able to log in.' }))) return;
    if (await run(() => adminApi.blockUser(u.id, blocking), blocking ? 'User blocked' : 'User unblocked')) { load(); onChanged(); }
  }
  async function remove() {
    if (!(await confirm({ title: `Delete ${u.email}?`, message: 'Profiles, watch history, sessions and reviews will be deleted permanently.' }))) return;
    if (await run(() => adminApi.deleteUser(u.id), 'User deleted')) { onChanged(); onClose(); }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Avatar name={u.name} src={mediaUrl(u.avatar)} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate font-display text-xl font-bold text-white">{u.name}</h2>
          <p className="truncate text-sm text-slate-400">{u.email}</p>
          <div className="mt-1 flex flex-wrap gap-1.5"><Badge value={u.role} /><Badge value={u.status} />{u.isEmailVerified && <Badge value="active" label="verified" />}</div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-xs text-slate-500">Joined</dt><dd className="text-slate-200">{formatDate(u.createdAt)}</dd></div>
        <div><dt className="text-xs text-slate-500">Last login</dt><dd className="text-slate-200">{formatDate(u.lastLoginAt)}</dd></div>
        <div><dt className="text-xs text-slate-500">Active sessions</dt><dd className="text-slate-200">{d.sessions.length}</dd></div>
        <div><dt className="text-xs text-slate-500">Reports bheje</dt><dd className="text-slate-200">{d.reportsCount}</dd></div>
      </dl>

      {manageable && (
        <section className="space-y-3 rounded-lg border border-white/10 p-4">
          <h3 className="text-sm font-semibold text-white">Edit</h3>
          <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Toggle checked={verified} onChange={setVerified} label="Email verified" />
          <div className="flex flex-wrap gap-2">
            <Button onClick={save}>Save</Button>
            <Button variant={u.status === 'blocked' ? 'secondary' : 'danger'} onClick={toggleBlock}>
              {u.status === 'blocked' ? <><CheckCircle2 size={14} /> Unblock</> : <><Ban size={14} /> Block</>}
            </Button>
            <Button variant="danger" onClick={remove}><Trash2 size={14} /> Delete</Button>
          </div>
        </section>
      )}
      {!manageable && <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} /> {u.id === me.id ? 'This is your own account.' : 'Only a Super Admin can manage this account.'}</p>}

      <section>
        <h3 className="mb-2 text-sm font-semibold text-white">Profiles</h3>
        <div className="flex flex-wrap gap-2">{d.profiles.map((p) => <span key={p.id} className="rounded-full bg-white/5 px-3 py-1 text-xs text-slate-300">{p.name} · {p.type}{p.type === 'kids' ? ` ${p.kidsAgeLimit}+` : ''}</span>)}</div>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-white">Recent watch activity</h3>
        {d.history.length ? (
          <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
            {d.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-3 rounded bg-white/[0.03] px-3 py-1.5 text-slate-300">
                <span className="truncate">{h.contentId}{h.season ? ` S${h.season}E${h.episode}` : ''} · {h.profile}</span>
                <span className="shrink-0 text-slate-500">{h.completed ? 'complete' : `${fmtTime(h.position)}/${fmtTime(h.duration)}`} · {formatDate(h.lastWatchedAt)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-slate-500">Nothing watched.</p>}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-white">Devices</h3>
        {d.sessions.length ? d.sessions.slice(0, 5).map((s, i) => <p key={i} className="truncate text-xs text-slate-400">{s.userAgent || 'Unknown'} · {s.ip} · {formatDate(s.lastUsed)}</p>) : <p className="text-xs text-slate-500">No active sessions.</p>}
      </section>
      {d.reviews.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-white">Reviews</h3>
          {d.reviews.map((r) => <p key={r.id} className="text-xs text-slate-400">{'★'.repeat(r.rating)} {r.contentTitle}: {r.text || '-'} <Badge value={r.status} /></p>)}
        </section>
      )}
    </div>
  );
}

export default function UsersAdmin() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(() => {
    adminApi.users({ search: search || undefined, role: role || undefined, status: status || undefined, page }).then(setResult).catch(() => setResult({ items: [] }));
  }, [search, role, status, page]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => setPage(1), [search, role, status]);

  const columns = [
    { key: 'name', label: 'User', render: (u) => (
      <div className="flex items-center gap-3">
        <Avatar name={u.name} src={mediaUrl(u.avatar)} size="sm" />
        <div className="min-w-0"><p className="truncate font-semibold text-white">{u.name}</p><p className="truncate text-xs text-slate-500">{u.email}</p></div>
      </div>
    ) },
    { key: 'role', label: 'Role', render: (u) => <Badge value={u.role} /> },
    { key: 'status', label: 'Status', render: (u) => <Badge value={u.status} /> },
    { key: 'verified', label: 'Email', mobile: false, render: (u) => (u.isEmailVerified ? <span className="text-xs text-emerald-300">verified</span> : <span className="text-xs text-amber-300">pending</span>) },
    { key: 'lastLoginAt', label: 'Last login', mobile: false, render: (u) => <span className="text-xs text-slate-400">{formatDate(u.lastLoginAt)}</span> },
    { key: 'actions', label: '', className: 'text-right', render: (u) => <Button variant="ghost" size="sm" onClick={() => setOpenId(u.id)}><Eye size={14} /> View</Button> },
  ];

  return (
    <>
      <PageHeader title="Users" subtitle={`${result?.total ?? 0} users`} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-white/5 p-4">
          <div className="relative min-w-60 flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className={`${inputClass} pl-9`} placeholder="Name or email…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
          </div>
          <select className={`${inputClass} w-auto`} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
            <option value="">All roles</option><option value="user">User</option><option value="admin">Admin</option><option value="superadmin">Super Admin</option>
          </select>
          <select className={`${inputClass} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All statuses</option><option value="active">Active</option><option value="blocked">Blocked</option>
          </select>
        </div>
        <Table columns={columns} rows={result?.items} rowKey={(u) => u.id} />
        <Pagination page={result?.page} pages={result?.pages} onPage={setPage} />
      </Card>
      <Modal open={!!openId} onClose={() => setOpenId(null)} title="User" size="max-w-xl">
        {openId && <UserDetail id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
      </Modal>
    </>
  );
}
