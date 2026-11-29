import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from 'lucide-react';
import Modal from '../Modal';
import { adminApi } from '../../services/adminApi';
import { errorMessage } from '../../services/api';
import { mediaUrl } from '../../utils/media';
import { useToast } from '../../context/ToastContext';

// ---------------------------------------------------------------- layout bits
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '' }) {
  return <section className={`rounded-xl border border-white/10 bg-ink-900 ${className}`}>{children}</section>;
}

export function Button({ variant = 'primary', size = 'md', className = '', loading, children, ...props }) {
  const styles = {
    primary: 'bg-brand-500 text-white hover:bg-brand-600',
    secondary: 'bg-white/10 text-white hover:bg-white/20',
    danger: 'bg-red-500/15 text-red-300 hover:bg-red-500/25',
    ghost: 'text-slate-300 hover:bg-white/10 hover:text-white',
  }[variant];
  const pad = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  return (
    <button type="button" disabled={loading || props.disabled} className={`inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${pad} ${styles} ${className}`} {...props}>
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

const BADGE = {
  published: 'bg-emerald-500/15 text-emerald-300', ready: 'bg-emerald-500/15 text-emerald-300', active: 'bg-emerald-500/15 text-emerald-300',
  visible: 'bg-emerald-500/15 text-emerald-300', resolved: 'bg-emerald-500/15 text-emerald-300', true: 'bg-emerald-500/15 text-emerald-300',
  draft: 'bg-slate-500/20 text-slate-300', queued: 'bg-slate-500/20 text-slate-300', dismissed: 'bg-slate-500/20 text-slate-300', false: 'bg-slate-500/20 text-slate-300',
  processing: 'bg-amber-500/15 text-amber-300', open: 'bg-amber-500/15 text-amber-300', pending: 'bg-amber-500/15 text-amber-300', hidden: 'bg-amber-500/15 text-amber-300',
  failed: 'bg-red-500/15 text-red-300', blocked: 'bg-red-500/15 text-red-300',
  admin: 'bg-brand-500/15 text-brand-300', superadmin: 'bg-purple-500/15 text-purple-300', user: 'bg-white/5 text-slate-300',
};
export function Badge({ value, label }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${BADGE[String(value)] ?? 'bg-white/5 text-slate-300'}`}>{label ?? String(value)}</span>;
}

export function Table({ columns, rows, empty = 'Nothing found', rowKey = (r) => r._id ?? r.id }) {
  if (!rows) return <p className="p-6 text-center text-sm text-slate-500"><Loader2 className="mx-auto animate-spin" /></p>;
  if (!rows.length) return <p className="p-8 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm md:min-w-[640px]">
        <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-500">
          <tr>{columns.map((c) => <th key={c.key} className={`px-4 py-3 font-semibold ${c.mobile === false ? 'hidden md:table-cell' : ''} ${c.className ?? ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="hover:bg-white/[0.02]">
              {columns.map((c) => <td key={c.key} className={`px-4 py-3 align-middle text-slate-200 ${c.mobile === false ? 'hidden md:table-cell' : ''} ${c.className ?? ''}`}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, onPage }) {
  if (!pages || pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 border-t border-white/5 px-4 py-3 text-sm text-slate-400">
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></Button>
      Page {page} / {pages}
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></Button>
    </div>
  );
}

// ---------------------------------------------------------------- confirm dialog
const ConfirmCtx = createContext(null);
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);
  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setState(opts);
  }), []);
  const close = (v) => {
    resolver.current?.(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal open={!!state} onClose={() => close(false)} title={state?.title ?? 'Confirm'} size="max-w-sm">
        {state && (
          <div className="p-6">
            <h2 className="font-display text-lg font-bold text-white">{state.title}</h2>
            {state.message && <p className="mt-2 text-sm text-slate-400">{state.message}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
              <Button variant={state.danger === false ? 'primary' : 'danger'} onClick={() => close(true)}>{state.confirmLabel ?? 'Yes, continue'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

// Runs an admin action with toast feedback. Returns the result or undefined on error.
export function useAction() {
  const toast = useToast();
  return useCallback(async (fn, success) => {
    try {
      const r = await fn();
      if (success) toast.success(success);
      return r ?? true;
    } catch (err) {
      toast.error(errorMessage(err));
      return undefined;
    }
  }, [toast]);
}

// ---------------------------------------------------------------- inputs
export const inputClass = 'w-full rounded-md border border-white/10 bg-ink-800 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:opacity-60';

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-200">
      <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

// Multi-select as toggleable chips
export function ChipSelect({ options, value = [], onChange }) {
  const set = new Set(value);
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = set.has(o);
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${on ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

// Image URL field with upload + preview
export function ImageField({ value, onChange, kind = 'poster' }) {
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const run = useAction();
  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const url = await run(() => adminApi.uploadImage(file, kind), 'Image uploaded');
    setBusy(false);
    if (typeof url === 'string') onChange(url);
  }
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-ink-800">
        {value ? <img src={mediaUrl(value)} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={22} className="text-slate-600" />}
      </div>
      <div className="flex-1 space-y-2">
        <input className={inputClass} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="https://… or upload a file" />
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}>Upload</Button>
          {value && <Button variant="ghost" size="sm" onClick={() => onChange('')}><X size={14} /> Remove</Button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
      </div>
    </div>
  );
}
