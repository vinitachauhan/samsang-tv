import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Search, Trash2, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import Modal from '../../components/Modal';
import { Badge, Button, Card, Field, PageHeader, Pagination, Table, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';

// ---------------------------------------------------------------- Reviews & comments
export function ReviewsAdmin() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const run = useAction();
  const confirm = useConfirm();

  const load = useCallback(() => {
    adminApi.adminList('reviews', { status: status || undefined, search: search || undefined, page }).then(setResult).catch(() => setResult({ items: [] }));
  }, [status, search, page]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => setPage(1), [status, search]);

  async function toggle(r) {
    const next = r.status === 'visible' ? 'hidden' : 'visible';
    if (await run(() => adminApi.adminPatch('reviews', r._id, { status: next }), next === 'hidden' ? 'Review hidden' : 'Review visible again')) load();
  }
  async function remove(r) {
    if (!(await confirm({ title: 'Delete this review?' }))) return;
    if (await run(() => adminApi.adminRemove('reviews', r._id), 'Review deleted')) load();
  }

  const columns = [
    { key: 'review', label: 'Review', render: (r) => (
      <div className="max-w-lg">
        <p className="text-amber-300">{'★'.repeat(r.rating)}<span className="text-slate-600">{'★'.repeat(5 - r.rating)}</span></p>
        <p className="text-sm text-slate-200">{r.text || <span className="text-slate-500">(rating only)</span>}</p>
      </div>
    ) },
    { key: 'title', label: 'Title', render: (r) => <Link to={`/title/${r.contentId}`} target="_blank" className="text-sm text-brand-300 hover:underline">{r.contentTitle}</Link> },
    { key: 'user', label: 'User', render: (r) => <span className="text-xs text-slate-400">{r.user?.name ?? 'Deleted'}<br />{r.user?.email}</span> },
    { key: 'status', label: 'Status', render: (r) => <Badge value={r.status} /> },
    { key: 'date', label: 'Date', render: (r) => <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span> },
    { key: 'actions', label: '', className: 'text-right', render: (r) => (
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={() => toggle(r)} title={r.status === 'visible' ? 'Hide' : 'Show'}>{r.status === 'visible' ? <EyeOff size={14} /> : <Eye size={14} />}</Button>
        <Button variant="ghost" size="sm" onClick={() => remove(r)} title="Delete"><Trash2 size={14} className="text-red-300" /></Button>
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Reviews & Comments" subtitle="Hide or delete wrong or abusive reviews" />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-white/5 p-4">
          <div className="relative min-w-60 flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className={`${inputClass} pl-9`} placeholder="Search title or text…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search reviews" />
          </div>
          <select className={`${inputClass} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All</option><option value="visible">Visible</option><option value="hidden">Hidden</option>
          </select>
        </div>
        <Table columns={columns} rows={result?.items} empty="No reviews" />
        <Pagination page={result?.page} pages={result?.pages} onPage={setPage} />
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- Content reports
const REASONS = { copyright: 'Copyright', inappropriate: 'Inappropriate', 'wrong-info': 'Wrong information', playback: 'Video does not play', subtitles: 'Subtitles', other: 'Other' };

export function ReportsAdmin() {
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [resolving, setResolving] = useState(null); // { report, status }
  const [note, setNote] = useState('');
  const run = useAction();

  const load = useCallback(() => {
    adminApi.adminList('reports', { status: status || undefined, page }).then(setResult).catch(() => setResult({ items: [] }));
  }, [status, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => setPage(1), [status]);

  async function apply() {
    const { report, status: next } = resolving;
    if (await run(() => adminApi.adminPatch('reports', report._id, { status: next, resolutionNote: note }), 'Report updated')) {
      setResolving(null);
      load();
    }
  }
  const open = (report, next) => {
    setNote(report.resolutionNote ?? '');
    setResolving({ report, status: next });
  };

  const columns = [
    { key: 'reason', label: 'Reason', render: (r) => <><p className="font-semibold text-white">{REASONS[r.reason]}</p><p className="max-w-sm text-xs text-slate-400">{r.details || '-'}</p></> },
    { key: 'title', label: 'Title', render: (r) => <Link to={`/title/${r.contentId}`} target="_blank" className="text-sm text-brand-300 hover:underline">{r.contentTitle}{r.episode ? ` · ${r.episode}` : ''}</Link> },
    { key: 'by', label: 'By', render: (r) => <span className="text-xs text-slate-400">{r.user ? r.user.email : 'Guest'}<br />{formatDate(r.createdAt)}</span> },
    { key: 'status', label: 'Status', render: (r) => (
      <div><Badge value={r.status} />{r.resolutionNote && <p className="mt-1 max-w-xs text-xs text-slate-500">{r.resolutionNote}{r.resolvedBy ? ` - ${r.resolvedBy.name}` : ''}</p>}</div>
    ) },
    { key: 'actions', label: '', className: 'text-right', render: (r) => (
      <div className="flex justify-end gap-1">
        {r.status === 'open' ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => open(r, 'resolved')}><CheckCircle2 size={14} /> Resolve</Button>
            <Button variant="ghost" size="sm" onClick={() => open(r, 'dismissed')}><XCircle size={14} /> Dismiss</Button>
          </>
        ) : <Button variant="ghost" size="sm" onClick={() => open(r, 'open')}><RotateCcw size={14} /> Reopen</Button>}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Content Reports" subtitle={`${result?.open ?? 0} open reports`} />
      <Card>
        <div className="flex gap-2 border-b border-white/5 p-4" role="tablist">
          {[['open', 'Open'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed'], ['', 'All']].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={status === k} onClick={() => setStatus(k)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${status === k ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{l}</button>
          ))}
        </div>
        <Table columns={columns} rows={result?.items} empty="No reports" />
        <Pagination page={result?.page} pages={result?.pages} onPage={setPage} />
      </Card>
      <Modal open={!!resolving} onClose={() => setResolving(null)} title="Report" size="max-w-md">
        {resolving && (
          <div className="space-y-4 p-6">
            <h2 className="font-display text-lg font-bold text-white">
              {resolving.status === 'resolved' ? 'Resolve' : resolving.status === 'dismissed' ? 'Dismiss' : 'Reopen'}: {resolving.report.contentTitle}
            </h2>
            <Field label="Note (what was done)"><textarea className={`${inputClass} min-h-20`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setResolving(null)}>Cancel</Button>
              <Button onClick={apply}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
