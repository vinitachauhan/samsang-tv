// Dev helper: removes automatic notifications whose title / episode no longer exists
// and clears the popular-search counters (useful after automated test runs).
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { Notification } from '../models/engagement.js';
import { Episode, TITLE_MODELS } from '../models/content.js';
import { SearchTerm } from '../models/personal.js';

await connectDB();
const slugs = new Set();
for (const M of Object.values(TITLE_MODELS)) (await M.find().select('slug').lean()).forEach((t) => slugs.add(t.slug));
let removed = 0;
for (const n of await Notification.find({ ref: { $exists: true } }).lean()) {
  const [kind, slug, ep] = n.ref.split(':');
  let alive = slugs.has(slug);
  if (alive && kind === 'episode') {
    const [, s, e] = ep.match(/^s(\d+)e(\d+)$/) ?? [];
    alive = !!(await Episode.exists({ seasonNumber: Number(s), number: Number(e), show: { $in: await Promise.all(Object.values(TITLE_MODELS).map((M) => M.findOne({ slug }).select('_id').lean().then((d) => d?._id))).then((a) => a.filter(Boolean)) } }));
  }
  if (!alive) { await Notification.deleteOne({ _id: n._id }); removed += 1; }
}
const terms = process.argv.includes('--reset-search') ? (await SearchTerm.deleteMany({})).deletedCount : 0;
console.log(`[cleanup] removed ${removed} orphan notifications${terms ? `, ${terms} search terms` : ''}`);
await disconnectDB();
await mongoose.disconnect().catch(() => {});
