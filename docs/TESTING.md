# Testing

| Command | What it runs | Needs |
|---|---|---|
| `npm test` | Server API tests + client unit tests | nothing (servers not needed) |
| `npm run test -w server` | 46 API / integration tests (`server/tests/*.test.js`) | - |
| `npm run test -w client` | 32 unit tests (`client/src/tests/*.test.js`, Vitest) | - |
| `npm run test:e2e` | 99 browser tests (Playwright, real Google Chrome) | `npm run dev` running (or it is started for you) |
| `npm run test:all` | everything above | - |

## Server tests (`node:test` + supertest)
- Every test file starts its **own throw-away in-memory MongoDB**, so the dev database (`server/.devdb`) is never touched. The cached mongod binary from `node_modules/.cache` is reused, so nothing is downloaded.
- Seeds the real starter catalog, roles and settings, then calls the real Express app.
- Coverage:
  - **auth:** register and validation, login, NoSQL injection, email verification, refresh rotation, the 30 s two-tab grace window, reuse detection, logout, CSRF header, logout-all, password reset, account lockout, blocked users
  - **catalog:** browse filters and pagination, show detail, home, kids and live; parental controls (kids limits, foreign profile ids, `maxAge`); search (word-start, people, episodes, regex escaping, safe search, history recording)
  - **admin:** RBAC (users vs admins vs roles), the Content Manager limits, strict user edit, protecting the Super Admin, the content lifecycle, the approval queue and notifications, the audit log, maintenance mode, closing signups, settings validation, backups
  - **personal:** watchlist (per profile, guest merge, age filter), reactions, watch history ownership, automatic notifications (kids filter, no duplicates, removal on delete), link validation, ad rules (switch, kids, schedule, frequency cap), signed media URLs (tampering, traversal, download licence)

## Client unit tests (Vitest)
`safePath` (open-redirect guard), formatting, player quality labels and options, time format, track labels, age ratings, episode lists and next/previous with parental limits, and the per-profile progress store (merge, version, invalid input).

## End-to-end tests (Playwright)
- `e2e/viewer.spec.js`:
  - **Guest:** home, filters in the URL, seasons, search with keyboard, HLS player plus the quality switch, Kids Zone, login redirect
  - **Logged-in viewer:** watchlist, like and Liked Videos, the notification bell, Kids profile redirect and blocking
- `e2e/admin.spec.js`: every Admin and Super Admin page opens; create a series, add a season and episode, publish, see it on the site, delete it; the announcement banner reaches visitors.
- `e2e/responsive.spec.js`: 21 pages on **mobile (Pixel 7), tablet (820 px), laptop (1366 px) and TV (1920 px)**. It fails if any page scrolls sideways, if an element sticks out of the screen, or on any page error. It saves full-page screenshots in `e2e/.results/screens/<size>/` for visual review.
- `e2e/global-setup.js` logs in once per role (the Super Admin from `server/.env`, plus a dedicated `e2e.viewer@example.com` account) and stores the session. Because refresh tokens rotate, `e2e/session.js` saves the rotated cookie after each test.
- Reports: `e2e/.report/index.html` (HTML), plus traces and screenshots of failures in `e2e/.results/`.

## Bugs found and fixed in Phase 11
| Bug | Fix |
|---|---|
| **Two tabs, or a page load racing a request, refreshing at the same moment logged the user out.** Reuse detection treated the second refresh as theft. | Rotation is now atomic. A token rotated less than 30 s ago, in a chain that is still alive, counts as concurrent, not stolen. Logout, logout-all and password reset never get this grace. |
| **The dev API restarted at random** (on Windows, files changing under `server/.devdb`, uploads and media triggered `node --watch`). This caused occasional 500 and 429 errors during development. | `npm run dev` now watches only the source folders (`--watch-path`). |
| **On phones, the admin tables pushed the Edit / Delete / Publish buttons off-screen.** | Secondary columns (genres, video, views, email status, last login, linked to) are hidden below 768 px. |
| **Top 10 row:** the first big number was clipped at the left edge. | Added padding before the first item. |
| Test runs printed every request and email. | Request logging is only on in development, and dev emails are silent in tests. |
