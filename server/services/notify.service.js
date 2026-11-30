import { Notification } from '../models/engagement.js';

const TYPE_LABEL = { movie: 'New movie', tv: 'New serial', 'web-series': 'New web series' };

// One automatic notification per event (`ref` prevents duplicates if a title is
// unpublished and published again). `minAge` keeps Kids profiles from seeing adult titles.
async function once(ref, data) {
  if (await Notification.exists({ ref })) return;
  await Notification.create({ ...data, ref, audience: 'all', isActive: true });
}

export function notifyTitlePublished(doc, type) {
  if (doc.unlisted) return Promise.resolve();
  return once(`title:${doc.slug}`, {
    type: 'new-movie',
    title: `${TYPE_LABEL[type]}: ${doc.title}`,
    message: (doc.description || `Watch ${doc.title} free on Samsang TV now.`).slice(0, 200),
    link: `/title/${doc.slug}`,
    minAge: doc.minAge ?? 0,
  }).catch((e) => console.error('[notify]', e.message));
}

export function notifyNewEpisode(show, episode) {
  if (show.status !== 'published' || show.unlisted) return Promise.resolve();
  return once(`episode:${show.slug}:s${episode.seasonNumber}e${episode.number}`, {
    type: 'new-episode',
    title: `New episode: ${show.title}`,
    message: `S${episode.seasonNumber} E${episode.number} · ${episode.title}`,
    link: `/watch/${show.slug}/season-${episode.seasonNumber}/episode-${episode.number}`,
    minAge: Math.max(show.minAge ?? 0, episode.minAge ?? 0),
  }).catch((e) => console.error('[notify]', e.message));
}
