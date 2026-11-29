# Samsang TV: security and performance

This document summarises the controls in place after Phase 10 and what still needs to be done when the app goes to production.

## Authentication and sessions
- Passwords are hashed with **bcrypt** (12 rounds). They must be 8 to 72 characters and contain a letter and a number.
- The **access token** is a JWT (HS256 only) valid for 15 minutes and kept in memory only. It carries `tokenVersion`, so a password change, password reset, block, demotion or "logout everywhere" invalidates every token immediately.
- The **refresh token** is an opaque random value stored as a SHA-256 hash in the `sessions` collection. It travels in an **httpOnly** cookie scoped to `/api/auth`. It rotates on every use, and if an old token is reused the whole login chain is revoked.
- **CSRF:** `/auth/refresh` and `/auth/logout` require the `X-Requested-With: XMLHttpRequest` header. This forces a CORS preflight, which only allow-listed origins pass. This matters once the cookie is `SameSite=None` (client on Vercel, API on Render).
- **Brute force:**
  - Login, register, password reset and the parental gate are limited per IP (default 20 per 15 minutes, adjustable in Super Admin → Security).
  - **Per account:** 8 wrong passwords lock the account for 15 minutes. The lock is written to the activity log as `auth.account_locked`, and a password reset clears it.
  - Login responses take about the same time whether or not the email exists (a dummy bcrypt comparison runs for unknown emails).
- Password reset and email verification tokens are random, stored only as hashes, expire after 30 minutes and 24 hours respectively, and can be used once. "Forgot password" gives the same answer for unknown emails.

## Authorization
- Roles are `user`, `admin` and `superadmin`. Admins also hold module permissions through roles (`content:manage`, `users:manage`, ...). **Every admin route checks the permission on the server**, and the UI only hides what the server would refuse anyway.
- An admin cannot block or delete themselves or a Super Admin, or manage other admins. Role changes only happen in the Super Admin panel, and the admin user-edit schema is strict.
- **IDOR:** profiles, watch history, watchlist, reactions and search history are always looked up together with the logged-in user's id.
- **Parental controls** are enforced by the server. The `X-Profile-Id` header is only trusted when that profile belongs to the logged-in user. Kids profiles never receive titles, episodes, search results, notifications or ads above their age, and `?maxAge` can only lower the limit.

## Input handling
- Every request body and query is validated with **Zod 4**. Unknown keys are stripped, or rejected where the schema is `strict`.
- `express-mongo-sanitize` removes `$` and `.` operators from input (NoSQL injection). Search terms are regex-escaped.
- JSON bodies are limited to 1 MB. Upload limits: avatars 2 MB, images 5 MB, ad videos 50 MB / 2 minutes, videos `maxUploadMb` (default 4 GB).
- **Uploads:** images are checked by their magic bytes (not their extension), and videos must be readable by FFmpeg before they are accepted. Uploads get random file names, are served with `nosniff`, and only allow-listed extensions are served.
- **Links:**
  - In-app links (notifications, announcements) must be same-app paths. Protocol-relative `//host` and backslash forms are rejected on the server, and the client checks again with `safePath()`.
  - External URLs must be `https://` without credentials.
  - Advertiser links open with `rel="noopener noreferrer sponsored"`.
- CSV exports neutralise spreadsheet formulas (`=`, `+`, `-`, `@` prefixes).
- React escapes all output, and the code base has no `dangerouslySetInnerHTML` or `eval`.

## Media protection
- HLS video is served through **signed, expiring URLs** (`/media/<HMAC token>/…`, default lifetime 6 hours). The token is checked on every playlist and segment request. Path traversal is blocked, and the MP4 download is only served when the licence allows it.
- With S3 or R2, segments are redirected to presigned URLs valid for 5 minutes.

## Transport and headers
- **Helmet** sets the security headers (CSP for API responses, HSTS in production, nosniff, frame-ancestors and more).
- **CORS** only accepts the origins listed in `CLIENT_URL`, with credentials.
- `trust proxy` is set for correct client IPs behind Render or Vercel.
- The API (1000 requests per 15 minutes per IP by default), media (1200 per minute) and search (120 per minute) each have their own rate limit.

## Monitoring and audit
- Every admin and super admin write, every admin login, failed admin login and account lock is stored in `auditlogs` for 180 days. Passwords and tokens are never logged.
- System Health shows the database, memory, disk and the video queue.

## Dependencies
- `npm audit` reports **0 vulnerabilities** after Phase 10, which upgraded nodemailer to 10, zod to 4 and react-router-dom to 7.
- Run `npm audit` in CI and before every deploy.

## Performance
- **Code splitting:** every page is a lazy chunk, and hls.js (about 600 kB) loads only on the player pages. React, the router, axios and the icons are separate, long-cached vendor chunks. The app's own code is about 61 kB (18 kB gzipped).
- **Images:** uploads get WebP copies at 480, 960 and 1600 px. Posters use `srcset` + `sizes`, `loading="lazy"` and `decoding="async"`. Uploads are cached for 30 days with `immutable`.
- **API:** gzip compression is on. Catalog reads use a 60-second server-side cache that is cleared on every write. Browsers revalidate with ETag (`no-cache`), so admin changes appear immediately while unchanged data comes back as a cheap 304. Responses vary by `Authorization` and `X-Profile-Id` so profiles never share cached data.
- **Database:** compound indexes cover browse (`status, unlisted, minAge, trendingScore`), episodes (`show, seasonNumber, number`), history (`profile, lastWatchedAt`) and the per-profile unique keys. TTL indexes expire sessions and audit logs.
- **Pagination** is used on every list (browse, users, reviews, reports, audit).
- **Video:** adaptive HLS (360p to 1080p, capped to the player size), segments cached by the browser for the lifetime of the signed URL, and a CDN in front of R2/S3 in production.

## Before going live (Phase 12)
- Set strong, unique `JWT_ACCESS_SECRET` and `MEDIA_SIGNING_SECRET` values (at least 32 characters), set `COOKIE_SAMESITE=none` and use HTTPS everywhere.
- Add the client's security headers (CSP, HSTS, Referrer-Policy, Permissions-Policy) in `vercel.json`.
- Use MongoDB Atlas with IP allow-listing and automatic backups. Use an SMTP provider for real emails.
- If more than one API instance runs, move the in-memory caches (catalog cache, rate limits, ad frequency caps, video queue) to Redis.
