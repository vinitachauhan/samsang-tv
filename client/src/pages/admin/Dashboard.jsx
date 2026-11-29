import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserCheck, Film, Tv, Clapperboard, ListVideo, Eye, HardDrive, Flag, FileEdit } from 'lucide-react';
import { Card, PageHeader } from '../../components/admin/ui';
import { adminApi, formatBytes } from '../../services/adminApi';

function Stat({ icon: Icon, label, value, sub, to }) {
  const body = (
    <Card className="h-full p-4 transition hover:border-brand-500/40">
      <div className="flex items-center gap-3">
        <span className="rounded-lg bg-brand-500/15 p-2 text-brand-300"><Icon size={20} /></span>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums text-white">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

// Simple accessible bar chart (no chart library needed)
function Bars({ data, field, label, color }) {
  const max = Math.max(1, ...data.map((d) => d[field]));
  return (
    <div>
      <p className="mb-3 text-sm font-semibold text-slate-300">{label}</p>
      <div className="flex h-40 items-end gap-3" role="img" aria-label={`${label}: ${data.map((d) => `${d.month} ${d[field]}`).join(', ')}`}>
        {data.map((d) => (
          <div key={d.month} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs tabular-nums text-slate-300">{d[field]}</span>
            <div className={`w-full rounded-t ${color}`} style={{ height: `${Math.max(2, (d[field] / max) * 120)}px` }} />
            <span className="text-[11px] text-slate-500">{new Date(`${d.month}-01`).toLocaleString('en', { month: 'short' })}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    adminApi.stats().then(setS).catch(() => setError(true));
  }, []);

  if (error) return <p className="text-red-300">Could not load stats.</p>;
  if (!s) return <p className="text-slate-500">Loading…</p>;

  const n = (x) => x.toLocaleString('en-IN');
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Platform overview" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Total users" value={n(s.users.total)} sub={`${s.users.blocked} blocked`} to="/admin/users" />
        <Stat icon={UserCheck} label="Active users (30 days)" value={n(s.users.active30d)} sub="login or watch activity" />
        <Stat icon={Film} label="Movies" value={n(s.content.movies)} to="/admin/movies" />
        <Stat icon={Tv} label="TV Serials" value={n(s.content.serials)} to="/admin/tv-shows" />
        <Stat icon={Clapperboard} label="Web Series" value={n(s.content.webSeries)} to="/admin/web-series" />
        <Stat icon={ListVideo} label="Episodes" value={n(s.content.episodes)} />
        <Stat icon={Eye} label="Total video views" value={n(s.views.total)} sub={`Movies ${n(s.views.movies)} · Episodes ${n(s.views.episodes)}`} />
        <Stat icon={HardDrive} label="Storage" value={formatBytes(s.storage.videosBytes + s.storage.uploadsBytes)} sub={`${s.storage.videoCount} videos · ${formatBytes(s.storage.uploadsBytes)} images`} to="/admin/videos" />
        <Stat icon={FileEdit} label="Draft titles" value={n(s.content.drafts)} sub={`${n(s.content.published)} published`} />
        <Stat icon={Flag} label="Open reports" value={n(s.moderation.openReports)} sub={`${n(s.moderation.reviews)} reviews total`} to="/admin/reports" />
        <Stat icon={ListVideo} label="Processing queue" value={n(s.storage.queue)} sub={Object.entries(s.storage.byStatus).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'no videos'} to="/admin/videos" />
      </div>

      <Card className="mt-6 p-5">
        <h2 className="mb-5 font-display text-lg font-bold text-white">Monthly analytics (pichhle 6 mahine)</h2>
        <div className="grid gap-8 md:grid-cols-3">
          <Bars data={s.monthly} field="signups" label="New users" color="bg-brand-500" />
          <Bars data={s.monthly} field="viewers" label="Active viewers" color="bg-emerald-500" />
          <Bars data={s.monthly} field="plays" label="Titles watched" color="bg-amber-500" />
        </div>
      </Card>
    </>
  );
}
