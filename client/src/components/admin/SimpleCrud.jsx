import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import Modal from '../Modal';
import { FormAlert } from '../form/Fields';
import { Button, Card, ChipSelect, Field, ImageField, Table, Toggle, inputClass, useAction, useConfirm } from './ui';
import { errorMessage } from '../../services/api';
import UploadField from './UploadField';

/**
 * Config-driven list + create / edit / delete for simple resources.
 * fields: [{ name, label, type: text|textarea|number|select|toggle|chips|image|datetime, options, required, hint, show(form) }]
 * api: { list(), create(body), update(id, body), remove(id) }
 */
export default function SimpleCrud({ title, fields, columns, api, defaults = {}, toForm = (x) => x, toBody = (x) => x, canEdit = true, createLabel = 'Add new', empty, toolbar }) {
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null); // null | {} (new) | row
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const run = useAction();
  const confirm = useConfirm();

  const load = useCallback(() => {
    api.list().then(setRows).catch(() => setRows([]));
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const open = (row) => {
    setError('');
    setEditing(row ?? {});
    setForm(row ? toForm(row) : { ...defaults });
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const body = toBody(form);
      if (editing._id) await api.update(editing._id, body);
      else await api.create(body);
      setEditing(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(row) {
    if (!(await confirm({ title: `Delete "${row.name ?? row.title}"?`, message: 'This cannot be undone.' }))) return;
    if (await run(() => api.remove(row._id), 'Deleted')) load();
  }

  const actionCol = {
    key: '_actions',
    label: '',
    className: 'w-28 text-right',
    render: (r) => (
      <div className="flex justify-end gap-1">
        {canEdit && <Button variant="ghost" size="sm" onClick={() => open(r)} aria-label="Edit"><Pencil size={14} /></Button>}
        <Button variant="ghost" size="sm" onClick={() => remove(r)} aria-label="Delete"><Trash2 size={14} className="text-red-300" /></Button>
      </div>
    ),
  };

  const input = (f) => {
    const v = form[f.name];
    switch (f.type) {
      case 'textarea': return <textarea className={`${inputClass} min-h-24`} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} required={f.required} />;
      case 'number': return <input type="number" className={inputClass} value={v ?? ''} onChange={(e) => set(f.name, e.target.value === '' ? undefined : Number(e.target.value))} required={f.required} />;
      case 'select': return (
        <select className={inputClass} value={v ?? ''} onChange={(e) => set(f.name, e.target.value || undefined)} required={f.required}>
          {!f.required && <option value="">-</option>}
          {f.options.map((o) => { const [val, lbl] = Array.isArray(o) ? o : [o, o]; return <option key={val} value={val}>{lbl}</option>; })}
        </select>
      );
      case 'toggle': return <div className="pt-1"><Toggle checked={v} onChange={(c) => set(f.name, c)} label={f.toggleLabel ?? 'Yes'} /></div>;
      case 'chips': return <ChipSelect options={f.options} value={v ?? []} onChange={(x) => set(f.name, x)} />;
      case 'image': return <ImageField value={v} onChange={(x) => set(f.name, x)} kind={f.kind} />;
      case 'upload': return <UploadField value={v} onChange={(x) => set(f.name, x)} upload={f.upload} accept={f.accept} placeholder={f.placeholder} />;
      case 'datetime': return <input type="datetime-local" className={inputClass} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
      default: return <input className={inputClass} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} required={f.required} placeholder={f.placeholder} />;
    }
  };

  return (
    <>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
          <h2 className="font-semibold text-white">{title} {rows && <span className="text-sm font-normal text-slate-500">({rows.length})</span>}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {toolbar}
            <Button onClick={() => open(null)}><Plus size={16} /> {createLabel}</Button>
          </div>
        </div>
        <Table columns={[...columns, actionCol]} rows={rows} empty={empty} />
      </Card>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={title} size="max-w-2xl">
        {editing && (
          <form onSubmit={save} className="space-y-4 p-6">
            <h2 className="font-display text-xl font-bold text-white">{editing._id ? 'Edit' : createLabel}</h2>
            <FormAlert>{error}</FormAlert>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.filter((f) => !f.show || f.show(form)).map((f) => (
                <Field key={f.name} label={`${f.label}${f.required ? ' *' : ''}`} hint={f.hint} className={f.wide || ['textarea', 'chips', 'image'].includes(f.type) ? 'sm:col-span-2' : ''}>
                  {input(f)}
                </Field>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
