import { User } from '../../models/User.js';
import { Video } from '../../models/Video.js';
import { WatchHistory } from '../../models/WatchHistory.js';
import { Episode, Movie, TVShow, WebSeries } from '../../models/content.js';
import { Report, Review } from '../../models/engagement.js';
import { UPLOAD_ROOT } from '../user.controller.js';
import { dirSize } from '../../services/storage.service.js';
import { queueLength } from '../../services/videoQueue.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const DAY = 24 * 60 * 60 * 1000;
const sumViews = async (Model) => (await Model.aggregate([{ $group: { _id: null, v: { $sum: '$views' } } }]))[0]?.v ?? 0;

function lastMonths(n) {
  const out = [];
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i -= 1) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push({ key: m.toISOString().slice(0, 7), start: m });
  }
  return out;
}

// GET /api/admin/stats
export const getStats = asyncHandler(async (req, res) => {
  const since30 = new Date(Date.now() - 30 * DAY);
  const months = lastMonths(6);
  const from = months[0].start;

  const [
    totalUsers, blockedUsers, activeLogins, activeViewers, movies, serials, webSeries, episodes,
    movieViews, tvViews, webViews, episodeViews, videoAgg, videoStatus, uploadsBytes, openReports, reviews,
    signups, viewers, published, drafts,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ status: 'blocked' }),
    User.countDocuments({ lastLoginAt: { $gte: since30 } }),
    WatchHistory.distinct('user', { lastWatchedAt: { $gte: since30 } }).then((a) => a.length),
    Movie.countDocuments(), TVShow.countDocuments(), WebSeries.countDocuments(), Episode.countDocuments(),
    sumViews(Movie), sumViews(TVShow), sumViews(WebSeries), sumViews(Episode),
    Video.aggregate([{ $group: { _id: null, bytes: { $sum: '$sizeBytes' }, count: { $sum: 1 } } }]),
    Video.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    dirSize(UPLOAD_ROOT),
    Report.countDocuments({ status: 'open' }),
    Review.countDocuments(),
    User.aggregate([{ $match: { createdAt: { $gte: from } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, n: { $sum: 1 } } }]),
    WatchHistory.aggregate([
      { $match: { lastWatchedAt: { $gte: from } } },
      { $group: { _id: { m: { $dateToString: { format: '%Y-%m', date: '$lastWatchedAt' } }, u: '$user' }, plays: { $sum: 1 } } },
      { $group: { _id: '$_id.m', viewers: { $sum: 1 }, plays: { $sum: '$plays' } } },
    ]),
    Promise.all([Movie, TVShow, WebSeries].map((M) => M.countDocuments({ status: 'published' }))).then((a) => a.reduce((x, y) => x + y, 0)),
    Promise.all([Movie, TVShow, WebSeries].map((M) => M.countDocuments({ status: 'draft' }))).then((a) => a.reduce((x, y) => x + y, 0)),
  ]);

  const signupMap = new Map(signups.map((s) => [s._id, s.n]));
  const viewerMap = new Map(viewers.map((v) => [v._id, v]));

  res.json({
    success: true,
    data: {
      users: { total: totalUsers, active30d: Math.max(activeLogins, activeViewers), blocked: blockedUsers },
      content: { movies, serials, webSeries, episodes, published, drafts },
      views: { total: movieViews + tvViews + webViews + episodeViews, movies: movieViews, shows: tvViews + webViews, episodes: episodeViews },
      storage: {
        videosBytes: videoAgg[0]?.bytes ?? 0,
        videoCount: videoAgg[0]?.count ?? 0,
        uploadsBytes,
        byStatus: Object.fromEntries(videoStatus.map((s) => [s._id, s.n])),
        queue: queueLength(),
      },
      moderation: { openReports, reviews },
      monthly: months.map(({ key }) => ({
        month: key,
        signups: signupMap.get(key) ?? 0,
        viewers: viewerMap.get(key)?.viewers ?? 0,
        plays: viewerMap.get(key)?.plays ?? 0,
      })),
    },
  });
});
