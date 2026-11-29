import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Pencil, Plus, Search, Trash2, ExternalLink } from 'lucide-react';
import { Badge, Button, Card, PageHeader, Pagination, Table, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi } from '../../services/adminApi';
import { useAuth } from '../../context/AuthContext';

export const TYPE_INFO = {
  movie: { title: 'Movies', single: 'Movie', path: 'movies' },
  tv: { title: 'TV Serials', single: 'TV Serial', path: 'tv-shows' },
  'web-series': { title: 'Web Series', single: 'Web Series', path: 'web-series' },
};

export default function TitlesList({ type }) {
  const info = TYPE_INFO[type];
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const run = useAction();
  const confirm = useConfirm();
  const { can } = useAuth();
  const canPublish = can('content:publish');
  const canManage = can('content:manage');

  const load = useCallback(() => {
    adminApi.listTitles(type, { page, q: q || undefined, status: status || undefined }).then(setResult).catch(() => setResult({ items: [], total: 0, page: 1, pages: 1 }));
  }, [type, page, q, status]);

  useEffect(() => {
    const t = setTimeout(load, 250); // debounce search typing
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => setPage(1), [type, q, status]);

  async function togglePublish(t) {
    const next = t.status === 'published' ? 'draft' : 'published';
    const msg = next === 'draft' ? 'Unpublished' : canPublish ? 'Published' : 'Sent for approval';
    if (await run(() => adminApi.updateTitle(type, t._id, { status: next }), msg)) load();
  }
  async function remove(t) {
    const extra = type === 'movie' ? '' : ' All seasons and episodes will also be deleted.';
    if (!(await confirm({ title: `Delete "${t.title}"?`, message: `This cannot be undone.${extra}` }))) return;
    if (await run(() => adminApi.deleteTitle(type, t._id), 'Deleted')) load();
  }

  const columns = [
    { key: 'title', label: 'Title', render: (t) => (
      <div>
        <p className="font-semibold text-white">{t.title}</p>
        <p className="text-xs text-slate-500">{t.id} · {t.year} · {t.age}{type !== 'movie' ? ` · ${t.seasonsCount ?? 0}S / ${t.episodesCount ?? 0}E` : ''}</p>
      </div>
    ) },
    { key: 'status', label: 'Status', render: (t) => <Badge value={t.status} /> },
    { key: 'genres', label: 'Genres', mobile: false, render: (t) => <span className="text-xs text-slate-400">{t.genres.join(', ')}</span> },
    { key: 'video', label: 'Video', mobile: false, render: (t) => (type === 'movie' ? <span className="text-xs text-slate-400">{t.videoKey ?? '-'}</span> : <span className="text-xs text-slate-500">episodes me</span>) },
    { key: 'views', label: 'Views', mobile: false, className: 'tabular-nums', render: (t) => t.views ?? 0 },
    { key: 'actions', label: '', className: 'text-right', render: (t) => (
      <div className="flex justify-end gap-1">
        {canManage && t.status !== 'pending' && <Button variant="ghost" size="sm" onClick={() => togglePublish(t)} title={t.status === 'published' ? 'Unpublish' : canPublish ? 'Publish' : 'Send for approval'}>
          {t.status === 'published' ? <EyeOff size={14} /> : <Eye size={14} />}
        </Button>}
        {t.status === 'published' && <Link to={`/title/${t.id}`} target="_blank" className="rounded-md p-1.5 text-slate-300 hover:bg-white/10" title="View on site"><ExternalLink size={14} /></Link>}
        <Link to={`/admin/${info.path}/${t._id}`} className="rounded-md p-1.5 text-slate-300 hover:bg-white/10" title="Edit"><Pencil size={14} /></Link>
        {canManage && <Button variant="ghost" size="sm" onClick={() => remove(t)} title="Delete"><Trash2 size={14} className="text-red-300" /></Button>}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader
        title={info.title}
        subtitle={`${result?.total ?? 0} titles (including drafts)`}
        actions={canManage && <Link to={`/admin/${info.path}/new`}><Button><Plus size={16} /> Add {info.single}</Button></Link>}
      />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-white/5 p-4">
          <div className="relative min-w-60 flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input className={`${inputClass} pl-9`} placeholder="Title search karein…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          </div>
          <select className={`${inputClass} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="pending">Pending approval</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <Table columns={columns} rows={result?.items} rowKey={(t) => t._id} empty="No titles found" />
        <Pagination page={result?.page} pages={result?.pages} onPage={setPage} />
      </Card>
    </>
  );
}
