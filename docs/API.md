# Samsang TV - REST API

Base URL: `/api` (in development the Vite dev server proxies it to `http://localhost:5000`).

All responses look like `{ "success": true, "data": { ... } }` or
`{ "success": false, "message": "...", "code?": "...", "details?": { field: [errors] } }`.

## Authentication model

- **Access token**: a JWT valid for 15 minutes, returned in `data.accessToken`. Send it as `Authorization: Bearer <token>`.
- **Refresh token**: an opaque random token in the httpOnly cookie `stv_rt` (path `/api/auth`), valid for 7 days. It **rotates on every use**. If an old token is reused, every session in its login chain is revoked.
- When an access token expires, the API returns `401` with `code: "TOKEN_EXPIRED"`. The client then calls `/auth/refresh` and retries.
- A password change or reset, or "logout from all devices", increments `tokenVersion`. This invalidates every access token issued before it.
- Auth endpoints are rate-limited to 20 requests per 15 minutes per IP. All `/api` routes together are limited to 1000 requests per 15 minutes (`RATE_LIMIT_MAX`). The SPA, the admin panel's status polling and ETag revalidation all count towards this.

## Health

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | - | API status, database state and database mode (`atlas` or `local-dev`) |

## Auth (`/auth`)

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/register` | - | `name, email, password, preferredLanguage?` | Creates the user and a default adult profile, then sends a verification email. Returns `201` with user, profiles and accessToken. Returns `409` if the email already exists. |
| POST | `/login` | - | `email, password` | Returns `401 BAD_CREDENTIALS`, or `403` if the account is blocked |
| POST | `/refresh` | cookie | - | Rotates the refresh cookie and returns a new accessToken, user and profiles |
| POST | `/logout` | cookie | - | Revokes this device's session |
| POST | `/logout-all` | Bearer | - | Revokes every session and access token |
| GET | `/me` | Bearer | - | Current user and profiles |
| POST | `/forgot-password` | - | `email` | Always returns the same message (no account enumeration). The link is valid for 30 minutes. |
| POST | `/reset-password` | - | `token, password` | Sets the new password and logs the user out everywhere |
| POST | `/verify-email` | - | `token` | The link is valid for 24 hours and can be used once |
| POST | `/resend-verification` | Bearer | - | Sends a new verification link |
| POST | `/verify-password` | Bearer | `password` | Parental gate: confirms the account password before leaving a Kids profile. Returns `401 BAD_PASSWORD` if wrong. |

Password rules: 8 to 72 characters, with at least one letter and one number.

**Development only:** when `SMTP_HOST` is empty, email links are printed in the server console. Responses also include `devLink`, which is never sent in production.

## User (`/users`, Bearer required)

| Method | Path | Body | Notes |
|---|---|---|---|
| PATCH | `/me` | `name?, preferredLanguage?` | Only these fields are accepted. `role` and other fields are rejected. |
| PATCH | `/me/password` | `currentPassword, newPassword` | Signs out other devices and returns a new accessToken |
| POST | `/me/avatar` | multipart `avatar` | JPG, PNG or WEBP, max 2 MB. The file type is checked from its bytes, not its name. |
| DELETE | `/me/avatar` | - | Removes the picture |

## Profiles (`/profiles`, Bearer required)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/` | - | `{ profiles, max: 5 }` |
| POST | `/` | `name, type (adult\|kids\|family), avatarColor?, language?, kidsAgeLimit? (3\|7\|12)` | Max 5 per account |
| PATCH | `/:id` | same fields, all optional | The default profile must stay adult |
| DELETE | `/:id` | - | The default profile cannot be deleted |

## Role checks

| Method | Path | Allowed roles |
|---|---|---|
| GET | `/admin/access` | admin, superadmin |
| GET | `/super-admin/access` | superadmin |

Roles are `user`, `admin` and `superadmin`. `authorize()` always lets superadmin through. Fine-grained permissions are added in Phase 8.

## Playback & media

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/playback/:key` | - | Returns signed, expiring URLs: `hlsUrl`, `posterUrl`, `downloadUrl` (only if the licence allows offline viewing), plus renditions, audio tracks, subtitles and `expiresAt`. Returns `409` while the video is still processing. |
| GET | `/media/<token>/<file>` | token | Serves HLS playlists, segments, subtitles, the poster and the download. The token is an HMAC of the video key and expiry, valid for 6 hours by default (`MEDIA_URL_TTL_SECONDS`). Because it sits in the URL path, the relative segment URLs inside the manifests carry it too. Tampered or expired tokens get `403`. Only `.m3u8 .ts .m4s .vtt .jpg .mp4` files are served, and path traversal is blocked. Byte ranges are supported. With `STORAGE_DRIVER=s3`, playlists are proxied and segments get a `302` to a 5-minute presigned S3/R2 URL. |

`/media` is mounted at the server root, not under `/api`. It has its own rate limit of 1200 requests per minute, because players request segments continuously.

## Watch history (`/watch-history`, Bearer required)

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/` | `?profileId=&limit=` | Newest first. The profile must belong to the logged-in user. |
| POST | `/` | `profileId, contentId, season?, episode?, position, duration` | Upserts one movie or episode. `completed` is set when position reaches 95% of duration. The client sends updates at most every 10 seconds and flushes on pause and page close. |
| DELETE | `/:id` | - | Removes one entry |
| DELETE | `/` | `?profileId=` | Clears a profile's history |

## Content (MongoDB)

### Viewer maturity (parental controls)
Every public content read accepts an optional `Authorization: Bearer` header and `X-Profile-Id`. When the profile belongs to the logged-in user, the server applies its limit:

| Profile | Highest rating shown |
|---|---|
| kids | its parental-control age (3, 7 or 12) |
| family | U/A 13+ |
| adult or guest | A |

`?maxAge=` can only lower the limit, never raise it. A title above the limit returns `403 { code: "RESTRICTED" }`. Episodes above it are still listed with their `age`, so the UI can show them as locked, but playback (`/playback/:key`) is refused. Responses send `Cache-Control: private` and `Vary: Authorization, X-Profile-Id`.

### Public reads
| Method | Path | Notes |
|---|---|---|
| GET | `/movies`, `/tv-shows`, `/web-series` | Query: `category` (slug), `genre` (slug), `language` (code), `year` (`1940` or `1940-1949`), `sort` (`trending`, `newest`, `year-desc`, `year-asc` or `title`), `page`, `limit` (max 100). Returns `{ items, total, page, pages }`. Show summaries include `seasonsCount`, `episodesCount` and `firstEpisode` (the first episode this viewer may watch). |
| GET | `/movies/:slug`, `/tv-shows/:slug`, `/web-series/:slug` | Detail for that type; `404` if the slug belongs to another type |
| GET | `/titles/:slug` | Detail of any type. Shows include `seasons[{number, year, episodes[]}]`. |
| GET | `/titles?ids=a,b,c` | Summaries in the given order (used by Watchlist and Continue Watching) |
| GET | `/titles/:slug/similar` | Up to 12 titles sharing a genre |
| POST | `/titles/:slug/view` | Increments the view counter |
| GET | `/home?seed=a,b` | `{ hero, top10, rows[] }`. `seed` (watchlist plus watched) personalises "Recommended For You". |
| GET | `/kids` | `{ categories, items }`; never above 12+ |
| GET | `/live-channels` | Active channels for this viewer |
| GET | `/filters?type=movie` | `{ categories, genres, languages, decades }`, only options that have content |
| GET | `/genres`, `/languages`, `/categories?section=movie` | Taxonomy. Admins can add `?all=1` to include inactive entries. |

### Admin writes (`admin` or `superadmin`)
| Method | Path | Notes |
|---|---|---|
| POST | `/movies`, `/tv-shows`, `/web-series` | Required: `title`, `year`, `ageRating`, `license`. Movies also need `durationMin`. `genres` and `languages` accept names, slugs or ids. Unknown ones get `400`. Image and video URLs must be `https://` or `/uploads/...` / `/media/...`. Titles start as `draft`. |
| PUT | `/movies/:id`, ... | `:id` is an ObjectId or a slug. Partial update. Set `status: "published"` to publish and `"draft"` to unpublish. |
| DELETE | `/movies/:id`, ... | Shows cascade to their seasons and episodes; watch history for the title is removed |
| POST | `/tv-shows/:id/seasons`, `/web-series/:id/seasons` | `{ number, year?, title? }` |
| PUT / DELETE | `/seasons/:id` | Changing the number updates its episodes; delete cascades to episodes |
| POST | `/seasons/:id/episodes` | `{ number, title, durationMin, ageRating? (default: show's), advisory?, videoKey?, videoUrl?, thumbnail? }` |
| GET / PUT / DELETE | `/episodes/:id` | |
| POST / PUT / DELETE | `/genres`, `/languages`, `/categories`, `/live-channels` | Deleting a genre or language removes it from titles and category filters |

Every write clears the in-memory catalog cache (60-second TTL), so changes show immediately.

## Admin (`/admin/*`, role `admin` or `superadmin`)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/stats` | Users (total, active in the last 30 days, blocked), content counts, views, storage, processing queue, open reports, plus 6-month signups, active viewers and plays |
| GET | `/admin/users?search=&role=&status=&page=` | Paginated user list |
| GET | `/admin/users/:id` | Profiles, active sessions (devices), last 25 watch entries, reviews, report count |
| PATCH | `/admin/users/:id` | **strict**: `name`, `isEmailVerified` and `preferredLanguage` only; roles are managed in the Super Admin panel |
| POST | `/admin/users/:id/block`, `/unblock` | Blocking bumps `tokenVersion` and revokes every session, so the user is logged out immediately |
| DELETE | `/admin/users/:id` | Cascades to profiles, sessions, history, reviews and personal notifications |
| GET | `/admin/titles/:type/:id` | Full editable record (drafts included) with seasons and episodes |
| GET | `/admin/videos` | Processing status, renditions, audio, subtitles, size, and the titles or episodes that use each video |
| POST | `/admin/videos` | multipart: `video`, up to 5 `subtitles` (.vtt), `key`, `title`, `license`, `downloadable`, `replace`, `subtitleLangs` (JSON), `subtitleLabels` (JSON). The file is probed by FFmpeg before it is queued. Returns `202`. Max size `MAX_VIDEO_UPLOAD_MB` (4096). |
| DELETE | `/admin/videos/:key` | Deletes the files and unlinks movies and episodes |
| POST | `/admin/videos/:key/subtitles` | multipart `subtitle` + `lang` + `label`; adds or replaces a WebVTT track on a ready video |
| DELETE | `/admin/videos/:key/subtitles/:lang` | |
| POST | `/admin/uploads/image` | multipart `image` (JPG, PNG or WEBP, max 5 MB, checked by magic bytes) + `kind` (poster, banner or thumbnail). Returns `{ url }`. |
| GET | `/admin/live-channels` | Raw channel records |
| GET / POST / PUT / DELETE | `/admin/ads` | `type` (banner or video) × `placement` (home-banner, pre-roll, mid-roll or post-roll), schedule, priority, skip-after. Served from Phase 10, never to Kids profiles. |
| GET / POST / DELETE | `/admin/notifications` | `audience: all`, or `user` + `userEmail`; `link` must be an in-app path |
| GET / PATCH / DELETE | `/admin/reviews` | `PATCH { status: visible \| hidden }` |
| GET / PATCH | `/admin/reports` | `PATCH { status: open \| resolved \| dismissed, resolutionNote }` |

## Reviews & reports (users)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/titles/:slug/reviews?page=` | optional | Visible reviews, average rating and `mine` |
| PUT | `/titles/:slug/reviews` | Bearer | `{ rating 1-5, text? }`; one review per user per title |
| DELETE | `/titles/:slug/reviews` | Bearer | Deletes my review |
| POST | `/reports` | optional | `{ contentId, reason, details?, episode? }`; 10 per hour per IP |

## RBAC (Phase 8)

Admin APIs need a **module permission** from the admin's role, not just `role: admin`. A Super Admin has every permission.

| Permission | Unlocks |
|---|---|
| `dashboard:view` | `/admin/stats` |
| `content:manage` | title, season and episode writes; admin title lists and edit records |
| `content:publish` | publishing directly; `/admin/approvals` |
| `videos:manage` | `/admin/videos*` |
| `taxonomy:manage` | genres, languages, categories writes |
| `live:manage` | live channel writes, `/admin/live-channels` |
| `users:view` / `users:manage` | user list and detail / edit, block, delete |
| `ads:manage`, `notifications:manage`, `reviews:moderate`, `reports:manage` | the matching modules |

Login, refresh and `/auth/me` return `user.permissions`. A missing permission returns `403`.

**Content approval:** when an admin without `content:publish` sets `status: "published"`, the title is saved as `pending` instead and stored in `review.submittedBy/At`. Publishers then use:

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/approvals` | Pending titles of all types, with the submitter |
| POST | `/admin/approvals/:type/:id/approve` | `{ note? }` → published; the submitter gets a notification |
| POST | `/admin/approvals/:type/:id/reject` | `{ note? }` → back to draft; the submitter gets a notification |

**Audit:** every successful write under `/admin`, `/super` and the content-write routes is stored in `auditlogs`, along with admin logins and failed admin logins. Actions are named like `admin.users.block` or `content.movies.create`. Passwords are never logged.

## Super Admin (`/super/*`, role `superadmin` only)

| Method | Path | Notes |
|---|---|---|
| GET | `/super/permissions` | All 12 permissions with labels |
| GET / POST / PUT / DELETE | `/super/roles` | Default roles (`isSystem`) can be edited but not deleted. A role assigned to an admin cannot be deleted (`409`). |
| GET | `/super/admins` | Admins and super admins with their role and permissions |
| POST | `/super/admins` | `{ email, name?, roleId, notes? }`. Promotes an existing user, or creates a verified account and returns `tempPassword` once. |
| PATCH | `/super/admins/:userId` | `{ roleId?, notes? }` |
| DELETE | `/super/admins/:userId?mode=demote\|delete` | `demote` turns the admin back into a user; `delete` removes the account. Both revoke all sessions. |
| GET / PUT | `/super/settings` | Sections `site`, `ads`, `security` (strict schema). GET also returns read-only environment info, never secrets. |
| POST | `/super/security/logout-all` | Logs every other user out of every device |
| GET | `/super/audit?action=&actor=&from=&to=&page=` | Activity logs, kept 180 days (TTL) |
| GET | `/super/health` | Uptime, memory, CPU, disk, DB ping, stats and collection counts, queue |
| GET | `/super/storage`, POST `/super/storage/cleanup` | Usage report; cleanup removes orphan video folders and temp uploads older than 24 hours |
| GET / POST | `/super/backups` | gzip'd Extended JSON of every collection except `sessions` |
| GET | `/super/backups/:name/download` | Bearer only; the filename is strictly validated |
| DELETE | `/super/backups/:name` | |
| GET | `/super/analytics?days=` | Top views, top plays, completion rate, ratings, reports by reason, daily signups, users by role, profiles by type |
| GET | `/super/analytics/export?type=users\|content` | CSV (UTF-8 BOM, formula-injection safe) |

## Public settings
`GET /settings/public` returns announcement, signups on or off, support email and maintenance state.

**Maintenance mode:** every API except `/health`, `/auth/*`, `/settings/public`, `/admin/*` and `/super/*` returns `503 { code: "MAINTENANCE" }` to everyone who isn't an admin.

**Rate limits:** `security.apiRateLimit` and `security.authRateLimit` are read live from settings, so changes apply without a restart.

## Search (Phase 9)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/search?q=&type=&genre=&language=&year=&record=1` | optional | Matches title, cast, director, genre and language names at word starts ("bun" → Big Buck Bunny), plus episode titles. Returns `{ titles, episodes, people, genres, languages, total }`. Always applies the profile's maturity limit (safe search for Kids). `record=1` (only on Enter or a clicked suggestion) stores the term in the profile's recent searches and in the popular-search counter. |
| GET | `/search/suggest?q=` | optional | Up to 6 titles, 3 people, 2 genres and 2 episodes for the live dropdown; never recorded |
| GET | `/search/popular` | optional | Top 10 terms that returned results; empty for Kids and Family profiles |
| GET / DELETE | `/search/history[?term=]` | Bearer | Last 20 searches of the active profile; delete one or all |

Search endpoints are limited to 120 requests per minute per IP.

## Watchlist (per profile)

| Method | Path | Notes |
|---|---|---|
| GET | `/watchlist[?ids=1]` | `{ ids, items }`; items are filtered by the profile's age limit |
| POST | `/watchlist` | `{ contentId }`, or `{ contentIds: [...] }` to merge a guest list after login (unknown ids are skipped) |
| DELETE | `/watchlist/:id` | |

All of these need Bearer auth plus `X-Profile-Id` (default: the main profile).

## Like / Dislike (per profile)

| Method | Path | Notes |
|---|---|---|
| GET | `/titles/:slug/reaction` | `{ likes, dislikes, mine }`; guests get counts only |
| PUT | `/titles/:slug/reaction` | `{ value: 1 \| -1 \| 0 }`, where 0 removes the reaction |
| GET | `/reactions/liked` | The profile's liked titles |

## User notifications

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | Latest 30 plus `unread`. Includes `audience: all` notifications (from 30 days before the account was created) and the user's own. Notifications above the profile's age limit are hidden. |
| POST | `/notifications/:id/read`, `/notifications/read-all` | |

**Automatic notifications:** publishing a title (directly or through approval) creates "Nayi movie / serial / web series", and adding an episode to a published show creates "Naya episode" with a deep link. Each event is notified once (`ref` dedupe). Deleting the title or episode removes its notification.

## Ads (Phase 10)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/ads/config` | optional | `{ enabled, preRoll, midRoll, postRoll, homeBanner, midRollIntervalMin }` for this viewer. Everything is false for Kids profiles, for profiles below 13, and for guests when "showToGuests" is off. |
| GET | `/ads/serve?placement=pre-roll\|mid-roll\|post-roll\|home-banner` | optional | `{ ad \| null }`. Only active ads within their schedule are served, weighted by priority. Video breaks are capped at `maxAdsPerHour` per viewer. |
| POST | `/ads/:id/event` | optional | `{ type: impression \| click }`; a repeat within 30 minutes is not counted again; 60 per minute |
| POST | `/admin/uploads/ad-video` | `ads:manage` | multipart `video` (MP4/WEBM, at most 50 MB and 2 minutes, verified by FFmpeg) → `{ url }` under `/uploads/ads/` |

The player runs a pre-roll before the content, a mid-roll every `midRollIntervalMin` minutes (at most one per boundary, even after seeking ahead), and a post-roll before the next-episode countdown. During an ad the content stays paused and keyboard shortcuts are ignored. Skip becomes available after `skipAfterSec`. If an ad fails (it is blocked, the file is broken, or it hangs), the content simply continues.

## Phase 10 changes to existing endpoints
- `POST /auth/refresh` and `POST /auth/logout` now **require** the `X-Requested-With: XMLHttpRequest` header (CSRF guard). The client's axios instance sends it automatically.
- `POST /auth/login` returns `429` while an account is locked (8 failed attempts lock it for 15 minutes).
- `POST /admin/uploads/image` also returns `variants`: WebP copies at 480, 960 and 1600 px.
- Notification, announcement and ad URLs are validated more strictly: protocol-relative or backslash paths and URLs with credentials are rejected, and click URLs must be https.
