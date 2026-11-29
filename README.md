# Samsang TV

**Sab Kuch Free, Sab Kuch Apna.** A free OTT streaming platform for Movies, TV Serials, Web Series, Kids Shows and Live TV. It streams only legally licensed or copyright-free content.

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS v4, React Router, Axios, Lucide icons |
| Backend | Node.js, Express, Mongoose, Zod, Helmet, CORS, rate limiting |
| Database | MongoDB Atlas |
| Video | HLS via FFmpeg, Cloudflare R2 / S3 and a CDN (Phase 5) |
| Deploy | Vercel (client), Render (server) |

## Project structure

```
client/          React app (Vite)
  src/config/brand.js   all branding text in one place
server/          Express REST API
  config/ controllers/ middleware/ models/ routes/ services/ utils/ uploads/
docs/            API & database documentation (grows each phase)
```

## Getting started

```bash
npm install                     # installs root, client and server (npm workspaces)
cp server/.env.example server/.env   # then fill in MONGODB_URI
npm run dev                     # API on :5000, web on :5173
```

Open http://localhost:5173. The home page shows the live API and database status.

### MongoDB Atlas setup
1. Create a free cluster at https://www.mongodb.com/cloud/atlas.
2. Go to **Database Access** and add a user with a strong password.
3. Go to **Network Access** and add your IP (use `0.0.0.0/0` only for Render).
4. Go to **Connect > Drivers**, copy the URI, add the DB name `samsang_tv` and paste it into `server/.env` as `MONGODB_URI`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Runs server and client together |
| `npm run dev:server` / `npm run dev:client` | Runs one of them |
| `npm run build` | Production build of the client |
| `npm start` | Starts the API in production mode |
| `npm test` | Server API tests + client unit tests (78 tests, no servers needed) |
| `npm run test:e2e` | Playwright browser tests incl. mobile / tablet / laptop / TV layouts (99 tests) |

## Local development database
If `MONGODB_URI` is empty, `npm run dev` starts a local MongoDB automatically (data is kept in `server/.devdb`, which is git-ignored). The first start downloads the MongoDB binary (~100 MB). Set `MONGODB_URI` to use Atlas instead.

## Content database
All movies, shows, episodes, categories, genres, languages and live channels live in MongoDB. On first start the starter catalog (Creative Commons and public-domain titles only) is loaded automatically.

```bash
npm run seed -w server            # add anything missing (keeps admin edits)
npm run seed -w server -- --force # rewrite the seed titles from server/seed/data
```

## Admin panel
Log in as an admin or super admin and open **/admin**. From there you can manage Movies, TV Serials and Web Series (drafts, publishing, seasons and episodes), upload videos (FFmpeg processing with live status) and subtitles, and manage categories, genres, languages, Live TV, users (block, unblock, delete, activity), ads, notifications, reviews and content reports.

## Super Admin
On startup, if no super admin exists, one is created from `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` in `server/.env`.

Open **/super-admin** to:
- create admins and assign them roles (Content Manager, Moderator, Marketing, ... or your own), and edit the permissions of each role
- approve content from admins who cannot publish
- manage website, ads, API and security settings (maintenance mode, signups, announcement banner, rate limits)
- manage storage and database backups
- review activity logs, system health and analytics (with CSV export)

Admins only see and can call the modules their role allows.

## Email
Without `SMTP_HOST`, verification and reset links are printed in the server console and shown on screen (development only). For real email, use any SMTP provider (Brevo, Resend, Mailgun, Gmail app password) and fill in the `SMTP_*` values.

## Video pipeline (FFmpeg → HLS)
FFmpeg ships with the server (`ffmpeg-static`), so nothing needs to be installed.

```bash
# 40-second generated test video: 4 qualities, Hindi + English audio, 2 subtitle tracks, MP4 download
npm run video:test -w server            # then open http://localhost:5173/watch/player-test

# Process your own legally licensed file
npm run video:process -w server -- --input movie.mp4 --key my-movie --title "My Movie"   --sub "hi:Hindi:subs/hi.vtt" --sub "en:English:subs/en.vtt" --license "CC BY 4.0" [--downloadable]
```

The output is stored in `server/media-store/` by default. To use Cloudflare R2 or AWS S3, set `STORAGE_DRIVER=s3` and the `S3_*` values. Put a CDN in front of the bucket and the API. Playback always goes through signed, expiring `/media/<token>/` URLs.

## Dev cleanup
After automated test runs: `npm run cleanup:dev -w server -- --reset-search` removes notifications whose title was deleted and clears popular-search counters.

## Docs
- [API reference](docs/API.md)
- [Database schema](docs/DATABASE.md)
- [Security & performance](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Deployment (GitHub, Render, Vercel, Atlas, R2)](docs/DEPLOYMENT.md)

## Security
Never commit `.env` files (they are git-ignored). Only `.env.example` files with empty values belong in git.
