# ULSAVAMUNDO

A simple, community-powered festival tracker for Kerala: a map-first site that shows the ulsavams, poorams, velas and perunnals celebrated at the state's temples and churches, with the date and the place for each — contributed by the community and checked by hand before publishing.

The map is the landing page. There are no accounts, no editorial sections and no long descriptions: visitors see a 3D district map of Kerala with pins for upcoming editions, upcoming dates with names and places, and a short form to add an ulsavam or perunnal. The application is a monorepo: a React/TypeScript front end (Three.js on the home and district maps, Leaflet on taluk and place maps) and a Fastify/PostgreSQL/PostGIS API with a private single-owner moderation panel. Everything visitors see comes from a real database record; nothing is auto-published.

---

## What is inside

**Public site**

| Page | Path | What it does |
| --- | --- | --- |
| Map (home) | `/` (also `/map`) | 3D district map of Kerala with pins for upcoming editions; South Kerala / North Kerala switch (South default, seven districts each); district popups; a compact upcoming list (name, date, place) with search |
| District page | `/districts/:slug` | Focused 3D map of the district's taluks and taluk links; temples, churches and festivals are listed on the taluk pages |
| Taluk page | `/taluks/:id` | Map and list of the taluk's places with a published ulsavam or perunnal |
| Institution page | `/institutions/:slug` | Name (incl. Malayalam), type, place, map, and its festivals with next dates (no photos: photos are shown on festival pages only) |
| Festival page | `/festivals/:slug` | Dates by year (no descriptions), next date, main day, place, map, photos and sources |
| Upcoming | `/upcoming` | Chronological feed grouped by month, with optional date/tradition/district filters |
| Calendar | `/calendar` | Month-by-month view of upcoming dates |
| Search | `/search` | Full-text search over festivals and institutions (`noindex`) |
| Contribute | `/contribute` | No-account form to add an ulsavam or perunnal: name, date, place (search a listed temple or church, or choose Not listed yet to add a new one with a map pin) and one optional festival photo; queued for hand review |
| Privacy notice | `/privacy` | Bilingual (English/Malayalam) notice of what the site stores, the cookies and local storage it uses, and how to ask for a correction or removal |
| Terms of use | `/terms` | Bilingual terms for using the site and contributing dates, text and photos |
| About | `/about` | How the dataset is built, its sources and its limits |
| Private owner panel | `/admin/*` | Moderation queue, institutions, festivals, editions, festival photos, audit log, security settings. Never linked from the public site, excluded from search engines |

`/explore` offers an alternative browse view. The old 3D route `/map3d` redirects to `/`. Search and 404 pages are kept out of search engines (`noindex, nofollow`).

**Data model**

`district → taluk → institution (temple / church) → festival → festival edition`

* Districts and taluks are real Census geometries (PostGIS `geometry(MultiPolygon, 4326)`); districts carry Kerala names, headquarters, area and Malayalam labels.
* Institutions are linked to the correct taluk by their coordinates (`ST_Contains` / nearest fallback), not by hand-entered names.
* A festival can have many annual editions. Each edition stores its own `start_date`, `end_date`, `main_day`, `year`, `source_url`/`source_label`, `notes` and `last_verified_at`. **Dates are never carried over from one year to the next**: a year without a confirmed date simply has no edition until one is verified.
* The database still holds Wikidata descriptions, programmes and similar fields, but the public UI deliberately does not display them.

**Seeded dataset in this repository**

* 14 districts, 61 taluks, **14,864 institutions** (9,187 temples, 5,677 churches; 978 with Wikidata links) built from an OpenStreetMap places-of-worship extract merged with Wikidata.
* 7 curated festivals and 10 verified editions (see `data/seed/festivals.curated.json`): Thrissur Pooram, Attukal Pongala, Sabarimala Mandala Pooja, Makaravilakku, Kalpathy Ratholsavam, Manarcad Perunnal and Oachira Parabrahma Temple Festival, each with the source that verified its dates. Where dates have not been announced (e.g. Makaravilakku 2027, Oachira), no edition exists yet and the page says so instead of guessing.
* 16 festival photos published from Wikimedia Commons, stored with author, licence and source URL, re-encoded to WebP (full / medium / thumb). Temples and churches carry no photos; images appear on festival pages and festival cards only.

---

## Repository layout

```
ulsavam-kerala/
├─ apps/
│  ├─ api/                     Fastify + TypeScript REST API (also serves the built web app)
│  │  ├─ migrations/001_init.sql, 002_drop_institution_photos.sql
│  │  ├─ src/config.ts         env loading & validation
│  │  ├─ src/app.ts            helmet/CSP, rate limit, sitemap.xml, robots.txt, static assets/media, SPA fallback, error envelope
│  │  ├─ src/routes/public/    geo, institutions, festivals, discovery, search, meta, submissions
│  │  ├─ src/routes/admin/     auth, dashboard, submissions (moderation), institutions, festivals, audit, security
│  │  ├─ src/lib/              admin-auth (argon2, TOTP, WebAuthn, sessions, CIDR), moderation, storage (local/S3),
│  │  │                        duplicates, schemas, core helpers
│  │  └─ src/scripts/          migrate.ts, seed.ts, create-admin.ts
│  └─ web/                     React 18 + Vite 5 + Tailwind + Three.js (home map) + Leaflet (places maps)
│     ├─ src/pages/            public pages (home, district, taluk, institution, festival, upcoming, calendar, search, explore, about, contribute, privacy, terms)
│     ├─ src/admin/            private owner panel (lazy-loaded chunk; Recharts)
│     ├─ src/components/       KeralaMap3D, PlacesMap, FestivalMap, PhotoGallery, HeaderCalendar, Layout, cards, UI primitives
│     ├─ src/lib/              API client, hooks, meta (head tags + JSON-LD), i18n, theme, map config, types
│     ├─ public/               favicon.svg, icon-192/512.png, apple-touch-icon.png, og-image.png, site.webmanifest, robots.txt, theme-boot.js
│     └─ .env.example          optional tile-server override
├─ data/
│  ├─ raw/                     source extracts (geo, OSM worship places, Wikidata, Wikipedia extracts)
│  ├─ seed/festivals.curated.json   verified festivals & editions with sources
│  ├─ seed/photos.json         photo manifest (festival images, licences, keys)
│  └─ scripts/                 data collection / photo import scripts used to build the seed
├─ scripts/db.mjs              portable local PostgreSQL 16 + PostGIS runtime manager
├─ tests/smoke.mjs             end-to-end API smoke test (100 checks)
└─ .runtime/                   local-only runtime (portable Postgres, logs, test helpers) — gitignored
```

---

## Tech stack

* **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS, Three.js + `@react-three/fiber` + `@react-three/drei` (home and district 3D map), Leaflet + `leaflet.markercluster` (taluk, institution and festival maps), Framer Motion, Zustand, Recharts (admin charts), `@simplewebauthn/browser`. Instrument Sans and Noto Sans Malayalam are self-hosted via Fontsource.
* **Backend:** Node.js 20+, TypeScript (ESM), Fastify 5, Zod, `pg`, PostGIS, `sharp` (WebP re-encoding, EXIF/GPS stripping).
* **Security:** `@node-rs/argon2` (argon2id), `otplib` (TOTP), `@simplewebauthn/server` (passkeys), `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/cookie`.
* **Storage:** local disk by default; S3-compatible object storage (`@aws-sdk/client-s3`) or Supabase Storage (Storage REST API with a server-only secret key) for production.

---

## Quick start (local)

Requirements: Node.js ≥ 20 and npm. The repository ships a portable PostgreSQL 16.4 + PostGIS 3.7 runtime under `.runtime/pg` for Windows; on other systems or if that folder is missing, use any PostgreSQL 14+ with PostGIS and point `DATABASE_URL` at it.

```powershell
# 1. install dependencies
npm install

# 2. start the local PostgreSQL + PostGIS runtime on 127.0.0.1:5433 (database ulsavam_kerala, user ulsavam)
npm run db:start

# 3. create apps/api/.env from apps/api/.env.example and fill it in.
#    For local development:
#      NODE_ENV=development
#      DATABASE_URL=postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala
#      PUBLIC_ORIGIN=http://localhost:5173
#      WEBAUTHN_ORIGINS=http://localhost:5173,http://localhost:8787
#      WEBAUTHN_RP_ID=localhost
#      IP_HASH_SALT / APP_ENCRYPTION_KEY = fresh random values (see .env.example for the command)
#      STORAGE_DRIVER=local, STORAGE_DIR=storage, MEDIA_BASE_URL=/media
#      ADMIN_COOKIE_SECURE=false
#      TRUST_PROXY=false

# 4. schema + seed (geography, 14,864 institutions, curated festivals, photos)
npm run db:migrate
npm run db:seed

# 5. create the single owner account (prompts for username, password, and TOTP enrolment)
npm run admin:create
```

Run in development:

```powershell
npm run dev        # API on http://127.0.0.1:8787 (tsx watch) + Vite on http://localhost:5173
```

Or run the production build served by the API (single origin):

```powershell
npm run build      # builds apps/api (tsc → dist) and apps/web (vite → dist)
npm start          # node dist/index.js → http://localhost:8787
```

The owner panel is at `/admin` by default, or at `/<ADMIN_PATH>` when `ADMIN_PATH` is set (API under `/api/<ADMIN_PATH>`). There is no default account and no public registration.

### Local database manager

`scripts/db.mjs` (also available as `npm run db:start | db:stop | db:status`) manages the portable cluster in `.runtime/pgdata` on `127.0.0.1:5433` with trust auth on loopback only. Never expose it to a network; production should use a managed PostgreSQL/PostGIS service.

`db:seed` is idempotent: it resets geography, institutions, curated festivals/editions and re-attaches seeded photos. Admin edits made to seeded records are overwritten by a re-seed.

---

## Data & seeding

| Asset | Source | Notes |
| --- | --- | --- |
| `data/raw/geo/district.geojson`, `taluk.geojson` | Census of India district/taluk boundaries | 14 districts, 61 taluks; normalised with `ST_MakeValid` / `ST_Multi` during seed |
| `data/raw/osm/worship.json` | OpenStreetMap Overpass extract (`amenity=place_of_worship`, religion=hindu/christian) | 15,000 records; de-duplicated to 14,493 |
| `data/raw/wikidata/institutions.json` | Wikidata (QLever) | 1,027 entries with official names, coordinates, descriptions, websites, Wikidata QIDs; merged with OSM |
| `data/raw/wiki_extracts.json` | Wikipedia / Wikimedia Commons | Descriptions and attribution metadata |
| `data/seed/festivals.curated.json` | Hand-curated from published news sources | Each edition lists a `source_url`; no date is entered without a source |
| `data/seed/photos.json` | Wikimedia Commons | 16 file entries (festival photos only); every file is re-encoded by `sharp` to WebP full/medium/thumb and stripped of metadata |

Images are optimised at upload/import into three WebP variants (`full`, `medium`, `thumb`); only keys are stored in the database, binaries live in object storage (or `apps/api/storage` locally). Public URLs are served from `MEDIA_BASE_URL` (`/media` by default). Photos belong to festivals only; there is no institution photo table. Uploads sent with a festival submission go to a private `staging/` area and only move to the public prefix when an admin approves them.

Photo manifest format (`data/seed/photos.json`): `{ items: [ { kind: 'festival', festival_slug, storage_key, medium_key, thumb_key, width, height, caption, attribution, license, source_url } ] }`.

> Some curated festivals (e.g. Attukal Pongala, Thrissur Pooram) could not be matched to a freely licensed image on Commons at import time, and their pages show an honest "no photograph yet" state instead of a placeholder.

---

## API overview

Base URL: `/api`. Health check: `GET /api/health`. Errors use one envelope: `{ "error": { "code": "...", "message": "...", "details"?: { field: "message" } } }`.

**Public (`/api/v1`)**

| Area | Endpoints |
| --- | --- |
| Geography | `GET /geo/districts` (GeoJSON + per-district counts & next edition), `GET /geo/districts/:slug` (district, taluks, upcoming, institutions, points), `GET /geo/taluks/:id`, `GET /geo/divisions` |
| Institutions | `GET /institutions` (filters: district, taluk, type, q, has_festivals, sort, pagination), `GET /institutions/:slug` (festivals, upcoming/past editions, nearby, map link; no photos) |
| Festivals | `GET /festivals` (when=today/upcoming, district, taluk, category, from/to, pagination), `GET /festivals/calendar?from&to`, `GET /festivals/:slug` (editions grouped, photos, siblings) |
| Discovery | `GET /discovery/overview` (totals, today/week/month windows, categories, upcoming, monthly counts), `GET /discovery/upcoming` |
| Search & meta | `GET /search?q=`, `GET /meta` (categories, institution types, correction fields, upload limits) |
| Contributions | `POST /submissions` (multipart: `kind`, `payload`, optional single `photos` file for festival submissions) → `201 { status: "pending", kind, photo_count, duplicate_warning, message }` |

All submissions are stored in separate pending tables (`community_submissions`, `submission_photos`) and never appear publicly until approved.

**Owner panel (`/api/admin`, or `/api/<ADMIN_PATH>`)** — every route requires the owner session cookie; mutations additionally require `X-CSRF-Token`. Nothing here is reachable from public endpoints.

* Auth: `GET status`, `POST login/password`, `POST login/totp`, `POST login/webauthn/options`, `POST login/webauthn/verify`, `POST logout`, `GET me`
* Second factors: `POST auth/2fa/setup|enable|disable`, `POST auth/password`, `GET auth/passkeys`, `POST auth/passkeys/options|verify`, `DELETE auth/passkeys/:id`
* Moderation: `GET submissions` (status/kind/search/page), `GET submissions/:id` (payload, current record, staged photos, duplicate matches), `POST submissions/:id/review` (`approve` | `needs_info` | `reject`; approve supports per-photo decisions for festival submissions, edits via `overrides`, and merging a duplicate into an existing institution), staged photo preview `GET submissions/:id/photos/:photoId/:variant`
* Dataset: `GET dashboard`, `GET/POST/PATCH institutions`, `GET/POST/PATCH festivals`, editions CRUD, festival photo upload/delete/reorder/set-primary, `GET audit`, `GET security/overview` and session revocation

### Moderation workflow

1. Visitor submits a form (validated with Zod, route and per-IP rate limits, image validation & re-encoding, duplicate scoring against existing records). It is queued for hand review.
2. Submission sits as `pending`. A duplicate warning is advisory and shown to the moderator; it never blocks or auto-publishes.
3. Owner reviews the record in the owner panel — details, source note, duplicate list, photos — and chooses **Approve & publish**, **Needs more info** (note required), or **Reject** (note kept in the moderation record). Approval is the only code path that creates or changes public data, and it runs in a transaction; rejected/needs-info submissions never touch public tables.
4. Approving an institution derives its taluk from the pin if missing and records an audit-log entry. Photos are published only for festival submissions (a file uploaded with a new-institution submission is ignored). Corrections and date updates are applied field-by-field with previous values kept for review.

---

## SEO, sharing & legal pages

* **Per-page head:** `apps/web/src/lib/meta.ts` exposes `usePageMeta({ title, description, path, image, type, noindex, jsonLd })`, used by every public page. It upserts the title, description, canonical link, robots, Open Graph and Twitter tags, and one `application/ld+json` graph. Default pages use `index, follow, max-image-preview:large, max-snippet:-1`; search and 404 pages use `noindex, nofollow` and carry no canonical.
* **Structured data:** WebSite + SearchAction on the home page; AdministrativeArea + BreadcrumbList on district and taluk pages; HinduTemple or Church with address, geo coordinates and breadcrumbs on institution pages; Festival with the real upcoming edition (only when one exists) and PlaceOfWorship location on festival pages; WebPage + BreadcrumbList on Privacy and Terms.
* **Crawlable shell:** `apps/web/index.html` carries default tags with absolute URLs written as `__PUBLIC_ORIGIN__`. Vite replaces it while serving in dev; in production the API fills it per request from `PUBLIC_ORIGIN`, so crawlers that do not run JavaScript still see absolute canonical and Open Graph URLs. Unknown paths return the SPA shell with a real `404` status; the owner panel path is served `no-store` with `X-Robots-Tag: noindex, nofollow, noarchive` and a small `ulsavam-admin` meta tag that mounts the admin routes only on that HTML. Public pages never carry that tag or link the panel path.
* **`GET /sitemap.xml`:** generated from the live database (static pages, districts, taluks, published festivals, and published institutions that have a published festival), cached one hour in memory with ETag + `304` revalidation and absolute `PUBLIC_ORIGIN` URLs. Institutions without a published festival are left out of the sitemap to keep it focused.
* **`GET /robots.txt`:** generated by the API from `PUBLIC_ORIGIN` (allows public pages, disallows `/api/` and, only when the default path is in use, `/admin` and `/admin/`; a custom `ADMIN_PATH` is never listed because robots.txt is public). A static `apps/web/public/robots.txt` covers Vite dev.
* **Brand assets:** `og-image.png` (1200×630 card drawn from the real district geometry with pins for the busiest districts), `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon.svg` and `site.webmanifest` in `apps/web/public`.
* **Legal pages:** bilingual `/privacy` and `/terms` describe what the site actually does: local storage keys (`ulsavam-theme`, `ulsavam-lang`), the owner-only `ulsavam_admin` cookie scoped to the private owner API path, no analytics and no third-party scripts, submission fields (name and contact if given, salted IP hash, user agent, source note and payload), rate-limit records, festival photo re-encoding to WebP with EXIF/GPS stripped and originals not kept, festival photos staged until approved and shown on festival pages only, OpenStreetMap tile requests on map pages, Google Maps opened only on click, and the `/contribute` route for corrections or removal. Both are linked from the footer and from the Contribute consent line.

---

## Owner security

* **Single account.** `admin:create` refuses to run if an owner exists, and refuses to write a remote database while `APP_ENCRYPTION_KEY` is still the local development key. No registration route exists. When creating the owner for a hosted database, set `APP_ENCRYPTION_KEY` in the terminal to the same value the production server uses, otherwise the server cannot decrypt the TOTP secret and every sign-in code is rejected.
* **Passwords** hashed with argon2id; minimum 12 characters with mixed character types; changing the password revokes all sessions.
* **Sessions:** random 256-bit tokens stored hashed, `HttpOnly`, `SameSite=Strict`, `Secure` in production, scoped to `/api/<ADMIN_PATH>` so the cookie is never sent to public pages or media. Absolute TTL (`ADMIN_SESSION_TTL_HOURS`, default 8h) plus an idle timeout (`ADMIN_SESSION_IDLE_MINUTES`, default 60 min). The CSRF token is returned only to the signed-in client and kept in memory by the frontend; it is required in `X-CSRF-Token` on every mutation and compared in constant time. If a session ends mid-use, the admin UI drops its state and returns to the sign-in screen on the next request.
* **Same-origin enforcement:** on top of SameSite cookies and CSRF tokens, the admin API rejects cross-site browser requests (mismatched `Origin` or `Sec-Fetch-Site`) with `403 bad_origin`, including the login endpoints.
* **Two-factor:** TOTP (RFC 6238, ±1 step window) is required by default at owner creation. Secrets are encrypted at rest with AES-256-GCM using `APP_ENCRYPTION_KEY`; TOTP replay is blocked by storing the last used time-step. Passkeys (WebAuthn, user verification required) can be added from **Admin → Security** and used as the second factor; discoverable credentials are bound to `WEBAUTHN_RP_ID` and only accepted from `WEBAUTHN_ORIGINS`. A non-increasing signature counter on a registered passkey is rejected as a possible cloned authenticator.
* **Brute-force protection:** per-IP throttling on login, challenge and security endpoints, per-challenge attempt limits, and account lockout after `ADMIN_MAX_FAILED_LOGINS` failures for `ADMIN_LOCKOUT_MINUTES`. Failed attempts are audit-logged. The public auth status endpoint does not reveal the username.
* **Network gate:** optionally set `ADMIN_ALLOWED_CIDRS` (e.g. `10.8.0.0/24` for a VPN) so the owner UI and admin API only respond to those client addresses. It is an extra layer on top of authentication, never a replacement. Configure `TRUST_PROXY` correctly (default `loopback` in production) so client IPs cannot be spoofed via `X-Forwarded-For`.
* **Headers & caching:** Helmet with a strict CSP (`script-src 'self'`, `frame-ancestors 'none'`), `Permissions-Policy` disabling camera/microphone/location, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` on admin responses. The SPA HTML for the owner panel path is served with `no-store` + `noindex` and respects the network gate. `GET /robots.txt` disallows `/api/` (and `/admin` only for the default path, never a custom slug); search and 404 routes set `noindex, nofollow`. Root static assets are served with `Cache-Control: no-cache`; hashed `/assets/*` and `/media/*` are immutable for 30 days. Admin media previews only accept safe storage keys (never `staging/` or traversal paths).
* **Production guards:** in production the server refuses to start with dev secrets (`IP_HASH_SALT`, `APP_ENCRYPTION_KEY`), the development owner password or TOTP secret, non-HTTPS origins, insecure cookies, `TRUST_PROXY=true`, malformed `ADMIN_ALLOWED_CIDRS` or an invalid or reserved `ADMIN_PATH`. Password/TOTP/passkey changes revoke every other session.
* **Audit log:** every sign-in, failed attempt, moderation decision, dataset edit, festival photo change and security change is appended with actor and timestamp.
* **Contributor privacy:** submitter contact details are never shown publicly; IPs are stored only as an HMAC hash (`IP_HASH_SALT`).

---

## Configuration

`apps/api/.env` (see `apps/api/.env.example` for commented descriptions):

| Variable | Purpose |
| --- | --- |
| `NODE_ENV`, `HOST`, `PORT` | Runtime mode; API listens on `HOST:PORT` (default `127.0.0.1:8787`) |
| `TRUST_PROXY` | Proxy trust for client IPs: `false` (default dev), `loopback` (default prod), or explicit IP/CIDR list |
| `DATABASE_URL` | PostgreSQL + PostGIS connection string |
| `PUBLIC_ORIGIN` | Public origin of the site (used in links/embeds) |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGINS` | Passkey relying-party configuration |
| `IP_HASH_SALT` | 48-hex-char salt for IP hashing |
| `APP_ENCRYPTION_KEY` | Base64 32-byte key encrypting TOTP secrets |
| `STORAGE_DRIVER` | `local`, `s3` or `supabase` |
| `STORAGE_DIR`, `MEDIA_BASE_URL` | Local storage root (relative to `apps/api`) and public media prefix |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | S3-compatible object storage settings |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET` | Supabase Storage settings when `STORAGE_DRIVER=supabase` (public bucket, default `ulsavam-media`; `MEDIA_BASE_URL` is then `https://<ref>.supabase.co/storage/v1/object/public/<bucket>`) |
| `ADMIN_PATH` | Secret owner-panel URL segment: UI at `/<ADMIN_PATH>`, API at `/api/<ADMIN_PATH>` (default `admin`; set a random slug in production) |
| `ADMIN_COOKIE_SECURE`, `ADMIN_SESSION_TTL_HOURS`, `ADMIN_SESSION_IDLE_MINUTES`, `ADMIN_MAX_FAILED_LOGINS`, `ADMIN_LOCKOUT_MINUTES` | Session cookie flag, idle/absolute session expiry and lockout policy |
| `ADMIN_ALLOWED_CIDRS` | Optional comma-separated IP/CIDR allow-list for the owner panel |
| `LOG_LEVEL` | Pino log level outside production (default `warn`) |

`apps/web/.env` (optional, build-time): `VITE_TILE_URL` and `VITE_TILE_ATTRIBUTION` override the Leaflet basemap tiles (defaults to OpenStreetMap's standard tile servers; use your own tile server or a commercial provider for high-traffic deployments).

---

## Production checklist

1. Provision PostgreSQL 14+ with PostGIS; run `npm run db:migrate` and `npm run db:seed` (or import your own data), then `npm run admin:create` for the owner.
2. Set all variables in `apps/api/.env` from `.env.example`: strong random `IP_HASH_SALT` / `APP_ENCRYPTION_KEY`, `NODE_ENV=production`, `ADMIN_COOKIE_SECURE=true`, HTTPS origins in `PUBLIC_ORIGIN` / `WEBAUTHN_ORIGINS`, and the storage driver settings (`STORAGE_DRIVER`, `MEDIA_BASE_URL`, and the matching S3 or Supabase credentials).
3. Set a random `ADMIN_PATH` slug (for example `rm9248ucl10`) so the owner panel is not guessable at `/admin`. When running `npm run admin:create` against the production database from your own machine, set `$env:APP_ENCRYPTION_KEY` to the same value as the production host first so the encrypted TOTP secret is readable by the server; then sign in at `/<ADMIN_PATH>`. `npm run build` and run `npm start` behind an HTTPS reverse proxy (Caddy/nginx) that forwards to `127.0.0.1:8787`. Keep `TRUST_PROXY=loopback` unless your proxy is elsewhere; set `ADMIN_ALLOWED_CIDRS` if the owner panel should only be reachable over a VPN/private network.
4. To serve the site on a custom domain, point the domain at the host and set `PUBLIC_ORIGIN`, `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGINS` to that domain, then redeploy. Canonical links, Open Graph URLs and the sitemap follow `PUBLIC_ORIGIN`. Passkeys are bound to `WEBAUTHN_RP_ID`, so passkeys enrolled on an old hostname must be re-enrolled on the new one; TOTP sign-in is unaffected.
5. Keep `.env`, database backups and object storage private. Serve public media through `MEDIA_BASE_URL` (CDN or `/media`).
6. Re-verify festival editions annually from published sources and add each year as a new edition; never copy dates forward.

---

## Verification

```powershell
npm run typecheck        # API + web TypeScript checks
npm run build            # production builds for API and web
npm run test:smoke       # end-to-end API smoke test (102 checks)
```

`tests/smoke.mjs` runs against a live API (`API_BASE`, default `http://127.0.0.1:8787`) and the database (`DATABASE_URL`). It drives the real owner account (`SMOKE_ADMIN_USER`, `SMOKE_ADMIN_PASSWORD`, `SMOKE_TOTP_SECRET`; defaults match the local dev owner created for this repository), so it resets that owner's lockout/replay state before signing in, expects a freshly seeded dataset (14,864 institutions, 7 curated festivals with 10 editions), and cleans up its temporary `E2E Test…` records. It leaves audit-log entries. Do not run it against production data.

The smoke test covers: public endpoints and 404s, district/taluk GeoJSON and next-edition linkage, institution & festival detail shapes and the absence of institution photo fields, calendar and search, media serving; `/robots.txt`, `/sitemap.xml` (content, ETag `304`), `/privacy` and `/terms` shells, unknown SPA paths returning `404`, and unknown API routes returning the JSON error envelope; admin auth (unauth 401, wrong password, bad/replayed TOTP, cookie flags, `no-store`, CSRF rejection, replay protection, logout revocation); admin reads including the removed institution photo upload route; full contribution → moderation → publication flow for institutions, festivals, date updates and corrections including duplicate advisories, an ignored photo on a new-institution submission, a published festival photo with staged-photo preview protection, and `needs_info` and `reject` transitions; and cleanup.

---

## Data notes & limitations

* Coordinates come from OpenStreetMap/Wikidata as recorded; no geocoding or invented coordinates are used anywhere. One seeded institution has no taluk because its pin falls outside the supplied taluk polygons; it is kept visible at district level rather than guessed.
* Only dates that could be sourced are present. Festivals whose next-year dates are unannounced show an honest "Dates awaited" state on their pages rather than extrapolated dates.
* Photos belong to festivals only, and only where a freely licensed image was found (16 seeded festival photos). Attribution, licence and source link are shown in the gallery viewer. Temples and churches do not show photos anywhere on the site.
* The 3D map on the home and district pages is drawn from the Census district and taluk geometry stored in the database and makes no external requests. Leaflet maps on taluk, institution and festival pages use © OpenStreetMap contributors tiles (configurable via `VITE_TILE_URL`). Boundaries © Census of India (via the `data/raw/geo` assets). Festival date sources are listed per edition.
