import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Button, Card, Field, PageHeader, Toggle, inputClass, useAction, useConfirm } from '../../components/admin/ui';
import { adminApi, formatDate } from '../../services/adminApi';
import { usePublicSettings } from '../../context/SettingsContext';

const sup = adminApi.sup;
const LANGS = ['Hindi', 'English', 'Tamil', 'Telugu', 'Bengali', 'Punjabi', 'Bhojpuri', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati'];

const TITLES = {
  site: ['Website Settings', 'Maintenance mode, signups, announcement banner, support email'],
  ads: ['Advertisement Settings', 'Global ads switch and frequency. Kids profiles never see ads.'],
  api: ['API Settings', 'Rate limits and upload limit. Changes apply immediately without a server restart.'],
  security: ['Security Settings', 'Login protection and emergency actions'],
};

export default function SettingsPage() {
  const { section = 'site' } = useParams();
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const run = useAction();
  const confirm = useConfirm();
  const { reload: reloadPublic } = usePublicSettings();

  useEffect(() => {
    sup.get('settings').then((d) => {
      setData(d);
      setDraft({ site: d.site, ads: d.ads, security: d.security });
    });
  }, []);

  if (!draft) return <p className="text-slate-500">Loading…</p>;
  const set = (sec, k, v) => setDraft((d) => ({ ...d, [sec]: { ...d[sec], [k]: v } }));
  const num = (sec, k) => (e) => set(sec, k, e.target.value === '' ? '' : Number(e.target.value));

  async function save(sec) {
    const pick = {
      site: ['maintenanceMode', 'maintenanceMessage', 'allowSignups', 'announcement', 'announcementLink', 'supportEmail', 'defaultLanguage'],
      ads: ['enabled', 'preRoll', 'midRoll', 'postRoll', 'showToGuests', 'midRollIntervalMin', 'maxAdsPerHour'],
      security: ['apiRateLimit', 'authRateLimit', 'maxUploadMb'],
    }[sec];
    const body = { [sec]: Object.fromEntries(pick.map((k) => [k, draft[sec][k]])) };
    if (sec === 'site' && draft.site.maintenanceMode && !data.site.maintenanceMode) {
      if (!(await confirm({ title: 'Turn on maintenance mode?', message: 'Only admins will be able to use the site; everyone else sees the maintenance message.', confirmLabel: 'Turn on' }))) return;
    }
    const saved = await run(() => sup.put('settings', body), 'Settings saved');
    if (saved) {
      setData((d) => ({ ...d, ...saved }));
      reloadPublic();
    }
  }

  async function logoutAll() {
    if (!(await confirm({ title: 'Log out all users?', message: 'Every user except you (admins included) will be logged out on every device right away.', confirmLabel: 'Logout everyone' }))) return;
    await run(() => sup.post('security/logout-all'), 'All sessions ended');
  }

  const [title, subtitle] = TITLES[section] ?? TITLES.site;
  const env = data.environment;

  return (
    <>
      <PageHeader title={title} subtitle={`${subtitle}${data.updatedAt ? ` · Last update ${formatDate(data.updatedAt)}` : ''}`} />

      {section === 'site' && (
        <Card className="space-y-5 p-5">
          <div className={`rounded-lg border p-4 ${draft.site.maintenanceMode ? 'border-amber-500/40 bg-amber-500/10' : 'border-white/10'}`}>
            <Toggle checked={draft.site.maintenanceMode} onChange={(v) => set('site', 'maintenanceMode', v)} label="Maintenance mode (only admins can use the site)" />
            <Field label="Maintenance message" className="mt-3"><input className={inputClass} maxLength={300} value={draft.site.maintenanceMessage} onChange={(e) => set('site', 'maintenanceMessage', e.target.value)} /></Field>
          </div>
          <Toggle checked={draft.site.allowSignups} onChange={(v) => set('site', 'allowSignups', v)} label="New users can sign up" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Announcement banner" hint="Empty = no banner"><input className={inputClass} maxLength={200} value={draft.site.announcement} onChange={(e) => set('site', 'announcement', e.target.value)} /></Field>
            <Field label="Announcement link" hint="/title/sintel or https://…"><input className={inputClass} value={draft.site.announcementLink} onChange={(e) => set('site', 'announcementLink', e.target.value)} /></Field>
            <Field label="Support email (footer me)"><input type="email" className={inputClass} value={draft.site.supportEmail} onChange={(e) => set('site', 'supportEmail', e.target.value)} /></Field>
            <Field label="Default language (new users)">
              <select className={inputClass} value={draft.site.defaultLanguage} onChange={(e) => set('site', 'defaultLanguage', e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
            </Field>
          </div>
          <div className="flex justify-end"><Button onClick={() => save('site')}>Save</Button></div>
        </Card>
      )}

      {section === 'ads' && (
        <Card className="space-y-5 p-5">
          <Toggle checked={draft.ads.enabled} onChange={(v) => set('ads', 'enabled', v)} label="Ads on (global switch)" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle checked={draft.ads.preRoll} onChange={(v) => set('ads', 'preRoll', v)} label="Pre-roll (before the video)" />
            <Toggle checked={draft.ads.midRoll} onChange={(v) => set('ads', 'midRoll', v)} label="Mid-roll (during the video)" />
            <Toggle checked={draft.ads.postRoll} onChange={(v) => set('ads', 'postRoll', v)} label="Post-roll (after the video)" />
            <Toggle checked={draft.ads.showToGuests} onChange={(v) => set('ads', 'showToGuests', v)} label="Also for logged-out viewers" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Mid-roll every N minutes (5-120)"><input type="number" min={5} max={120} className={inputClass} value={draft.ads.midRollIntervalMin} onChange={num('ads', 'midRollIntervalMin')} /></Field>
            <Field label="Max ads per hour per viewer (0-30)"><input type="number" min={0} max={30} className={inputClass} value={draft.ads.maxAdsPerHour} onChange={num('ads', 'maxAdsPerHour')} /></Field>
          </div>
          <p className="rounded-md bg-white/5 p-3 text-xs text-slate-400">Kids profiles never see ads (children's advertising rules). Ads themselves are created in Admin → Advertisements.</p>
          <div className="flex justify-end"><Button onClick={() => save('ads')}>Save</Button></div>
        </Card>
      )}

      {section === 'api' && (
        <>
          <Card className="space-y-5 p-5">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="API requests / IP / 15 min" hint="100 - 100000"><input type="number" min={100} max={100000} className={inputClass} value={draft.security.apiRateLimit} onChange={num('security', 'apiRateLimit')} /></Field>
              <Field label="Login / reset attempts / IP / 15 min" hint="5 - 1000"><input type="number" min={5} max={1000} className={inputClass} value={draft.security.authRateLimit} onChange={num('security', 'authRateLimit')} /></Field>
              <Field label="Max video upload (MB)" hint="50 - 20480"><input type="number" min={50} max={20480} className={inputClass} value={draft.security.maxUploadMb} onChange={num('security', 'maxUploadMb')} /></Field>
            </div>
            <div className="flex justify-end"><Button onClick={() => save('security')}>Save</Button></div>
          </Card>
          <Card className="mt-6 p-5">
            <h2 className="mb-3 font-semibold text-white">Environment (read-only)</h2>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {[['Mode', env.nodeEnv], ['Client URL(s)', env.clientUrls.join(', ')], ['Database', env.database], ['Video storage', `${env.storage}${env.s3Bucket ? ` (${env.s3Bucket})` : ''}`],
                ['Email (SMTP)', env.smtpConfigured ? 'Configured' : 'Not configured (dev links)'], ['Access token', env.accessTokenTtl], ['Refresh token', `${env.refreshTokenDays} days`],
                ['Cookie SameSite', env.cookieSameSite], ['Signed video URL', `${Math.round(env.mediaUrlTtlSeconds / 3600)} hours`]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-white/5 py-1"><dt className="text-slate-500">{k}</dt><dd className="text-right text-slate-200">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500">Secrets (.env) are never shown in this panel. Change them in your hosting provider's environment settings.</p>
          </Card>
        </>
      )}

      {section === 'security' && (
        <>
          <Card className="space-y-5 p-5">
            <Field label="Login / password-reset attempts per IP / 15 min" hint="Brute-force protection. 5 - 1000">
              <input type="number" min={5} max={1000} className={`${inputClass} max-w-xs`} value={draft.security.authRateLimit} onChange={num('security', 'authRateLimit')} />
            </Field>
            <div className="flex justify-end"><Button onClick={() => save('security')}>Save</Button></div>
          </Card>
          <Card className="mt-6 space-y-3 border-red-500/30 p-5">
            <h2 className="font-semibold text-red-200">Emergency</h2>
            <p className="text-sm text-slate-400">If you think an account or token has been misused, log everyone out on every device. Users will need to log in again.</p>
            <Button variant="danger" onClick={logoutAll}><LogOut size={16} /> Log out all users</Button>
          </Card>
          <Card className="mt-6 p-5 text-sm text-slate-400">
            <h2 className="mb-2 font-semibold text-white">Already active</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Passwords hashed with bcrypt (12 rounds)</li>
              <li>15 min access token + rotating refresh cookie (reuse detection)</li>
              <li>Helmet security headers, CORS allow-list, NoSQL-injection filter</li>
              <li>Signed, expiring video URLs; magic-byte checks on uploaded files</li>
              <li>Every admin action in Activity Logs (180 days)</li>
            </ul>
          </Card>
        </>
      )}
    </>
  );
}
