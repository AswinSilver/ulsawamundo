// End-to-end smoke test for the ULSAVAM KERALA API (public + admin + moderation flow).
//
// Run from the repository root against a running API and a freshly seeded database:
//   npm run db:seed
//   node tests/smoke.mjs
//
// The test drives the real owner account, so it expects a TOTP-enabled owner and resets its
// lockout / replay-protection state before signing in. It creates temporary `E2E Test…` records,
// removes them at the end, and leaves audit-log entries behind.
//
// Configuration (environment variables, all optional):
//   API_BASE            default http://127.0.0.1:8787
//   DATABASE_URL        default postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala
//   SMOKE_ADMIN_USER    default owner
//   SMOKE_ADMIN_PASSWORD / SMOKE_TOTP_SECRET — credentials of that owner account
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import sharp from 'sharp';
import { authenticator } from 'otplib';

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:8787';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
const USERNAME = process.env.SMOKE_ADMIN_USER ?? 'owner';
const SECRET = process.env.SMOKE_TOTP_SECRET ?? 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'Ulsavam-Owner-2026!x';

let pass = 0; const failures = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`  ok  ${name}`); }
  else { failures.push(name); console.log(`FAIL  ${name}${extra !== undefined ? ' :: ' + JSON.stringify(extra).slice(0, 400) : ''}`); }
}

async function req(method, urlPath, { body, cookie, csrf, form, headers: extraHeaders } = {}) {
  const headers = { Accept: 'application/json', ...(extraHeaders ?? {}) };
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  let payload;
  if (form) { payload = form; }
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + urlPath, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-json */ }
  return { status: res.status, json, text, headers: res.headers, setCookies: res.headers.getSetCookie?.() ?? [] };
}

async function main() {
  // ------------------------------------------------------------------ public
  console.log('\n[public API]');
  let r = await req('GET', '/api/health');
  check('health 200', r.status === 200 && r.json?.status === 'ok');

  r = await req('GET', '/api/v1/geo/districts');
  check('districts = 14', r.status === 200 && r.json?.features?.length === 14, r.json?.features?.length);
  const districts = r.json.features.map((f) => f.properties);
  const thrissur = districts.find((d) => d.slug === 'thrissur');

  r = await req('GET', '/api/v1/geo/districts/ernakulam');
  check('district detail + points', r.status === 200 && Array.isArray(r.json?.points) && r.json.points.length > 100 && Array.isArray(r.json?.taluks?.features), { points: r.json?.points?.length });
  r = await req('GET', '/api/v1/geo/districts/nope');
  check('district 404', r.status === 404 && r.json?.error?.code === 'not_found');

  r = await req('GET', '/api/v1/geo/divisions');
  check('divisions', r.status === 200 && r.json?.districts?.length === 14 && r.json?.taluks?.length >= 60, r.json?.taluks?.length);
  const taluk = r.json.taluks.find((t) => t.district_id === r.json.districts.find((d) => d.slug === 'thrissur')?.id);

  r = await req('GET', `/api/v1/geo/taluks/${taluk.id}`);
  check('taluk detail lists only places with a festival + next_edition shape', r.status === 200 && Array.isArray(r.json?.institutions) && r.json.institutions.every((i) => i.festival_count >= 1) && r.json.institutions.every((i) => !i.next_edition || (i.next_edition.id && i.next_edition.year && i.next_edition.start_date)), r.json?.institutions?.find((i) => i.next_edition)?.next_edition);

  r = await req('GET', '/api/v1/institutions?district=thrissur&limit=3');
  check('institutions list', r.status === 200 && r.json?.total > 1000 && r.json.items.length === 3, { total: r.json?.total });
  const instSlug = r.json.items[0].slug;

  r = await req('GET', `/api/v1/institutions/${instSlug}`);
  check('institution detail has festivals and no photo fields', r.status === 200 && r.json?.slug === instSlug && Array.isArray(r.json?.festivals) && !('photos' in (r.json ?? {})) && !('photo_count' in (r.json ?? {})), Object.keys(r.json ?? {}));
  r = await req('GET', `/api/v1/institutions?district=thrissur&limit=3`);
  check('institutions list has no photo fields', r.status === 200 && r.json.items.every((i) => !('primary_photo' in i) && !('photo_count' in i)), Object.keys(r.json?.items?.[0] ?? {}));

  r = await req('GET', '/api/v1/festivals?when=upcoming&limit=10');
  check('festivals upcoming', r.status === 200 && r.json.items.length >= 1, { total: r.json?.total });

  r = await req('GET', '/api/v1/festivals?when=all&limit=10');
  check('festivals all', r.status === 200 && r.json.items.length === 6, { total: r.json?.total, items: r.json?.items?.length });

  r = await req('GET', '/api/v1/festivals/thrissur-pooram');
  const pooram = r.json;
  check('thrissur-pooram detail + editions', r.status === 200 && pooram?.slug === 'thrissur-pooram' && pooram.editions?.length === 2 && pooram.upcoming_editions?.length === 1 && pooram.past_editions?.length === 1, { editions: pooram?.editions?.length, up: pooram?.upcoming_editions?.length, past: pooram?.past_editions?.length });

  r = await req('GET', '/api/v1/festivals/calendar?from=2026-01-01&to=2027-12-31');
  check('festival calendar', r.status === 200 && Array.isArray(r.json?.items) && r.json.items.length >= 6, { n: r.json?.items?.length });

  r = await req('GET', '/api/v1/discovery/overview');
  check('discovery overview', r.status === 200 && r.json?.totals?.institutions > 14000, r.json?.totals);
  r = await req('GET', '/api/v1/discovery/upcoming?days=365&limit=5');
  check('discovery upcoming', r.status === 200 && Array.isArray(r.json?.items), Object.keys(r.json ?? {}));
  r = await req('GET', '/api/v1/search?q=thrissur');
  check('search', r.status === 200 && Array.isArray(r.json?.institutions) && r.json.institutions.length > 0, Object.keys(r.json ?? {}));
  r = await req('GET', '/api/v1/meta');
  check('meta', r.status === 200 && r.json?.categories?.length === 9 && r.json?.limits?.max_photos === 1);

  // Seed photo serving
  const mediaFiles = [];
  (function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else mediaFiles.push(p); } })('apps/api/storage/media');
  if (mediaFiles.length) {
    const rel = path.relative('apps/api/storage/media', mediaFiles[0]).replace(/\\/g, '/');
    const res = await fetch(`${BASE}/media/${rel}`);
    check(`seed media served (${rel})`, res.status === 200 && (res.headers.get('content-type') ?? '').includes('image/webp'), res.status);
  } else {
    check('seed media exists', false, 'no files in apps/api/storage/media');
  }

  // ------------------------------------------------------------------ admin auth
  console.log('\n[admin auth]');
  r = await req('GET', '/api/admin/dashboard');
  check('admin API requires auth (401)', r.status === 401, r.status);
  r = await req('GET', '/api/admin/dashboard', { cookie: 'ulsavam_admin=not-a-real-session-token-000000' });
  check('forged admin cookie rejected (401)', r.status === 401, r.status);
  r = await req('GET', '/admin');
  check('/admin shell is no-store + noindex', r.status === 200 && /noindex/i.test(r.headers.get('x-robots-tag') ?? '') && (r.headers.get('cache-control') ?? '').includes('no-store'), { status: r.status, robots: r.headers.get('x-robots-tag'), cache: r.headers.get('cache-control') });
  r = await req('GET', '/robots.txt');
  check('robots.txt disallows /admin', r.status === 200 && /Disallow:\s*\/admin/i.test(r.text) && /Disallow:\s*\/api\//i.test(r.text), r.text);
  r = await req('GET', '/api/admin/auth/status');
  check('auth status configured', r.status === 200 && r.json?.configured === true && r.json.factors.includes('totp'), r.json);
  check('auth status leaks no username hint', r.json && !('username_hint' in r.json), r.json);

  await db.query(`UPDATE admin_users SET totp_last_used_step = NULL, failed_login_attempts = 0, locked_until = NULL WHERE username = $1`, [USERNAME]);
  r = await req('POST', '/api/admin/auth/login/password', { body: { username: USERNAME, password: 'wrong-password' } });
  check('wrong password â†’ 401 invalid_credentials', r.status === 401 && r.json?.error?.code === 'invalid_credentials', r.json);
  r = await req('POST', '/api/admin/auth/login/password', { body: { username: USERNAME, password: PASSWORD }, headers: { Origin: 'https://evil.example' } });
  check('cross-origin login rejected -> 403 bad_origin', r.status === 403 && r.json?.error?.code === 'bad_origin', { status: r.status, body: r.json });
  r = await req('POST', '/api/admin/auth/login/password', { body: { username: USERNAME, password: PASSWORD }, headers: { 'Sec-Fetch-Site': 'cross-site' } });
  check('cross-site fetch rejected -> 403 bad_origin', r.status === 403 && r.json?.error?.code === 'bad_origin', { status: r.status, body: r.json });
  r = await req('POST', '/api/admin/auth/login/password', { body: { username: USERNAME, password: PASSWORD } });
  check('password step â†’ second_factor (totp)', r.status === 200 && r.json?.next === 'second_factor' && r.json.methods.includes('totp') && r.json.challenge_token, r.json);
  const challenge = r.json.challenge_token;

  r = await req('POST', '/api/admin/auth/login/totp', { body: { challenge_token: challenge, code: '000000' } });
  check('bad TOTP â†’ 401 invalid_totp with attempts_left', r.status === 401 && r.json?.error?.code === 'invalid_totp' && r.json?.error?.details?.attempts_left === 5, r.json);

  const code = authenticator.generate(SECRET);
  r = await req('POST', '/api/admin/auth/login/totp', { body: { challenge_token: challenge, code } });
  check('good TOTP â†’ done + csrf + admin', r.status === 200 && r.json?.next === 'done' && r.json.csrf_token && r.json.admin?.username === USERNAME, r.json);
  const csrf = r.json.csrf_token;
  const adminId = r.json.admin.id;
  const setCookie = r.setCookies.find((c) => c.startsWith('ulsavam_admin='));
  check('session cookie HttpOnly + SameSite=Strict', Boolean(setCookie) && /HttpOnly/i.test(setCookie) && /SameSite=Strict/i.test(setCookie), setCookie);
  check('session cookie scoped to /api/admin', Boolean(setCookie) && /Path=\/api\/admin/i.test(setCookie), setCookie);
  const cookie = setCookie.split(';')[0];
  const noStore = r.headers.get('cache-control');
  check('auth responses Cache-Control no-store', (noStore ?? '').startsWith('no-store'), noStore);

  r = await req('GET', '/api/admin/auth/me', { cookie });
  check('auth/me with cookie', r.status === 200 && r.json?.admin?.id === adminId && r.json.csrf_token === csrf);

  // replay same code blocked
  r = await req('POST', '/api/admin/auth/login/password', { body: { username: USERNAME, password: PASSWORD } });
  const ch2 = r.json.challenge_token;
  r = await req('POST', '/api/admin/auth/login/totp', { body: { challenge_token: ch2, code } });
  check('replayed TOTP blocked', r.status === 401 && ['totp_replayed', 'invalid_totp'].includes(r.json?.error?.code), r.json);

  // CSRF negative
  r = await req('POST', '/api/admin/auth/logout', { cookie });
  check('mutation without CSRF header rejected', r.status === 403, { status: r.status, body: r.json });
  r = await req('POST', '/api/admin/auth/logout', { cookie, csrf: 'wrong-token-value' });
  check('mutation with wrong CSRF token rejected', r.status === 403 && r.json?.error?.code === 'csrf_failed', { status: r.status, body: r.json });
  r = await req('POST', '/api/admin/auth/logout', { cookie, csrf, headers: { Origin: 'https://evil.example' } });
  check('cross-origin admin mutation rejected → 403 bad_origin', r.status === 403 && r.json?.error?.code === 'bad_origin', { status: r.status, body: r.json });
  r = await req('GET', '/api/admin/auth/me', { cookie });
  check('session still valid after rejected cross-origin attempts', r.status === 200 && r.json?.admin?.id === adminId, r.status);

  // ------------------------------------------------------------------ admin reads
  console.log('\n[admin reads]');
  r = await req('GET', '/api/admin/dashboard', { cookie });
  check('dashboard totals', r.status === 200 && r.json?.totals?.institutions > 14000 && r.json?.totals?.festivals === 7 && Array.isArray(r.json?.trend) && r.json.by_district?.length === 14, { t: r.json?.totals });
  check('dashboard upcoming link fields', r.json?.upcoming?.length > 0 && r.json.upcoming[0].festival_slug, r.json?.upcoming?.[0]);

  r = await req('GET', '/api/admin/submissions?status=pending', { cookie });
  check('submissions list', r.status === 200 && Array.isArray(r.json?.items) && r.json.counts !== undefined, Object.keys(r.json ?? {}));
  r = await req('GET', '/api/admin/institutions?limit=2', { cookie });
  check('admin institutions list', r.status === 200 && r.json?.total > 14000 && r.json.items.length === 2, r.json?.total);
  const someInstId = r.json.items[0].id;
  r = await req('GET', `/api/admin/institutions/${someInstId}`, { cookie });
  check('admin institution detail has no photos section', r.status === 200 && r.json?.institution?.id === someInstId && !('photos' in (r.json ?? {})) && Array.isArray(r.json.festivals));
  r = await req('POST', `/api/admin/institutions/${someInstId}/photos`, { cookie, csrf });
  check('admin institution photo upload route removed -> 404', r.status === 404, r.status);
  r = await req('GET', '/api/admin/festivals', { cookie });
  check('admin festivals list', r.status === 200 && r.json?.total === 7, r.json?.total);
  const pooramId = r.json.items.find((f) => f.slug === 'thrissur-pooram')?.id;
  r = await req('GET', `/api/admin/festivals/${pooramId}`, { cookie });
  check('admin festival detail + editions', r.status === 200 && r.json?.editions?.length === 2 && r.json.festival?.id === pooramId, r.json?.editions?.length);
  r = await req('GET', '/api/admin/audit?limit=5', { cookie });
  check('audit log', r.status === 200 && r.json?.total > 0 && r.json.items.length > 0, { total: r.json?.total });
  r = await req('GET', '/api/admin/security/overview', { cookie });
  check('security overview', r.status === 200 && r.json?.totp_enabled === true && r.json?.active_sessions?.some((s) => s.current) && r.json?.session?.idle_minutes > 0 && r.json?.session?.cookie_path === '/api/admin' && r.json?.hardening?.same_origin_check === true, r.json);
  r = await req('GET', '/api/admin/media?key=staging/anything', { cookie });
  check('admin media proxy refuses staging keys', r.status === 400, r.status);
  r = await req('GET', '/api/admin/auth/passkeys', { cookie });
  check('passkeys list', r.status === 200 && Array.isArray(r.json?.items));

  // ------------------------------------------------------------------ submission flow
  console.log('\n[submission â†’ moderation â†’ public]');
  await db.query(`DELETE FROM community_submissions WHERE payload->>'name' LIKE 'E2E Test%'
     OR result_institution_id IN (SELECT id FROM institutions WHERE name LIKE 'E2E Test%')
     OR result_festival_id IN (SELECT id FROM festivals WHERE name LIKE 'E2E Test%')
     OR payload->>'target_id' IN (SELECT id::text FROM institutions WHERE name LIKE 'E2E Test%')`);
  await db.query(`DELETE FROM institutions WHERE name LIKE 'E2E Test%'`);

  const img = await sharp({ create: { width: 900, height: 640, channels: 3, background: { r: 28, g: 92, b: 70 } } }).jpeg({ quality: 85 }).toBuffer();

  const divisions = (await req('GET', '/api/v1/geo/divisions')).json;
  const kochi = divisions.districts.find((d) => d.slug === 'ernakulam');
  const payload = {
    name: 'E2E Test Temple', type: 'temple', district_id: kochi.id, taluk_id: null,
    address: 'Test Lane, Kochi', latitude: 10.0, longitude: 76.3,
    description: 'A temporary automated test record that is removed after the smoke test completes.',
    submitter_name: 'Test Bot', source_note: 'automated smoke test',
  };
  let fd = new FormData();
  fd.set('kind', 'institution'); fd.set('payload', JSON.stringify(payload));
  fd.append('photos', new Blob([img], { type: 'image/jpeg' }), 'test-view.jpg');
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('institution submission -> 201 pending, photo ignored', r.status === 201 && r.json?.status === 'pending' && r.json.reference_code === undefined && r.json.photo_count === 0, r.json);
  check('duplicate advisory reports nearby institutions', Boolean(r.json.duplicate_warning) && r.json.duplicate_warning.score > 0.6 && r.json.duplicate_warning.matches.length > 0, r.json.duplicate_warning);

  r = await req('POST', '/api/v1/captcha');
  check('captcha endpoint removed â†’ 404', r.status === 404 && r.json?.error?.code === 'not_found', r.status);
  r = await req('GET', '/api/v1/submissions/status/ULK-AAAA-BBBB');
  check('submission status endpoint removed â†’ 404', r.status === 404 && r.json?.error?.code === 'not_found', r.status);

  r = await req('GET', '/api/v1/search?q=E2E%20Test%20Temple');
  check('pending submission not public', r.status === 200 && !(r.json?.institutions ?? []).some((i) => i.name === 'E2E Test Temple' || i.slug.startsWith('e2e-test-temple')), (r.json?.institutions ?? []).map((i) => i.name));

  r = await req('GET', '/api/admin/submissions?status=pending', { cookie });
  const queued = r.json.items.find((s) => s.kind === 'institution' && s.title === 'E2E Test Temple');
  check('queued in admin pending list without photo', Boolean(queued) && queued.photo_count === 0 && /^ULK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(queued.reference_code), queued);
  r = await req('GET', `/api/admin/submissions/${queued.id}`, { cookie });
  check('institution submission detail has no photos', r.status === 200 && Array.isArray(r.json?.photos) && r.json.photos.length === 0, r.json?.photos);

  // needs_info requires note
  r = await req('POST', `/api/admin/submissions/${queued.id}/review`, { cookie, csrf, body: { action: 'needs_info', note: '' } });
  check('needs_info without note -> 422', r.status === 422 && Boolean(r.json?.error?.details?.note), r.json);

  // approve
  r = await req('POST', `/api/admin/submissions/${queued.id}/review`, { cookie, csrf, body: { action: 'approve', note: 'Looks good (smoke test).' } });
  check('approve institution -> 200 + result, no photos published', r.status === 200 && r.json?.status === 'approved' && r.json.result?.institution_id && r.json.result?.institution_slug && r.json.photos_published === 0, r.json);
  const newInstId = r.json.result.institution_id;
  const newInstSlug = r.json.result.institution_slug;

  r = await req('POST', `/api/admin/submissions/${queued.id}/review`, { cookie, csrf, body: { action: 'approve' } });
  check('re-approve -> 409 already_reviewed', r.status === 409 && r.json?.error?.code === 'already_reviewed', r.json);

  r = await req('GET', '/api/v1/search?q=E2E%20Test%20Temple');
  check('approved institution now public', r.status === 200 && r.json.institutions.some((i) => i.slug === newInstSlug), r.json?.institutions?.slice(0, 1));
  r = await req('GET', `/api/v1/institutions/${newInstSlug}`);
  check('public institution has no photos + taluk derived', r.status === 200 && !('photos' in (r.json ?? {})) && r.json.taluk !== undefined && Boolean(r.json.taluk?.id), { keys: Object.keys(r.json ?? {}), taluk: r.json?.taluk });

  // festival submission + festival update + correction flows (API-level)
  console.log('\n[festival submission + update + correction]');
  fd = new FormData();
  fd.set('kind', 'festival');
  fd.set('payload', JSON.stringify({
    institution_id: newInstId, name: 'E2E Test Utsavam', category: 'ulsavam',
    start_date: '2027-02-10', end_date: '2027-02-18', main_day: '2027-02-16',
    description: 'A temporary automated test festival used to exercise the moderation pipeline end to end.',
    programmes: [{ date: '2027-02-10', time: '6:00 pm', title: 'Flag hoisting', description: '' }],
    source_note: 'automated smoke test',
  }));
  fd.append('photos', new Blob([img], { type: 'image/jpeg' }), 'test-ulsavam.jpg');
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('festival submission with photo -> 201', r.status === 201 && r.json?.kind === 'festival' && r.json.reference_code === undefined && r.json.photo_count === 1, r.json);
  r = await req('GET', `/api/admin/submissions?status=pending&kind=festival`, { cookie });
  const fq = r.json.items.find((s) => s.kind === 'festival' && s.title === 'E2E Test Utsavam');
  check('festival queued in admin pending list with photo', Boolean(fq) && fq.photo_count === 1, fq);
  r = await req('GET', `/api/admin/submissions/${fq.id}`, { cookie });
  check('festival submission detail has institution + dates + staged photo', r.status === 200 && r.json.current?.institution?.id === newInstId && r.json.submission.payload.start_date === '2027-02-10' && r.json.photos?.length === 1 && r.json.photos[0].status === 'pending' && r.json.photos[0].medium.includes('/api/admin/submissions/'), { current: r.json?.current, photos: r.json?.photos });
  const subPhoto = r.json.photos[0];
  // staged photo: requires admin cookie
  let res = await fetch(BASE + subPhoto.thumb);
  check('staged photo blocked without cookie', res.status === 401 || res.status === 404, res.status);
  res = await fetch(BASE + subPhoto.medium, { headers: { Cookie: cookie } });
  check('staged photo preview with cookie', res.status === 200 && (res.headers.get('content-type') ?? '').includes('image/webp'), res.status);
  r = await req('POST', `/api/admin/submissions/${fq.id}/review`, { cookie, csrf, body: { action: 'approve' } });
  check('festival approve -> festival + edition created + photo published', r.status === 200 && r.json.result?.festival_id && r.json.result?.edition_id && r.json.result?.edition_year === 2027 && r.json.photos_published === 1, r.json);
  const newFestId = r.json.result.festival_id;
  const newFestSlug = r.json.result.festival_slug;
  r = await req('GET', `/api/v1/festivals/${newFestSlug}`);
  const publishedPhotoUrl = r.json?.photos?.[0]?.thumb;
  check('public festival shows approved photo', r.status === 200 && r.json.photos?.length === 1 && typeof publishedPhotoUrl === 'string', { photos: r.json?.photos?.length });
  res = await fetch(BASE + publishedPhotoUrl);
  check('promoted festival photo reachable', res.status === 200 && (res.headers.get('content-type') ?? '').includes('image/webp'), { status: res.status, publishedPhotoUrl });

  // festival update (add 2028 edition)
  fd = new FormData();
  fd.set('kind', 'festival_update');
  fd.set('payload', JSON.stringify({
    festival_id: newFestId, year: 2028, start_date: '2028-01-30', end_date: '2028-02-07', main_day: '2028-02-05',
    notes: 'Committee announced next year dates.', source_note: 'automated smoke test',
  }));
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('festival_update â†’ 201', r.status === 201 && r.json?.kind === 'festival_update', r.json);
  r = await req('GET', `/api/admin/submissions?status=pending&kind=festival_update`, { cookie });
  const uq = r.json.items.find((s) => s.kind === 'festival_update' && s.title === 'E2E Test Utsavam');
  r = await req('GET', `/api/admin/submissions/${uq.id}`, { cookie });
  check('update detail: current festival, no 2028 edition yet', r.status === 200 && r.json.current?.festival?.id === newFestId && r.json.current?.edition === null, r.json?.current);
  r = await req('POST', `/api/admin/submissions/${uq.id}/review`, { cookie, csrf, body: { action: 'approve' } });
  check('update approve creates edition', r.status === 200 && r.json.result?.edition_id && r.json.result?.edition_year === 2028, r.json);

  r = await req('GET', `/api/v1/festivals/${newFestSlug}`);
  check('public festival shows 2027 + 2028 editions', r.status === 200 && r.json.editions?.length === 2 && r.json.upcoming_editions?.some((e) => e.year === 2027) && r.json.upcoming_editions?.some((e) => e.year === 2028), { n: r.json?.editions?.length, up: r.json?.upcoming_editions?.map((e) => e.year) });

  // correction on institution name
  fd = new FormData();
  fd.set('kind', 'correction');
  fd.set('payload', JSON.stringify({
    target_type: 'institution', target_id: newInstId, changes: { name: 'E2E Test Temple (Corrected)' },
    reason: 'The official name includes this suffix.', source_note: 'automated smoke test',
  }));
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('correction â†’ 201', r.status === 201 && r.json?.kind === 'correction', r.json);
  r = await req('GET', `/api/admin/submissions?status=pending&kind=correction`, { cookie });
  const cq = r.json.items.find((s) => s.kind === 'correction' && s.title === 'E2E Test Temple');
  r = await req('GET', `/api/admin/submissions/${cq.id}`, { cookie });
  check('correction detail: current vs changes', r.status === 200 && r.json.current?.name === 'E2E Test Temple' && r.json.submission.payload.changes?.name === 'E2E Test Temple (Corrected)', r.json?.current);
  r = await req('POST', `/api/admin/submissions/${cq.id}/review`, { cookie, csrf, body: { action: 'approve' } });
  check('correction approve', r.status === 200 && r.json.status === 'approved', r.json);
  r = await req('GET', `/api/admin/institutions/${newInstId}`, { cookie });
  check('institution name corrected', r.status === 200 && r.json.institution.name === 'E2E Test Temple (Corrected)', r.json?.institution?.name);

  // needs_info â†’ reject flow (and verify rejected edits are never applied)
  fd = new FormData();
  fd.set('kind', 'correction');
  fd.set('payload', JSON.stringify({
    target_type: 'institution', target_id: newInstId, changes: { name: 'E2E Test Temple (Should Not Apply)' },
    reason: 'Temporary record to exercise the rejection flow.', source_note: 'automated smoke test',
  }));
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('reject-flow correction â†’ 201', r.status === 201 && r.json?.kind === 'correction', r.json);
  r = await req('GET', `/api/admin/submissions?status=pending&kind=correction`, { cookie });
  const rq = r.json.items.find((s) => s.kind === 'correction' && s.title === 'E2E Test Temple (Corrected)');
  r = await req('POST', `/api/admin/submissions/${rq.id}/review`, { cookie, csrf, body: { action: 'needs_info', note: 'Please add an official source for this name.' } });
  check('needs_info with note â†’ 200 + status needs_info', r.status === 200 && r.json.status === 'needs_info', r.json);
  r = await req('POST', `/api/admin/submissions/${rq.id}/review`, { cookie, csrf, body: { action: 'reject', note: 'Could not verify the name.' } });
  check('reject after needs_info â†’ 200 + status rejected', r.status === 200 && r.json.status === 'rejected', r.json);
  r = await req('GET', `/api/admin/submissions/${rq.id}`, { cookie });
  check('rejected submission listed as rejected', r.status === 200 && r.json.submission?.status === 'rejected' && /Could not verify/.test(r.json.submission?.review_note ?? ''), r.json?.submission?.status);
  r = await req('GET', `/api/admin/institutions/${newInstId}`, { cookie });
  check('rejected edit was not applied', r.status === 200 && r.json.institution.name === 'E2E Test Temple (Corrected)', r.json?.institution?.name);

  // inline-place festival submission: the single-adder flow used by /contribute
  console.log('\n[inline-place festival submission]');
  let inlineInstId = null;
  fd = new FormData();
  fd.set('kind', 'festival');
  fd.set('payload', JSON.stringify({
    name: 'E2E Test Perunnal', category: 'perunnal', start_date: '2027-03-05', end_date: '2027-03-06',
    source_note: 'automated smoke test',
    place: { name: 'E2E Test Church', type: 'church', district_id: 13, latitude: 10.47127, longitude: 76.315842 },
  }));
  r = await req('POST', '/api/v1/submissions', { form: fd });
  check('inline-place festival submission -> 201', r.status === 201 && r.json?.kind === 'festival', r.json);
  r = await req('GET', '/api/admin/submissions?status=pending&kind=festival', { cookie });
  const iq = r.json.items.find((s) => s.kind === 'festival' && s.title === 'E2E Test Perunnal');
  r = await req('GET', `/api/admin/submissions/${iq.id}`, { cookie });
  check('inline-place detail keeps the place payload', r.status === 200 && r.json.submission?.payload?.place?.name === 'E2E Test Church' && r.json.submission?.payload?.place?.district_id === 13, r.json.submission?.payload?.place);
  r = await req('POST', `/api/admin/submissions/${iq.id}/review`, { cookie, csrf, body: { action: 'approve' } });
  check('inline-place approve creates institution + festival + edition', r.status === 200 && Boolean(r.json.result?.institution_id) && Boolean(r.json.result?.festival_id) && Boolean(r.json.result?.edition_id), r.json.result);
  inlineInstId = r.json.result?.institution_id ?? null;
  r = await req('GET', `/api/v1/institutions/${r.json.result?.institution_slug}`);
  check('inline-place institution public with derived taluk', r.status === 200 && r.json?.district?.id === 13 && r.json?.type === 'church' && Boolean(r.json?.taluk?.id), { district: r.json?.district, taluk: r.json?.taluk });

  // ------------------------------------------------------------------ cleanup
  console.log('\n[cleanup]');
  if (inlineInstId) {
    await db.query(`DELETE FROM community_submissions WHERE result_institution_id = $1`, [inlineInstId]);
    await db.query(`DELETE FROM institutions WHERE id = $1`, [inlineInstId]);
  }
  const subIds = await db.query(`SELECT id FROM community_submissions WHERE result_institution_id = $1 OR payload->>'target_id' = $1::text OR result_festival_id IN (SELECT id FROM festivals WHERE institution_id = $1) OR payload->>'festival_id' IN (SELECT id::text FROM festivals WHERE institution_id = $1) OR payload->>'institution_id' = $1::text`, [newInstId]);
  const ids = subIds.rows.map((x) => x.id);
  if (ids.length) await db.query(`DELETE FROM community_submissions WHERE id = ANY($1::uuid[])`, [ids]);
  await db.query(`DELETE FROM institutions WHERE id = $1`, [newInstId]);
  // remove promoted media for the test festival
  const mediaDir = path.join('apps/api/storage/media', 'festivals', newFestId);
  fs.rmSync(mediaDir, { recursive: true, force: true });
  const stagingDir = path.join('apps/api/storage/staging');
  for (const d of ids) fs.rmSync(path.join(stagingDir, d), { recursive: true, force: true });
  const left = await db.query(`SELECT count(*)::int AS n FROM institutions WHERE name LIKE 'E2E Test%'`);
  check('cleanup: no test records remain', left.rows[0].n === 0, left.rows[0]);

  // ------------------------------------------------------------------ SEO & legal pages
  console.log('\n[seo & legal]');
  const rawGet = async (urlPath) => {
    const res = await fetch(BASE + urlPath);
    return { status: res.status, type: res.headers.get('content-type') ?? '', text: await res.text(), etag: res.headers.get('etag') ?? '' };
  };
  let page = await rawGet('/robots.txt');
  check('robots.txt 200 text with sitemap line', page.status === 200 && /text\/plain/.test(page.type) && /Sitemap: .+\/sitemap\.xml/.test(page.text) && page.text.includes('Disallow: /admin/') && !page.text.includes('/track'), page.status);
  page = await rawGet('/sitemap.xml');
  const sitemapLocs = [...page.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  check('sitemap.xml 200 xml with unique absolute urls', page.status === 200 && /application\/xml/.test(page.type) && page.text.startsWith('<?xml') && sitemapLocs.length > 50 && new Set(sitemapLocs).size === sitemapLocs.length && sitemapLocs.every((u) => /^https?:\/\//.test(u)), sitemapLocs.length);
  check('sitemap covers legal + content routes and skips private/noindex ones', ['/privacy', '/terms', '/festivals/', '/institutions/'].every((needle) => sitemapLocs.some((u) => u.includes(needle))) && !sitemapLocs.some((u) => /\/(admin|api|search|track)(\/|$)/.test(u.replace(/^https?:\/\/[^/]+/, ''))), sitemapLocs.length);
  if (page.etag) {
    const r304 = await fetch(BASE + '/sitemap.xml', { headers: { 'If-None-Match': page.etag } });
    check('sitemap.xml ETag revalidation -> 304', r304.status === 304, r304.status);
  }
  for (const p of ['/privacy', '/terms']) {
    page = await rawGet(p);
    check(`${p} 200 html for a known SPA route`, page.status === 200 && /text\/html/.test(page.type), `${page.status} ${page.type}`);
  }
  page = await rawGet('/privacy');
  check('served shell has absolute origin tags substituted', !page.text.includes('__PUBLIC_ORIGIN__') && /content="https?:\/\/[^"]+\/og-image\.png"/.test(page.text) && /rel="canonical"/.test(page.text));
  page = await rawGet('/not-a-real-page-for-smoke');
  check('unknown SPA path -> 404 html', page.status === 404 && /text\/html/.test(page.type), page.status);
  for (const removed of ['/track', '/track/ULK-AAAA-BBBB']) {
    page = await rawGet(removed);
    check(`removed route ${removed} -> 404 html`, page.status === 404 && /text\/html/.test(page.type), page.status);
  }
  page = await rawGet('/api/v1/definitely-not-a-route');
  check('unknown API route -> 404 JSON envelope', page.status === 404 && /application\/json/.test(page.type) && page.text.includes('"code":"not_found"'), page.status);

  // ------------------------------------------------------------------ security
  console.log('\n[logout]');
  r = await req('POST', '/api/admin/auth/logout', { cookie, csrf, headers: { Origin: BASE } });
  check('logout ok (same-origin allowed)', r.status === 200 && r.json?.ok === true, r.json);
  r = await req('GET', '/api/admin/auth/me', { cookie });
  check('session revoked after logout', r.status === 401, r.status);

  console.log(`\n${failures.length ? 'FAILED' : 'ALL PASSED'}: ${pass} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:', failures); process.exitCode = 1; }
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(async () => { await db.end(); });

