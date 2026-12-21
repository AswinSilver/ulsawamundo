// Fetch a bounded set of freely-licensed Wikimedia Commons photos for seeded institutions and festivals.
// Each image is resized into full/medium/thumb WebP variants under apps/api/storage/media/seed and recorded
// in data/seed/photos.json together with its author, licence and Commons source page.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MEDIA = path.join(ROOT, 'apps/api/storage/media');
const OUT = path.join(ROOT, 'data/seed/photos.json');
const UA = 'UlsavamKerala/1.0 (festival discovery platform; seed photo import; educational)';
const MAX_INSTITUTION_ITEMS = Number(process.env.MAX_INST_ITEMS ?? 170);
const MAX_PER_INSTITUTION = 2;

const manifest = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { items: [] };
const existing = new Set(manifest.items.map((i) => i.source_url).filter(Boolean));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripHtml(s) {
  return String(s ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

async function fetchJson(url, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (res.status === 429 || res.status >= 500) throw new Error('HTTP ' + res.status);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

async function fetchBuffer(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
      if (res.status === 429) { await sleep(15000 * (i + 1)); throw new Error('HTTP 429'); }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ct = res.headers.get('content-type') || '';
      if (!/^image\/(jpeg|png|webp)/.test(ct)) throw new Error('unexpected content-type ' + ct);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      await sleep(1200 * (i + 1));
    }
  }
  throw lastErr;
}

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Query Commons for imageinfo of a set of File: titles. */
async function commonsInfo(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 20) {
    const chunk = titles.slice(i, i + 20);
    const params = new URLSearchParams({
      action: 'query', format: 'json', prop: 'imageinfo',
      iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1600',
      titles: chunk.join('|'),
    });
    const json = await fetchJson('https://commons.wikimedia.org/w/api.php?' + params.toString());
    for (const page of Object.values(json.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (info) out.set(page.title, info);
    }
    if (i + 20 < titles.length) await sleep(350);
  }
  return out;
}

function normalizeFileTitle(raw) {
  // Wikidata images come as Special:FilePath URLs; extract the file name.
  let s = String(raw ?? '').trim();
  s = s.replace(/^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//i, '');
  s = s.replace(/^File:/i, '');
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  return 'File:' + s.replace(/_/g, ' ');
}

async function saveVariants(buffer, keyBase) {
  const img = sharp(buffer, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height || meta.width < 400 || meta.height < 280) throw new Error('image too small');
  const make = async (width, quality) => sharp(buffer, { failOn: 'none' }).rotate().resize({ width, height: Math.round(width * 1.5), fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
  const full = await make(1600, 80);
  const medium = await make(960, 78);
  const thumb = await make(420, 74);
  const fullMeta = await sharp(full).metadata();
  const dir = path.dirname(path.join(MEDIA, keyBase));
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(MEDIA, keyBase + '-full.webp'), full);
  await fsp.writeFile(path.join(MEDIA, keyBase + '-medium.webp'), medium);
  await fsp.writeFile(path.join(MEDIA, keyBase + '-thumb.webp'), thumb);
  return { width: fullMeta.width ?? meta.width, height: fullMeta.height ?? meta.height };
}

function itemFromInfo(info) {
  const md = info.extmetadata ?? {};
  const license = stripHtml(md.LicenseShortName?.value ?? md.License?.value ?? '') || null;
  let artist = stripHtml(md.Artist?.value ?? '');
  if (!artist) artist = 'Wikimedia Commons contributor';
  if (artist.length > 180) artist = artist.slice(0, 177) + '…';
  const desc = stripHtml(md.ImageDescription?.value ?? md.ObjectName?.value ?? '');
  return { attribution: artist.slice(0, 200), license, description: desc.slice(0, 220), source_url: info.descriptionurl };
}

async function processCandidate(info, keyBase, kindMeta, captionPrefix) {
  if (!info || !ALLOWED_MIME.has(info.mime)) return false;
  if (info.width < 500 || info.height < 350) return false;
  if (existing.has(info.descriptionurl)) return false;
  const url = info.thumburl || info.url;
  const buffer = await fetchBuffer(url);
  if (buffer.length < 8000) return false;
  const dims = await saveVariants(buffer, keyBase);
  const meta = itemFromInfo(info);
  const item = {
    kind: kindMeta.kind,
    ...(kindMeta.wikidata_qid ? { wikidata_qid: kindMeta.wikidata_qid } : {}),
    ...(kindMeta.festival_slug ? { festival_slug: kindMeta.festival_slug } : {}),
    storage_key: keyBase + '-full.webp',
    medium_key: keyBase + '-medium.webp',
    thumb_key: keyBase + '-thumb.webp',
    width: dims.width, height: dims.height,
    caption: captionPrefix,
    attribution: meta.attribution,
    license: meta.license,
    source_url: meta.source_url,
    is_primary: kindMeta.is_primary ?? true,
  };
  manifest.items.push(item);
  existing.add(meta.source_url);
  fs.writeFileSync(OUT, JSON.stringify(manifest, null, 2));
  return true;
}

async function runPool(tasks, concurrency = 3) {
  let index = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (index < tasks.length) {
      const i = index++;
      try { await tasks[i](); } catch (err) { console.warn(`  ! item ${i}: ${err.message}`); }
      await sleep(120);
    }
  });
  await Promise.all(workers);
}

async function main() {
  fs.mkdirSync(MEDIA, { recursive: true });
  const wd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/wikidata/institutions.json'), 'utf8'));

  // ---- 1. Institution photos from Wikidata P18 images ----
  const wdWithImages = wd.filter((w) => Array.isArray(w.images) && w.images.length)
    .sort((a, b) => (b.sitelinks ?? 0) - (a.sitelinks ?? 0));

  const picked = [];
  for (const w of wdWithImages) {
    if (picked.length >= MAX_INSTITUTION_ITEMS) break;
    const titles = [...new Set(w.images.map(normalizeFileTitle))].slice(0, MAX_PER_INSTITUTION);
    for (const t of titles) picked.push({ w, title: t });
  }
  console.log(`Institutions: ${wdWithImages.length} with images, fetching up to ${picked.length} files`);

  const counts = new Map();
  for (let i = 0; i < picked.length; i += 20) {
    const chunk = picked.slice(i, i + 20);
    let infoMap;
    try { infoMap = await commonsInfo(chunk.map((p) => p.title)); } catch (err) { console.warn('  ! commonsInfo failed:', err.message); continue; }
    const tasks = [];
    for (const p of chunk) {
      const info = infoMap.get(p.title) ?? infoMap.get(p.title.replace(/_/g, ' '));
      if (!info) continue;
      const n = counts.get(p.w.qid) ?? 0;
      if (n >= MAX_PER_INSTITUTION) continue;
      counts.set(p.w.qid, n + 1);
      const base = `seed/institutions/${p.w.qid.toLowerCase()}/${n === 0 ? 'primary' : 'gallery-' + n}`;
      const typeLabel = p.w.type === 'church' ? 'Church' : 'Temple';
      tasks.push(() => processCandidate(info, base, { kind: 'institution', wikidata_qid: p.w.qid, is_primary: n === 0 }, `${p.w.label}, ${typeLabel.toLowerCase()}`).then((ok) => { if (ok) console.log(`  + ${p.w.label}`); }));
    }
    await runPool(tasks, 2);
  }

  // ---- 2. Festival photos from Commons search ----
  const festivalSearches = [
    ['thrissur-pooram', 'Thrissur Pooram', 4],
    ['attukal-pongala', 'Attukal Pongala', 3],
    ['sabarimala-mandala-pooja', 'Sabarimala temple', 3],
    ['makaravilakku', 'Makaravilakku', 2],
    ['kalpathy-ratholsavam', 'Kalpathi Ratholsavam', 3],
    ['manarcad-perunnal', 'Manarcad church', 3],
  ];
  for (const [slug, term, limit] of festivalSearches) {
    try {
      const params = new URLSearchParams({
        action: 'query', format: 'json', generator: 'search',
        gsrsearch: `filetype:bitmap ${term}`, gsrnamespace: '6', gsrlimit: String(limit + 3),
        prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1600',
      });
      const json = await fetchJson('https://commons.wikimedia.org/w/api.php?' + params.toString());
      const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      let n = 0;
      for (const page of pages) {
        if (n >= limit) break;
        const info = page.imageinfo?.[0];
        if (!info) continue;
        const base = `seed/festivals/${slug}/${n === 0 ? 'primary' : 'gallery-' + n}`;
        try {
          const ok = await processCandidate(info, base, { kind: 'festival', festival_slug: slug }, `${term} — Wikimedia Commons`);
          if (ok) { n++; console.log(`  + festival ${slug} (${page.title})`); }
        } catch (err) { console.warn(`  ! festival ${slug}/${page.title}: ${err.message}`); }
        await sleep(250);
      }
      if (n === 0) console.log(`  - festival ${slug}: no usable photos found`);
    } catch (err) {
      console.warn(`  ! festival search ${term}: ${err.message}`);
    }
  }

  console.log(`Done. Manifest has ${manifest.items.length} photos.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
