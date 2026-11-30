import { Episode, Season, SHOW_MODEL_NAME, TITLE_MODELS, minAgeOf } from '../models/content.js';

// Daily serials: a show with `daily.from` set gets one episode per day in its latest season.
// Episode 1 airs on `daily.from`, episode N on `daily.from + (N - 1)` days (India time).
// Missing episodes up to today are created on start-up and then every hour, so a new
// episode appears each day without anyone adding it by hand.

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const MAX_EPISODES = 1000; // Episode.number limit

// Start of the India calendar day containing `d`, as a UTC Date
export const istDayStart = (d = new Date()) => new Date(Math.floor((new Date(d).getTime() + IST_MS) / DAY_MS) * DAY_MS - IST_MS);
// India calendar date, YYYY-MM-DD
export const istDate = (d = new Date()) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);

const TITLES = [
  'A New Journey', 'An Unusual Bond', 'Facing the Truth', 'Family Joys', 'Changing Times', 'From the Heart',
  'A New Morning', 'The Secret Is Out', 'Wedding Preparations', 'Chaos at Home', 'Trust', 'A Hard Decision',
  'Old Memories', 'The Unexpected Guest', 'A New Turn', 'Ties That Bind', 'The Test', 'Festival Lights',
  'Anger and Love', 'A Misunderstanding', 'Forgiveness', 'Good News', 'The Conspiracy', 'Voice of the Heart', 'The Return',
  'Hope', 'Flight of Dreams', 'A Promise', 'A New Relationship', 'Victory',
];
export const dailyEpisodeTitle = (n) => TITLES[(n - 1) % TITLES.length];

async function fillShow(show, type, today) {
  const from = istDayStart(show.daily.from);
  const want = Math.min(MAX_EPISODES, Math.floor((today - from) / DAY_MS) + 1);
  if (want < 1) return 0;

  const showModel = SHOW_MODEL_NAME[type];
  let season = await Season.findOne({ show: show._id }).sort({ number: -1 }).lean();
  if (!season) season = await Season.create({ show: show._id, showModel, number: 1, year: from.getUTCFullYear() });

  const have = new Set((await Episode.find({ season: season._id }).select('number').lean()).map((e) => e.number));
  const docs = [];
  for (let n = 1; n <= want; n += 1) {
    if (have.has(n)) continue;
    const airDate = new Date(from.getTime() + (n - 1) * DAY_MS);
    docs.push({
      show: show._id, showModel, season: season._id, seasonNumber: season.number, number: n,
      title: dailyEpisodeTitle(n),
      description: `${show.title} - Episode ${n}, aired ${istDate(airDate)}.`,
      durationMin: show.daily.durationMin ?? 20,
      year: Number(istDate(airDate).slice(0, 4)),
      ageRating: show.ageRating, minAge: minAgeOf(show.ageRating),
      airDate,
      videoKey: show.daily.videoKey ?? null, videoUrl: show.daily.videoUrl ?? null,
    });
  }
  if (!docs.length) return 0;
  try {
    await Episode.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000 && !err.writeErrors?.every((e) => e.code === 11000)) throw err; // another run got there first
  }
  return docs.length;
}

export async function ensureDailyEpisodes({ now = new Date(), log = console.log } = {}) {
  const today = istDayStart(now);
  let created = 0;
  for (const type of ['tv', 'web-series']) {
    const shows = await TITLE_MODELS[type].find({ 'daily.from': { $ne: null } }).select('title ageRating daily').lean();
    for (const show of shows) created += await fillShow(show, type, today);
  }
  if (created) log(`[daily] Added ${created} episode(s) to daily serials`);
  return created;
}

// Runs now, every hour, and a few seconds after each India midnight, so the new day's
// episode is there as soon as the day starts.
let started = false;
export function startDailyEpisodes() {
  if (started) return;
  started = true;
  const run = () => ensureDailyEpisodes().catch((e) => console.error('[daily]', e.message));
  run();
  setInterval(run, 60 * 60_000).unref();
  const atMidnight = () => {
    const wait = istDayStart(new Date(Date.now() + DAY_MS)).getTime() - Date.now() + 5_000;
    setTimeout(() => { run(); atMidnight(); }, wait).unref();
  };
  atMidnight();
}
