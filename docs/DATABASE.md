# Samsang TV - Database (MongoDB)

Collections added so far. More are added in later phases: Movies, TVShows, Seasons, Episodes, WatchHistory, Watchlist, Roles, Permissions and others.

## users

| Field | Type | Notes |
|---|---|---|
| name | String | 2 to 60 characters |
| email | String | unique, lowercase |
| password | String | bcrypt hash (12 rounds), `select: false` |
| role | `user` \| `admin` \| `superadmin` | indexed |
| avatar | String | `/uploads/avatars/<file>` (moves to R2/S3 in Phase 5) |
| preferredLanguage | String | default `Hindi` |
| status | `active` \| `blocked` | indexed |
| isEmailVerified | Boolean | |
| emailVerifyTokenHash / emailVerifyExpires | String / Date | SHA-256 of the token, `select: false` |
| passwordResetTokenHash / passwordResetExpires | String / Date | SHA-256 of the token, `select: false` |
| tokenVersion | Number | incremented to invalidate all access tokens |
| lastLoginAt, createdAt, updatedAt | Date | |

## sessions

One document per logged-in device.

| Field | Type | Notes |
|---|---|---|
| user | ObjectId → users | indexed |
| tokenHash | String | SHA-256 of the refresh token, unique |
| family | String | rotation chain, used for reuse detection |
| userAgent, ip | String | |
| expiresAt | Date | **TTL index**: MongoDB deletes expired sessions automatically |
| revokedAt | Date | set when the token is rotated or the user logs out |

## profiles

| Field | Type | Notes |
|---|---|---|
| user | ObjectId → users | indexed; `{user, name}` is unique |
| name | String | max 30 characters |
| type | `adult` \| `kids` \| `family` | |
| avatarColor | String | hex colour |
| language | String | |
| kidsAgeLimit | 3 \| 7 \| 12 | parental control limit, enforced in Phase 4 |
| isDefault | Boolean | created at signup; cannot be deleted |

Each account can have at most 5 profiles.

## videos

A processed HLS asset. Titles and episodes will reference it by `key` (Phase 6-7).

| Field | Type | Notes |
|---|---|---|
| key | String | unique slug, e.g. `player-test` |
| title | String | |
| status | `queued` \| `processing` \| `ready` \| `failed` | indexed; `progress` is 0-100, `error` holds the message if it failed |
| durationSec, sourceHeight | Number | |
| renditions | [{height, bitrateKbps}] | 360p / 480p / 720p / 1080p, but never higher than the source |
| audioTracks | [{lang, name}] | one HLS audio rendition per language |
| subtitles | [{lang, label}] | WebVTT renditions |
| storage | `local` \| `s3` | `prefix` holds the folder or key prefix of `master.m3u8` |
| sizeBytes, hasPoster | | |
| downloadable, license | Boolean, String | MP4 download is generated and served only when the licence allows it |

## watchhistories

| Field | Type | Notes |
|---|---|---|
| user, profile | ObjectId | |
| contentId | String | catalog id (becomes an ObjectId ref in Phase 6) |
| season, episode | Number | `0` for movies |
| position, duration | Number | seconds |
| completed | Boolean | true when position is at least 95% of duration |
| lastWatchedAt | Date | |

Indexes: unique `{profile, contentId, season, episode}`, plus `{profile, lastWatchedAt: -1}` for Continue Watching.

## movies / tvshows / webseries

The three collections share these title fields:

| Field | Notes |
|---|---|
| slug | unique, URL id (`/title/<slug>`) |
| title, description, year | |
| ageRating | `U`, `U/A 7+`, `U/A 13+`, `U/A 16+` or `A`. `minAge` (0, 7, 13, 16 or 18) is derived on save and indexed for parental-control queries. |
| industry | Bollywood, Hollywood, Tollywood, ... or International |
| genres, languages | ObjectId refs, indexed |
| director, cast[] | text-indexed together with title and description (for search in Phase 9) |
| license | **required**; every title states its legal basis |
| image, banner, palette[2] | artwork (generated from the palette when there's no image) |
| featured, kids, kidsCategory | home hero, Kids Zone |
| trendingScore, views | ranking and analytics |
| status | `draft` or `published`; `publishedAt` is set on first publish |
| unlisted | playable by link, hidden from lists |

Movies also have: `durationMin`, `videoKey` (→ videos.key), `videoUrl` (external licensed stream), `offline` and `downloadUrl`.

Compound index: `{status, unlisted, minAge, trendingScore}`.

## seasons
`show` (refPath → TVShow or WebSeries), `showModel`, `number`, `title`, `year`. Unique `{show, number}`.

## episodes
`show`, `showModel`, `season` (→ seasons), `seasonNumber`, `number`, `title`, `description`, `durationMin`, `year`, `ageRating` / `minAge` (defaults to the show's rating; can be stricter, e.g. episodes with an advisory), `advisory`, `thumbnail`, `videoKey`, `videoUrl`, `views`. Unique `{season, number}`; index `{show, seasonNumber, number}`.

## genres / languages
`name` (unique), plus `slug` for genres and `code` for languages (URL id), `isActive`. Languages also store `nativeName`.

## categories
`name`, `slug`, `section` (`movie`, `tv`, `web-series` or `kids`), and `filter { industry, genres[], languages[], yearFrom, yearTo }`. `sort` is an optional fixed order (e.g. "Latest Episodes" → newest). Also `order` and `isActive`. Unique `{section, slug}`.

## livechannels
`slug`, `name`, `category`, `language`, `ageRating` / `minAge`, `description`, `streamUrl`, `license` (required), `palette`, `order`, `isActive`.

## advertisements
`title`, `advertiser`, `type` (banner or video), `placement` (home-banner, pre-roll, mid-roll or post-roll), `imageUrl`, `videoUrl`, `clickUrl`, `durationSec`, `skipAfterSec`, `midrollAtSec`, `priority`, `startsAt`, `endsAt`, `isActive`, `impressions`, `clicks`, `createdBy`.

## notifications
`title`, `message`, `type` (announcement, new-movie, new-episode, trending or account), `link` (in-app path), `audience` (all or user), `user`, `readBy[]`, `isActive`, `createdBy`.

## reviews
`user`, `contentId` (slug), `contentType`, `contentTitle`, `rating` (1-5), `text`, `status` (visible or hidden), `moderatedBy`. Unique `{user, contentId}`.

## reports
`user` (optional; guests can report), `contentId`, `contentTitle`, `episode`, `reason` (copyright, inappropriate, wrong-info, playback, subtitles or other), `details`, `status` (open, resolved or dismissed), `resolutionNote`, `resolvedBy`, `resolvedAt`, `ip`.

## videos (added in Phase 7)
`ptsOffset`: the first video PTS, stored so subtitles added later line up with the segments.

## permissions
Reference list, seeded on startup: `key` (e.g. `content:publish`), `module`, `label`.

## roles
`name` (unique), `description`, `permissions[]` (permission keys), `isSystem` (seeded defaults: Full Admin, Content Manager, Content Publisher, Moderator, Marketing), `createdBy`.

## admins
One document per admin user: `user` (unique → users, where `role: 'admin'`), `role` (→ roles), `notes`, `createdBy`. Logins stay in `users`, and this collection holds the admin-only details. On startup, any admin without a record gets "Full Admin" so nobody is locked out.

## auditlogs
`actor`, `actorEmail`, `actorRole`, `action`, `method`, `path`, `resource`, `resourceId`, `summary` (safe fields only), `status`, `ip`, `userAgent`, `createdAt`. A TTL index deletes entries after **180 days**.

## systemsettings
A single document (`key: 'global'`):
- `site`: maintenanceMode, maintenanceMessage, allowSignups, announcement, announcementLink, supportEmail, defaultLanguage
- `ads`: enabled, preRoll, midRoll, postRoll, midRollIntervalMin, maxAdsPerHour, showToGuests
- `security`: apiRateLimit, authRateLimit, maxUploadMb
- `updatedBy`

The settings are cached in memory and refreshed on save.

## Titles (Phase 8 additions)
`status` can now also be `pending`. `review { submittedBy, submittedAt, decidedBy, decidedAt, note }` is the approval trail.

## watchlists
`user`, `profile`, `contentId` (slug), `addedAt`. Unique `{profile, contentId}`.

## reactions
`user`, `profile`, `contentId`, `value` (1 = like, -1 = dislike). Unique `{profile, contentId}`.

## searchhistories
`user`, `profile`, `term`, `updatedAt`. Unique `{profile, term}`; only the newest 20 per profile are kept.

## searchterms
`term` (lowercase, unique), `count`, `lastSearchedAt`, `hits` (results last time; 0 = content gap). Powers "Popular searches".

## notifications (Phase 9 additions)
`minAge` hides a notification from younger profiles. `ref` is the dedupe key for automatic notifications (`title:<slug>`, `episode:<slug>:s<n>e<n>`).

When a profile or user is deleted, its watchlist, reactions, search history and watch history are deleted too. When a title is deleted, its watchlist entries, reactions and automatic notifications are deleted.
