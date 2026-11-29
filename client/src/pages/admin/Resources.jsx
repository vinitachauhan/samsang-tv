import { useEffect, useMemo, useState } from 'react';
import SimpleCrud from '../../components/admin/SimpleCrud';
import { Badge, PageHeader, inputClass } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';
import { api } from '../../services/api';
import { mediaUrl } from '../../utils/media';
import { AGE_RATINGS } from './TitleEditor';

const SECTIONS = [['movie', 'Movies'], ['tv', 'TV Serials'], ['web-series', 'Web Series'], ['kids', 'Kids Zone']];
const INDUSTRIES = ['Bollywood', 'Hollywood', 'Tollywood', 'Kollywood', 'Mollywood', 'Sandalwood', 'Bhojpuri', 'Punjabi', 'Bengali', 'Marathi', 'International'];
const SORTS = [['trending', 'Trending'], ['newest', 'Newest'], ['year-desc', 'Year ↓'], ['year-asc', 'Year ↑'], ['title', 'A-Z']];
const crudApi = (resource, extraParams) => ({
  list: () => adminApi.list(resource, extraParams),
  create: (b) => adminApi.create(resource, b),
  update: (id, b) => adminApi.update(resource, id, b),
  remove: (id) => adminApi.remove(resource, id),
});
const activeCol = { key: 'isActive', label: 'Status', render: (r) => <Badge value={r.isActive ? 'active' : 'false'} label={r.isActive ? 'Active' : 'Hidden'} /> };

// ---------------------------------------------------------------- Categories / Genres / Languages
export function Taxonomy() {
  const [tab, setTab] = useState('categories');
  const [section, setSection] = useState('movie');
  const [names, setNames] = useState({ genres: [], languages: [], genreById: {}, langById: {} });

  useEffect(() => {
    Promise.all([api.get('/genres', { params: { all: 1 } }), api.get('/languages', { params: { all: 1 } })]).then(([g, l]) => {
      const gs = g.data.data.items;
      const ls = l.data.data.items;
      setNames({
        genres: gs.map((x) => x.name), languages: ls.map((x) => x.name),
        genreById: Object.fromEntries(gs.map((x) => [x._id, x.name])), langById: Object.fromEntries(ls.map((x) => [x._id, x.name])),
      });
    });
  }, [tab]);

  const categoryApi = useMemo(() => crudApi('categories', { section }), [section]);
  const genreApi = useMemo(() => crudApi('genres'), []);
  const languageApi = useMemo(() => crudApi('languages'), []);

  const describe = (c) => {
    const f = c.filter ?? {};
    return [
      f.industry && `Industry: ${f.industry}`,
      f.genres?.length && `Genre: ${f.genres.map((id) => names.genreById[id]).join(', ')}`,
      f.languages?.length && `Language: ${f.languages.map((id) => names.langById[id]).join(', ')}`,
      (f.yearFrom || f.yearTo) && `Year: ${f.yearFrom ?? '…'}-${f.yearTo ?? '…'}`,
      c.sort && `Sort: ${c.sort}`,
    ].filter(Boolean).join(' · ') || (section === 'kids' ? 'Matches the titles\' "Kids category"' : 'No filter');
  };

  const tabs = [['categories', 'Categories'], ['genres', 'Genres'], ['languages', 'Languages']];
  return (
    <>
      <PageHeader title="Categories, Genres & Languages" subtitle="The chips and filters on browse pages come from here" />
      <div className="mb-4 flex gap-2" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === k ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{l}</button>
        ))}
      </div>

      {tab === 'categories' && (
        <SimpleCrud
          key={section}
          title={`${SECTIONS.find(([k]) => k === section)[1]} categories`}
          api={categoryApi}
          toolbar={(
            <select className={`${inputClass} w-auto`} value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section">
              {SECTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          )}
          defaults={{ section, isActive: true, order: 0 }}
          columns={[
            { key: 'order', label: '#', className: 'w-12 tabular-nums text-slate-500' },
            { key: 'name', label: 'Name', render: (c) => <><p className="font-semibold text-white">{c.name}</p><p className="text-xs text-slate-500">{c.slug}</p></> },
            { key: 'filter', label: 'Rule', render: (c) => <span className="text-xs text-slate-400">{describe(c)}</span> },
            activeCol,
          ]}
          toForm={(c) => ({
            name: c.name, slug: c.slug, section: c.section, sort: c.sort ?? '', order: c.order, isActive: c.isActive,
            industry: c.filter?.industry ?? '', genres: (c.filter?.genres ?? []).map((id) => names.genreById[id]).filter(Boolean),
            languages: (c.filter?.languages ?? []).map((id) => names.langById[id]).filter(Boolean),
            yearFrom: c.filter?.yearFrom, yearTo: c.filter?.yearTo,
          })}
          toBody={(f) => ({
            name: f.name, slug: f.slug || undefined, section: f.section ?? section, sort: f.sort || null, order: f.order ?? 0, isActive: !!f.isActive,
            filter: { industry: f.industry || undefined, genres: f.genres ?? [], languages: f.languages ?? [], yearFrom: f.yearFrom || undefined, yearTo: f.yearTo || undefined },
          })}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'slug', label: 'Slug', hint: 'Leave empty to generate it from the name' },
            { name: 'industry', label: 'Industry filter', type: 'select', options: INDUSTRIES, show: () => section !== 'kids' },
            { name: 'sort', label: 'Fixed sort', type: 'select', options: SORTS },
            { name: 'genres', label: 'Genre filter (match any)', type: 'chips', options: names.genres, show: () => section !== 'kids' },
            { name: 'languages', label: 'Language filter (match any)', type: 'chips', options: names.languages, show: () => section !== 'kids' },
            { name: 'yearFrom', label: 'Year from', type: 'number', show: () => section !== 'kids' },
            { name: 'yearTo', label: 'Year to', type: 'number', show: () => section !== 'kids' },
            { name: 'order', label: 'Order', type: 'number' },
            { name: 'isActive', label: 'Active', type: 'toggle', toggleLabel: 'Show on site' },
          ]}
        />
      )}
      {tab === 'genres' && (
        <SimpleCrud title="Genres" api={genreApi} defaults={{ isActive: true }}
          columns={[{ key: 'name', label: 'Name', render: (g) => <><p className="font-semibold text-white">{g.name}</p><p className="text-xs text-slate-500">{g.slug}</p></> }, activeCol]}
          toBody={(f) => ({ name: f.name, isActive: !!f.isActive })}
          fields={[{ name: 'name', label: 'Name', required: true }, { name: 'isActive', label: 'Active', type: 'toggle' }]} />
      )}
      {tab === 'languages' && (
        <SimpleCrud title="Languages" api={languageApi} defaults={{ isActive: true }}
          columns={[{ key: 'name', label: 'Name', render: (l) => <><p className="font-semibold text-white">{l.name}</p><p className="text-xs text-slate-500">{l.code}</p></> }, { key: 'nativeName', label: 'Native' }, activeCol]}
          toBody={(f) => ({ name: f.name, nativeName: f.nativeName, isActive: !!f.isActive })}
          fields={[{ name: 'name', label: 'Name', required: true }, { name: 'nativeName', label: 'Native name' }, { name: 'isActive', label: 'Active', type: 'toggle' }]} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- Live TV
export function LiveChannelsAdmin() {
  const liveApi = useMemo(() => ({
    list: () => adminApi.adminList('live-channels').then((d) => d.items),
    create: (b) => adminApi.create('live-channels', b),
    update: (id, b) => adminApi.update('live-channels', id, b),
    remove: (id) => adminApi.remove('live-channels', id),
  }), []);
  return (
    <>
      <PageHeader title="Live TV channels" subtitle="Only streams you have the legal right to re-stream" />
      <SimpleCrud title="Channels" api={liveApi} defaults={{ isActive: true, ageRating: 'U', order: 0, palette: ['#1d6ff2', '#0b1222'] }}
        columns={[
          { key: 'order', label: '#', className: 'w-12 tabular-nums text-slate-500' },
          { key: 'name', label: 'Channel', render: (c) => <><p className="font-semibold text-white">{c.name}</p><p className="max-w-xs truncate text-xs text-slate-500">{c.streamUrl}</p></> },
          { key: 'category', label: 'Category' }, { key: 'ageRating', label: 'Rating' }, { key: 'license', label: 'Licence', render: (c) => <span className="text-xs text-slate-400">{c.license}</span> }, activeCol,
        ]}
        toBody={(f) => ({ name: f.name, slug: f.slug || undefined, category: f.category, language: f.language, ageRating: f.ageRating, description: f.description, streamUrl: f.streamUrl, license: f.license, order: f.order ?? 0, isActive: !!f.isActive })}
        fields={[
          { name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' },
          { name: 'streamUrl', label: 'HLS stream URL (https)', required: true, wide: true },
          { name: 'license', label: 'Licence / rights', required: true, wide: true },
          { name: 'category', label: 'Category' }, { name: 'language', label: 'Language' },
          { name: 'ageRating', label: 'Age rating', type: 'select', options: AGE_RATINGS, required: true }, { name: 'order', label: 'Order', type: 'number' },
          { name: 'description', label: 'Description', type: 'textarea' }, { name: 'isActive', label: 'Active', type: 'toggle' },
        ]} />
    </>
  );
}

// ---------------------------------------------------------------- Ads
const toLocal = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
export function AdsAdmin() {
  const adsApi = useMemo(() => ({
    list: () => adminApi.adminList('ads').then((d) => d.items),
    create: (b) => adminApi.adminCreate('ads', b),
    update: (id, b) => adminApi.adminUpdate('ads', id, b),
    remove: (id) => adminApi.adminRemove('ads', id),
  }), []);
  return (
    <>
      <PageHeader title="Advertisements" subtitle="Ads are never shown to Kids profiles. To run ads, turn on the global switch in Super Admin → Advertisement Settings." />
      <SimpleCrud title="Ads" api={adsApi} createLabel="New ad" defaults={{ type: 'video', placement: 'pre-roll', isActive: true, durationSec: 15, skipAfterSec: 5, priority: 50 }}
        columns={[
          { key: 'title', label: 'Ad', render: (a) => (
            <div className="flex items-center gap-3">
              {a.imageUrl && <img src={mediaUrl(a.imageUrl)} alt="" className="h-10 w-16 rounded object-cover" />}
              <div><p className="font-semibold text-white">{a.title}</p><p className="text-xs text-slate-500">{a.advertiser || '-'}</p></div>
            </div>
          ) },
          { key: 'placement', label: 'Placement', render: (a) => <span className="text-xs">{a.type} · {a.placement}{a.placement === 'mid-roll' ? ` @${a.midrollAtSec}s` : ''}</span> },
          { key: 'schedule', label: 'Schedule', render: (a) => <span className="text-xs text-slate-400">{a.startsAt ? formatDate(a.startsAt) : 'Now'} → {a.endsAt ? formatDate(a.endsAt) : 'forever'}</span> },
          { key: 'stats', label: 'Impr. / Clicks', render: (a) => <span className="tabular-nums text-xs">{a.impressions} / {a.clicks}</span> },
          activeCol,
        ]}
        toForm={(a) => ({ ...a, startsAt: toLocal(a.startsAt), endsAt: toLocal(a.endsAt) })}
        toBody={(f) => ({
          title: f.title, advertiser: f.advertiser, type: f.type, placement: f.placement, imageUrl: f.imageUrl ?? '', videoUrl: f.videoUrl ?? '', clickUrl: f.clickUrl ?? '',
          durationSec: f.durationSec ?? 0, skipAfterSec: f.skipAfterSec ?? 5, midrollAtSec: f.midrollAtSec ?? 600, priority: f.priority ?? 50,
          startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : null, endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null, isActive: !!f.isActive,
        })}
        fields={[
          { name: 'title', label: 'Title', required: true }, { name: 'advertiser', label: 'Advertiser' },
          { name: 'type', label: 'Type', type: 'select', options: [['video', 'Video'], ['banner', 'Banner']], required: true },
          { name: 'placement', label: 'Placement', type: 'select', required: true, options: [['pre-roll', 'Pre-roll'], ['mid-roll', 'Mid-roll'], ['post-roll', 'Post-roll'], ['home-banner', 'Home banner']] },
          { name: 'imageUrl', label: 'Banner image', type: 'image', kind: 'banner', show: (f) => f.type === 'banner' },
          { name: 'videoUrl', label: 'Ad video (MP4/WEBM, max 50 MB, 2 min)', type: 'upload', upload: adminApi.uploadAdVideo, accept: 'video/mp4,video/webm', wide: true, show: (f) => f.type === 'video' },
          { name: 'clickUrl', label: 'Click URL (https)', wide: true },
          { name: 'durationSec', label: 'Duration (sec)', type: 'number', show: (f) => f.type === 'video' },
          { name: 'skipAfterSec', label: 'Skip after (sec)', type: 'number', show: (f) => f.type === 'video' },
          { name: 'midrollAtSec', label: 'Mid-roll at (sec)', type: 'number', show: (f) => f.placement === 'mid-roll' },
          { name: 'priority', label: 'Priority (0-100)', type: 'number' },
          { name: 'startsAt', label: 'Start', type: 'datetime' }, { name: 'endsAt', label: 'End', type: 'datetime' },
          { name: 'isActive', label: 'Active', type: 'toggle' },
        ]} />
    </>
  );
}

// ---------------------------------------------------------------- Notifications
export function NotificationsAdmin() {
  const nApi = useMemo(() => ({
    list: () => adminApi.adminList('notifications', { limit: 100 }).then((d) => d.items),
    create: (b) => adminApi.adminCreate('notifications', b),
    update: async () => {},
    remove: (id) => adminApi.adminRemove('notifications', id),
  }), []);
  return (
    <>
      <PageHeader title="Notifications" subtitle="Announcements and alerts. Users see them under the bell in the header." />
      <SimpleCrud title="Sent notifications" api={nApi} canEdit={false} createLabel="Send notification" defaults={{ type: 'announcement', audience: 'all' }}
        columns={[
          { key: 'title', label: 'Notification', render: (n) => <><p className="font-semibold text-white">{n.title}</p><p className="max-w-md text-xs text-slate-400">{n.message}</p></> },
          { key: 'type', label: 'Type', render: (n) => <Badge value={n.type} /> },
          { key: 'audience', label: 'To', render: (n) => <span className="text-xs">{n.audience === 'all' ? 'All users' : n.userEmail}</span> },
          { key: 'reads', label: 'Read', className: 'tabular-nums', render: (n) => n.reads },
          { key: 'createdAt', label: 'Sent', render: (n) => <span className="text-xs text-slate-400">{formatDate(n.createdAt)}</span> },
        ]}
        toBody={(f) => ({ title: f.title, message: f.message, type: f.type, link: f.link ?? '', audience: f.audience, userEmail: f.audience === 'user' ? f.userEmail : undefined })}
        fields={[
          { name: 'title', label: 'Title', required: true, wide: true },
          { name: 'message', label: 'Message', type: 'textarea', required: true },
          { name: 'type', label: 'Type', type: 'select', required: true, options: [['announcement', 'Announcement'], ['new-movie', 'New movie'], ['new-episode', 'New episode'], ['trending', 'Trending'], ['account', 'Account']] },
          { name: 'link', label: 'Link (app path)', placeholder: '/title/sintel' },
          { name: 'audience', label: 'Send to', type: 'select', required: true, options: [['all', 'All users'], ['user', 'One user']] },
          { name: 'userEmail', label: 'User email', show: (f) => f.audience === 'user' },
        ]} />
    </>
  );
}
