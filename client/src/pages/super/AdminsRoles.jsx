import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldOff, Trash2, UserPlus, Copy } from 'lucide-react';
import Modal from '../../components/Modal';
import { FormAlert } from '../../components/form/Fields';
import { Badge, Button, Card, Field, PageHeader, Table, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';
import { errorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const sup = adminApi.sup;

function useRoles() {
  const [roles, setRoles] = useState(null);
  const load = useCallback(() => sup.get('roles').then((d) => setRoles(d.items)).catch(() => setRoles([])), []);
  useEffect(() => { load(); }, [load]);
  return [roles, load];
}

// ---------------------------------------------------------------- Admin Management
export function AdminsPage() {
  const [admins, setAdmins] = useState(null);
  const [roles] = useRoles();
  const [form, setForm] = useState(null); // create / edit
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const run = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const load = useCallback(() => sup.get('admins').then((d) => setAdmins(d.items)).catch(() => setAdmins([])), []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (form.id) {
        await sup.patch(`admins/${form.id}`, { roleId: form.roleId, notes: form.notes });
        toast.success('Admin updated');
      } else {
        const r = await sup.post('admins', { email: form.email, name: form.name || undefined, roleId: form.roleId, notes: form.notes || undefined });
        toast.success(r.message);
        if (r.data.tempPassword) setCreated(r.data);
      }
      setForm(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(a, mode) {
    const ok = await confirm(mode === 'delete'
      ? { title: `Delete the account ${a.email}?`, message: 'The account will be deleted permanently along with its admin access.' }
      : { title: `Remove admin access for ${a.name}?`, message: 'The account becomes a normal user and is logged out on all devices.' });
    if (!ok) return;
    if (await run(() => sup.del(`admins/${a.id}`, { mode }), mode === 'delete' ? 'Account deleted' : 'Admin access removed')) load();
  }

  const columns = [
    { key: 'name', label: 'Admin', render: (a) => <><p className="font-semibold text-white">{a.name}</p><p className="text-xs text-slate-500">{a.email}</p></> },
    { key: 'role', label: 'Role', render: (a) => (a.role === 'superadmin' ? <Badge value="superadmin" label="Super Admin" /> : a.adminRole ? <Badge value="admin" label={a.adminRole.name} /> : <Badge value="failed" label="No role" />) },
    { key: 'perms', label: 'Modules', render: (a) => <span className="text-xs text-slate-400">{a.role === 'superadmin' ? 'Everything' : a.adminRole?.permissions.map((p) => p.split(':')[0]).filter((v, i, arr) => arr.indexOf(v) === i).join(', ')}</span> },
    { key: 'status', label: 'Status', render: (a) => <Badge value={a.status} /> },
    { key: 'last', label: 'Last login', render: (a) => <span className="text-xs text-slate-400">{formatDate(a.lastLoginAt)}</span> },
    { key: 'actions', label: '', className: 'text-right', render: (a) => a.role !== 'superadmin' && (
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" title="Change role" onClick={() => { setError(''); setForm({ id: a.id, email: a.email, roleId: a.adminRole?.id ?? '', notes: a.notes }); }}><Pencil size={14} /></Button>
        <Button variant="ghost" size="sm" title="Remove admin access" onClick={() => remove(a, 'demote')}><ShieldOff size={14} className="text-amber-300" /></Button>
        <Button variant="ghost" size="sm" title="Account delete" onClick={() => remove(a, 'delete')}><Trash2 size={14} className="text-red-300" /></Button>
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Admin Management" subtitle="Create admins, assign roles, remove access"
        actions={<Button onClick={() => { setError(''); setForm({ email: '', name: '', roleId: roles?.[0]?._id ?? '', notes: '' }); }}><UserPlus size={16} /> Add admin</Button>} />
      <Card><Table columns={columns} rows={admins} rowKey={(a) => a.id} /></Card>

      <Modal open={!!form} onClose={() => setForm(null)} title="Admin" size="max-w-lg">
        {form && (
          <form onSubmit={save} className="space-y-4 p-6">
            <h2 className="font-display text-xl font-bold text-white">{form.id ? `Edit: ${form.email}` : 'New admin'}</h2>
            <FormAlert>{error}</FormAlert>
            {!form.id && (
              <>
                <Field label="Email *" hint="An existing user is made an admin; otherwise a new account is created">
                  <input type="email" required className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </Field>
                <Field label="Name" hint="Only required for a new account"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              </>
            )}
            <Field label="Role *">
              <select required className={inputClass} value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
                <option value="" disabled>Choose a role</option>
                {roles?.map((r) => <option key={r._id} value={r._id}>{r.name} ({r.permissions.length} permissions)</option>)}
              </select>
            </Field>
            {roles && form.roleId && <p className="text-xs text-slate-400">{roles.find((r) => r._id === form.roleId)?.description}</p>}
            <Field label="Notes"><input className={inputClass} value={form.notes} maxLength={300} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!created} onClose={() => setCreated(null)} title="Temporary password" size="max-w-md">
        {created && (
          <div className="space-y-4 p-6">
            <h2 className="font-display text-lg font-bold text-white">Admin account created</h2>
            <p className="text-sm text-slate-300">This password is shown only once. Share it with {created.email} securely. They should change it on the Account page after the first login.</p>
            <div className="flex items-center gap-2 rounded-md bg-ink-800 p-3 font-mono text-sm text-amber-200">
              <span className="flex-1 break-all">{created.tempPassword}</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard?.writeText(created.tempPassword); toast.success('Copied'); }}><Copy size={14} /></Button>
            </div>
            <div className="flex justify-end"><Button onClick={() => setCreated(null)}>Done</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- Roles & Permissions
export function RolesPage() {
  const [roles, load] = useRoles();
  const [perms, setPerms] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = useAction();
  const confirm = useConfirm();

  useEffect(() => { sup.get('permissions').then((d) => setPerms(d.items)); }, []);
  const modules = useMemo(() => [...new Set(perms.map((p) => p.module))], [perms]);

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { name: form.name, description: form.description, permissions: form.permissions };
      if (form._id) await sup.put(`roles/${form._id}`, body);
      else await sup.post('roles', body);
      setForm(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  async function remove(r) {
    if (!(await confirm({ title: `Delete the role "${r.name}"?` }))) return;
    if (await run(() => sup.del(`roles/${r._id}`), 'Role deleted')) load();
  }
  const toggle = (key) => setForm((f) => ({ ...f, permissions: f.permissions.includes(key) ? f.permissions.filter((k) => k !== key) : [...f.permissions, key] }));

  return (
    <>
      <PageHeader title="Roles & Permissions" subtitle="Every admin gets one role; the role decides which modules they can open"
        actions={<Button onClick={() => { setError(''); setForm({ name: '', description: '', permissions: ['dashboard:view'] }); }}><Plus size={16} /> New role</Button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles?.map((r) => (
          <Card key={r._id} className="flex flex-col p-4">
            <div className="flex items-start gap-2">
              <KeyRound size={18} className="mt-0.5 text-purple-300" />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-white">{r.name} {r.isSystem && <span className="ml-1 text-xs text-slate-500">default</span>}</h2>
                <p className="text-xs text-slate-400">{r.description || '-'}</p>
              </div>
              <span className="text-xs text-slate-500">{r.admins} admin</span>
            </div>
            <div className="mt-3 flex flex-1 flex-wrap content-start gap-1">
              {r.permissions.map((p) => <span key={p} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">{p}</span>)}
            </div>
            <div className="mt-3 flex justify-end gap-1">
              <Button size="sm" variant="ghost" onClick={() => { setError(''); setForm({ ...r }); }}><Pencil size={14} /> Edit</Button>
              {!r.isSystem && <Button size="sm" variant="ghost" onClick={() => remove(r)}><Trash2 size={14} className="text-red-300" /></Button>}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title="Role" size="max-w-2xl">
        {form && (
          <form onSubmit={save} className="space-y-4 p-6">
            <h2 className="font-display text-xl font-bold text-white">{form._id ? `Edit: ${form.name}` : 'New role'}</h2>
            <FormAlert>{error}</FormAlert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name *"><input required className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Description"><input className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            </div>
            <div className="space-y-3">
              {modules.map((m) => (
                <fieldset key={m} className="rounded-lg border border-white/10 p-3">
                  <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{m}</legend>
                  {perms.filter((p) => p.module === m).map((p) => (
                    <label key={p.key} className="flex cursor-pointer items-center gap-3 py-1 text-sm text-slate-200">
                      <input type="checkbox" className="h-4 w-4 accent-purple-500" checked={form.permissions.includes(p.key)} onChange={() => toggle(p.key)} />
                      <span className="flex-1">{p.label}</span>
                      <code className="text-[11px] text-slate-500">{p.key}</code>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy} disabled={!form.permissions.length}>Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
