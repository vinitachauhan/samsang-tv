import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Database, Download, HardDrive, RefreshCw, Trash2, Users, Shield, CheckSquare, ScrollText, Cpu, MemoryStick, Server, Film } from 'lucide-react';
import { Badge, Button, Card, Field, PageHeader, Pagination, Table, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatBytes, formatDate } from '../../services/adminApi';
import { useToast } from '../../context/ToastContext';

const sup = adminApi.sup;

function saveBlob(res, fallback) {
  const name = /filename="([^"]+)"/.exec(res.headers['content-disposition'] ?? '')?.[1] ?? fallback;
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Tile({ icon: Icon, label, value, sub, to, tone = 'purple' }) {
  const body = (
    <Card className="h-full p-4 transition hover:border-purple-500/40">
      <div className="flex items-center gap-3">
        <span className={`rounded-lg p-2 ${tone === 'green' ? 'bg-emerald-500/15 text-emerald-300' : tone === 'amber' ? 'bg-amber-500/15 text-amber-300' : 'bg-purple-500/15 text-purple-300'}`}><Icon size={20} /></span>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      </div>
      <p className="mt-3 font-display text-2xl font-bold text-white">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

const fmtUptime = (s) => `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m`;

// ---------------------------------------------------------------- Main dashboard
export function SuperDashboard() {
  const [d, setD] = useState(null);
  useEffect(() => {
    Promise.all([adminApi.stats(), sup.get('health'), sup.get('admins'), adminApi.approvals(), sup.get('audit', { limit: 8 })])
      .then(([stats, health, admins, approvals, audit]) => setD({ stats, health, admins: admins.items, approvals, audit: audit.items }))
      .catch(() => setD(false));
  }, []);
  if (d === false) return <p className="text-red-300">Could not load the dashboard.</p>;
  if (!d) return <p className="text-slate-500">Loading…</p>;
  const { stats: s, health: h } = d;
  return (
    <>
      <PageHeader title="Super Admin Dashboard" subtitle="Whole-system overview" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Server} tone={h.status === 'healthy' ? 'green' : 'amber'} label="System" value={h.status === 'healthy' ? 'Healthy' : 'Degraded'} sub={`Uptime ${fmtUptime(h.uptimeSec)} · DB ${h.database.pingMs}ms`} to="/super-admin/health" />
        <Tile icon={Users} label="Users" value={s.users.total.toLocaleString('en-IN')} sub={`${s.users.active30d} active (30 days) · ${s.users.blocked} blocked`} to="/super-admin/users" />
        <Tile icon={Shield} label="Admins" value={d.admins.length} sub={`${d.admins.filter((a) => a.role === 'superadmin').length} super admin`} to="/super-admin/admins" />
        <Tile icon={CheckSquare} tone={d.approvals.length ? 'amber' : 'purple'} label="Pending approvals" value={d.approvals.length} to="/super-admin/approvals" />
        <Tile icon={Film} label="Content" value={s.content.movies + s.content.serials + s.content.webSeries} sub={`${s.content.episodes} episodes · ${s.content.drafts} drafts`} />
        <Tile icon={Activity} label="Views" value={s.views.total.toLocaleString('en-IN')} to="/super-admin/analytics" />
        <Tile icon={HardDrive} label="Storage" value={formatBytes(s.storage.videosBytes + s.storage.uploadsBytes)} sub={`${s.storage.videoCount} videos`} to="/super-admin/storage" />
        <Tile icon={Database} label="Database" value={formatBytes(h.database.stats?.dataSize ?? 0)} sub={`${h.database.stats?.objects ?? 0} documents · ${h.database.mode}`} to="/super-admin/backups" />
      </div>
      {h.maintenanceMode && <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">Maintenance mode is on. <Link to="/super-admin/settings/site" className="underline">Settings</Link></p>}
      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
          <h2 className="font-semibold text-white">Recent activity</h2>
          <Link to="/super-admin/activity" className="text-sm text-purple-300">See all</Link>
        </div>
        <ul className="divide-y divide-white/5">
          {d.audit.map((a) => (
            <li key={a._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
              <code className="text-xs text-purple-300">{a.action}</code>
              <span className="text-slate-300">{a.actorEmail ?? '-'}</span>
              {a.summary && <span className="truncate text-xs text-slate-500">{a.summary}</span>}
              <span className="ml-auto text-xs text-slate-500">{formatDate(a.createdAt)}</span>
            </li>
          ))}
          {!d.audit.length && <li className="px-4 py-6 text-center text-sm text-slate-500">No activity yet</li>}
        </ul>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- Storage
export function StoragePage() {
  const [d, setD] = useState(null);
  const run = useAction();
  const toast = useToast();
  const confirm = useConfirm();
  const load = useCallback(() => sup.get('storage').then(setD), []);
  useEffect(() => { load(); }, [load]);
  async function cleanup() {
    if (!(await confirm({ title: 'Run storage cleanup?', message: 'Video folders without a record and temp upload files older than 24 hours will be deleted.', confirmLabel: 'Cleanup' }))) return;
    const r = await run(() => sup.post('storage/cleanup'));
    if (r) { toast.success(`${r.message} · ${formatBytes(r.data.freedBytes)} free hua`); load(); }
  }
  if (!d) return <p className="text-slate-500">Loading…</p>;
  return (
    <>
      <PageHeader title="Storage Management" subtitle={`Driver: ${d.driver === 's3' ? 'S3 / Cloudflare R2' : 'Local disk (server/media-store)'}`}
        actions={<Button variant="secondary" onClick={cleanup}><Trash2 size={16} /> Cleanup</Button>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile icon={Film} label="Videos" value={formatBytes(d.totals.videos)} sub={`${d.videos.length} videos`} />
        <Tile icon={HardDrive} label="Images" value={formatBytes(d.totals.uploads)} sub={Object.entries(d.uploadFolders).map(([k, v]) => `${k.split('/').pop()}: ${formatBytes(v)}`).join(' · ')} />
        <Tile icon={RefreshCw} label="Temp uploads" value={formatBytes(d.totals.tempUploads)} />
        <Tile icon={Database} label="Backups" value={formatBytes(d.totals.backups)} to="/super-admin/backups" />
      </div>
      {d.orphanFolders.length > 0 && <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">{d.orphanFolders.length} orphan folders ({formatBytes(d.orphanFolders.reduce((n, o) => n + o.bytes, 0))}) - Cleanup can remove them.</p>}
      <Card className="mt-6">
        <h2 className="border-b border-white/5 px-4 py-3 font-semibold text-white">Videos (by size)</h2>
        <Table rowKey={(v) => v.key} rows={d.videos} columns={[
          { key: 'title', label: 'Video', render: (v) => <><p className="font-semibold text-white">{v.title}</p><p className="text-xs text-slate-500">{v.key}</p></> },
          { key: 'status', label: 'Status', render: (v) => <Badge value={v.status} /> },
          { key: 'storage', label: 'Storage' },
          { key: 'bytes', label: 'Size', className: 'tabular-nums', render: (v) => formatBytes(v.bytes) },
          { key: 'updatedAt', label: 'Updated', render: (v) => <span className="text-xs text-slate-400">{formatDate(v.updatedAt)}</span> },
        ]} />
        <p className="border-t border-white/5 px-4 py-3 text-xs text-slate-500">To delete a video, go to Admin → <Link to="/admin/videos" className="text-purple-300">Videos & Processing</Link>.</p>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- Backups
export function BackupsPage() {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = useAction();
  const toast = useToast();
  const confirm = useConfirm();
  const load = useCallback(() => sup.get('backups').then((d) => setItems(d.items)), []);
  useEffect(() => { load(); }, [load]);

  async function create() {
    setBusy(true);
    const r = await run(() => sup.post('backups'));
    setBusy(false);
    if (r) {
      const docs = Object.values(r.data.collections).reduce((a, b) => a + b, 0);
      toast.success(`Backup created: ${docs} documents, ${formatBytes(r.data.bytes)}`);
      load();
    }
  }
  async function download(name) {
    await run(async () => saveBlob(await sup.download(`backups/${name}/download`), name));
  }
  async function remove(name) {
    if (!(await confirm({ title: `Delete ${name}?` }))) return;
    if (await run(() => sup.del(`backups/${name}`), 'Backup deleted')) load();
  }

  return (
    <>
      <PageHeader title="Database Backup" subtitle="A gzip JSON (Extended JSON) export of the whole database. Login sessions are not included."
        actions={<Button onClick={create} loading={busy}><Database size={16} /> Back up now</Button>} />
      <Card>
        <Table rowKey={(b) => b.name} rows={items} empty="No backups yet" columns={[
          { key: 'name', label: 'File', render: (b) => <code className="text-sm text-slate-200">{b.name}</code> },
          { key: 'bytes', label: 'Size', render: (b) => formatBytes(b.bytes) },
          { key: 'createdAt', label: 'Created', render: (b) => <span className="text-xs text-slate-400">{formatDate(b.createdAt)}</span> },
          { key: 'a', label: '', className: 'text-right', render: (b) => (
            <div className="flex justify-end gap-1">
              <Button variant="ghost" size="sm" onClick={() => download(b.name)}><Download size={14} /> Download</Button>
              <Button variant="ghost" size="sm" onClick={() => remove(b.name)} aria-label="Delete"><Trash2 size={14} className="text-red-300" /></Button>
            </div>
          ) },
        ]} />
      </Card>
      <Card className="mt-6 p-5 text-sm text-slate-400">
        <h2 className="mb-2 font-semibold text-white">Production tips</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Keep automatic daily backups (snapshots) on in MongoDB Atlas; this panel is for an extra manual copy.</li>
          <li>Backup files contain user data. Download them to a safe, encrypted place and delete old files from the server.</li>
          <li>Restore: unzip the file and import each collection with <code>mongoimport --jsonArray</code> (test on a new database first).</li>
        </ul>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- Activity logs
export function ActivityPage() {
  const [filters, setFilters] = useState({ action: '', actor: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const load = useCallback(() => {
    const p = Object.fromEntries(Object.entries({ ...filters, page }).filter(([, v]) => v));
    sup.get('audit', p).then(setD).catch(() => setD({ items: [] }));
  }, [filters, page]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => setPage(1), [filters]);
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  return (
    <>
      <PageHeader title="Activity Logs" subtitle={`Every admin / super admin action and admin login · kept 180 days · ${d?.total ?? 0} entries`} />
      <Card>
        <div className="grid gap-3 border-b border-white/5 p-4 sm:grid-cols-4">
          <Field label="Action"><select className={inputClass} value={filters.action} onChange={set('action')}>
            <option value="">All</option><option value="auth">Logins</option><option value="admin.users">Users</option><option value="content">Content</option>
            <option value="admin.approvals">Approvals</option><option value="admin.videos">Videos</option><option value="admin.ads">Ads</option><option value="super">Super Admin</option>
          </select></Field>
          <Field label="Kisne (email)"><input className={inputClass} value={filters.actor} onChange={set('actor')} /></Field>
          <Field label="From"><input type="date" className={inputClass} value={filters.from} onChange={set('from')} /></Field>
          <Field label="To"><input type="date" className={inputClass} value={filters.to} onChange={set('to')} /></Field>
        </div>
        <Table rows={d?.items} empty="No activity" columns={[
          { key: 'createdAt', label: 'Kab', render: (a) => <span className="whitespace-nowrap text-xs text-slate-400">{formatDate(a.createdAt)}</span> },
          { key: 'actor', label: 'Kisne', render: (a) => <span className="text-xs">{a.actorEmail ?? '-'}<br /><span className="text-slate-500">{a.actorRole}</span></span> },
          { key: 'action', label: 'Action', render: (a) => <code className={`text-xs ${a.action.includes('failed') ? 'text-red-300' : 'text-purple-300'}`}>{a.action}</code> },
          { key: 'target', label: 'Target', render: (a) => <span className="text-xs text-slate-300">{a.resourceId ?? ''}{a.summary ? <><br /><span className="text-slate-500">{a.summary}</span></> : null}</span> },
          { key: 'ip', label: 'IP', render: (a) => <span className="text-xs text-slate-500">{a.ip}</span> },
        ]} />
        <Pagination page={d?.page} pages={d?.pages} onPage={setPage} />
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- System health
export function HealthPage() {
  const [h, setH] = useState(null);
  const load = useCallback(() => sup.get('health').then(setH).catch(() => setH(false)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);
  if (h === false) return <p className="text-red-300">Could not get health from the API.</p>;
  if (!h) return <p className="text-slate-500">Loading…</p>;
  const memPct = Math.round((1 - h.memory.systemFree / h.memory.systemTotal) * 100);
  return (
    <>
      <PageHeader title="System Health" subtitle="Har 10 second me refresh" actions={<Button variant="ghost" onClick={load}><RefreshCw size={16} /> Refresh</Button>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Server} tone={h.status === 'healthy' ? 'green' : 'amber'} label="Status" value={h.status === 'healthy' ? 'Healthy' : 'Degraded'} sub={`Uptime ${fmtUptime(h.uptimeSec)}`} />
        <Tile icon={Database} tone={h.database.status === 'connected' ? 'green' : 'amber'} label="Database" value={h.database.status} sub={`${h.database.mode} · ping ${h.database.pingMs ?? '-'} ms`} />
        <Tile icon={MemoryStick} label="Memory" value={formatBytes(h.memory.rss)} sub={`Heap ${formatBytes(h.memory.heapUsed)} · System ${memPct}% used`} />
        <Tile icon={Cpu} label="CPU" value={`${h.cpu.cores} cores`} sub={`Load ${h.cpu.loadAvg.map((n) => n.toFixed(2)).join(' / ')}`} />
        <Tile icon={HardDrive} label="Disk free" value={h.disk ? formatBytes(h.disk.free) : '-'} sub={h.disk ? `of ${formatBytes(h.disk.total)}` : ''} />
        <Tile icon={Activity} label="Video queue" value={h.videoQueue} sub="processing jobs" />
        <Tile icon={Server} label="Runtime" value={h.node} sub={h.platform} />
        <Tile icon={ScrollText} tone={h.maintenanceMode ? 'amber' : 'green'} label="Maintenance" value={h.maintenanceMode ? 'ON' : 'Off'} to="/super-admin/settings/site" />
      </div>
      {h.database.stats && (
        <Card className="mt-6">
          <h2 className="border-b border-white/5 px-4 py-3 font-semibold text-white">Database · {formatBytes(h.database.stats.dataSize)} data · {formatBytes(h.database.stats.indexSize)} indexes</h2>
          <div className="grid grid-cols-2 gap-x-6 p-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {h.database.collections.map((c) => (
              <div key={c.name} className="flex justify-between border-b border-white/5 py-1.5"><span className="text-slate-400">{c.name}</span><span className="tabular-nums text-slate-200">{c.count}</span></div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Analytics & reports
export function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const run = useAction();
  useEffect(() => { setD(null); sup.get('analytics', { days }).then(setD); }, [days]);
  const exportCsv = (type) => run(async () => saveBlob(await sup.download(`analytics/export?type=${type}`), `${type}.csv`), 'Downloading CSV');
  const maxSign = Math.max(1, ...(d?.signupsByDay ?? []).map((s) => s.signups));
  return (
    <>
      <PageHeader title="Analytics & Reports" subtitle="Content performance and user trends"
        actions={(
          <>
            <select className={`${inputClass} w-auto`} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Range">
              <option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option>
            </select>
            <Button variant="secondary" onClick={() => exportCsv('users')}><Download size={16} /> Users CSV</Button>
            <Button variant="secondary" onClick={() => exportCsv('content')}><Download size={16} /> Content CSV</Button>
          </>
        )} />
      {!d ? <p className="text-slate-500">Loading…</p> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-white">Most viewed</h2>
            <ol className="space-y-2">{d.topViews.map((t, i) => {
              const max = Math.max(1, d.topViews[0]?.views ?? 1);
              return (
                <li key={t.slug} className="text-sm">
                  <div className="flex justify-between"><span className="truncate text-slate-200">{i + 1}. {t.title}</span><span className="tabular-nums text-slate-400">{t.views}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-white/5"><div className="h-full rounded bg-purple-500" style={{ width: `${(t.views / max) * 100}%` }} /></div>
                </li>
              );
            })}</ol>
          </Card>
          <Card className="p-5">
            <h2 className="mb-1 font-semibold text-white">Watch activity ({d.days} days)</h2>
            <p className="mb-3 text-xs text-slate-500">Completion rate: {d.completionRate ?? '-'}%</p>
            <Table rowKey={(p) => p.contentId} rows={d.topPlays} empty="No plays in this range" columns={[
              { key: 'contentId', label: 'Title' }, { key: 'plays', label: 'Plays', className: 'tabular-nums' },
              { key: 'viewers', label: 'Viewers', className: 'tabular-nums' }, { key: 'completed', label: 'Complete', className: 'tabular-nums' },
            ]} />
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-white">New sign-ups ({d.days} days)</h2>
            {d.signupsByDay.length ? (
              <div className="flex h-32 items-end gap-1" role="img" aria-label="Signups per day">
                {d.signupsByDay.map((s) => <div key={s.day} title={`${s.day}: ${s.signups}`} className="flex-1 rounded-t bg-emerald-500" style={{ height: `${(s.signups / maxSign) * 100}%`, minHeight: 4 }} />)}
              </div>
            ) : <p className="text-sm text-slate-500">No sign-ups in this range</p>}
            <p className="mt-3 text-xs text-slate-500">Roles: {Object.entries(d.usersByRole).map(([k, v]) => `${k} ${v}`).join(' · ')} · Profiles: {Object.entries(d.profilesByType).map(([k, v]) => `${k} ${v}`).join(' · ')}</p>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-white">Ratings & reports</h2>
            {d.ratings.length ? d.ratings.map((r) => <p key={r.contentId} className="flex justify-between text-sm"><span className="truncate text-slate-200">{r.title}</span><span className="text-amber-300">★ {r.average} ({r.reviews})</span></p>) : <p className="text-sm text-slate-500">No reviews yet</p>}
            <div className="mt-4 border-t border-white/5 pt-3">
              {d.reportsByReason.length ? d.reportsByReason.map((r) => <p key={r.reason} className="flex justify-between text-sm"><span className="text-slate-300">{r.reason}</span><span className="text-slate-400">{r.total} ({r.open} open)</span></p>) : <p className="text-sm text-slate-500">No reports</p>}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
