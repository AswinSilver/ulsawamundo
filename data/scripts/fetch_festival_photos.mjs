// Fetch a curated set of freely-licensed Wikimedia Commons photos of Kerala ulsavams.
// Every file is checked against its Commons licence before download, resized into
// full/medium/thumb WebP variants under apps/api/storage/media/seed/festivals/<slug>/
// and appended to data/seed/photos.json with author, licence and source page URL.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../..');
const MEDIA = path.join(ROOT, 'apps/api/storage/media');
const OUT = path.join(ROOT, 'data/seed/photos.json');
const UA = 'UlsavamKerala/1.0 (festival discovery platform; seed photo import; educational)';

const manifest = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { items: [] };
const existing = new Map(manifest.items.filter((i) => i.source_url).map((i) => [i.source_url, i]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Curated file list: every entry names a real Commons file whose subject is the festival below.
const PICKS = [
  // Oachira Parabrahma Temple festival — Kettukazhcha (bull effigies)
  {
    slug: 'oachira-parabrahma-temple-festival',
    key: 'kettukazhcha',
    title: 'File:Gigantic Bull Effigies Displayed At The Temple Premises - Oachira Parabrahama Temple Festival.jpg',
    caption: 'Kettukazhcha bull effigies (kettukala) at the Oachira Parabrahma Temple festival',
    is_primary: true,
  },
  {
    slug: 'oachira-parabrahma-temple-festival',
    key: 'aalthara',
    title: 'File:Oachira Temple Aalthara.jpg',
    caption: 'The aalthara (banyan platform) at Oachira Parabrahma Temple',
  },
  // Thrissur Pooram
  {
    slug: 'thrissur-pooram',
    key: 'kudamattam-2018',
    title: 'File:Thrissur Pooram festival, Thrissur, Kerala (2018).jpg',
    caption: 'Kudamattam (parasol exchange) at Thrissur Pooram, 2018',
    is_primary: true,
  },
  {
    slug: 'thrissur-pooram',
    key: 'elephants-night',
    title: 'File:“Dazzling Thrissur Pooram night with caparisoned elephants and illuminated temple, Kerala”.jpg',
    caption: 'Caparisoned elephants and the illuminated temple at Thrissur Pooram',
  },
  {
    slug: 'thrissur-pooram',
    key: 'kudamattam-2013',
    title: 'File:Kudamatom at thrissur pooram 2013 7618.JPG',
    caption: 'Kudamattam at Thrissur Pooram, 2013',
  },
  // Attukal Pongala
  {
    slug: 'attukal-pongala',
    key: 'pongala-1',
    title: 'File:Aatukaal ponkala festival of Kerala.jpg',
    caption: 'Attukal Pongala in Thiruvananthapuram',
    is_primary: true,
  },
  {
    slug: 'attukal-pongala',
    key: 'pongala-2026',
    title: 'File:Attukal Pankala Festival 2026 01.jpg',
    caption: 'Attukal Pongala, 2026',
  },
  // Sabarimala Mandala Pooja
  {
    slug: 'sabarimala-mandala-pooja',
    key: 'sabarimala-pilgrimage',
    title: 'File:Sabarimala pilgrimage center.jpg',
    caption: 'Sabarimala Ayyappa Temple and pilgrimage centre',
    is_primary: true,
  },
  {
    slug: 'sabarimala-mandala-pooja',
    key: 'sabarimala-5',
    title: 'File:Sabarimala 5.jpg',
    caption: 'Sabarimala Ayyappa Temple during the pilgrimage season',
  },
  // Makaravilakku
  {
    slug: 'makaravilakku',
    key: 'pathinettam-padi',
    title: 'File:18 steps at sabarimala.jpg',
    caption: 'The Pathinettam Padi (eighteen holy steps) at Sabarimala',
    is_primary: true,
  },
  {
    slug: 'makaravilakku',
    key: 'sabarimala-8',
    title: 'File:Sabarimala 8.jpg',
    caption: 'Sabarimala Ayyappa Temple, where Makaravilakku is observed',
  },
  // Manarcad Perunnal
  {
    slug: 'manarcad-perunnal',
    key: 'cathedral-2016',
    title: "File:St. Mary's Cathedral, Manarcad 2016.jpg",
    caption: "St Mary's Cathedral, Manarcad (2016)",
    is_primary: true,
  },
  {
    slug: 'manarcad-perunnal',
    key: 'church-front',
    title: 'File:Manarcad church front view.jpg',
    caption: "Front view of Manarcad St Mary's Church",
  },
];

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
      await sleep(2500 * (i + 1));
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
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

async function commonsInfo(title) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo',
    iiprop: 'url|mime|size|extmetadata', iiurlwidth: '1600',
    titles: title,
  });
  const json = await fetchJson('https://commons.wikimedia.org/w/api.php?' + params.toString());
  for (const page of Object.values(json.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    if (info) return { page, info };
  }
  return null;
}

async function saveVariants(buffer, keyBase) {
  const img = sharp(buffer, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height || meta.width < 500 || meta.height < 350) throw new Error('image too small');
  const make = async (width, quality) =>
    sharp(buffer, { failOn: 'none' }).rotate()
      .resize({ width, height: Math.round(width * 1.5), fit: 'inside', withoutEnlargement: true })
      .webp({ quality }).toBuffer();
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

const ALLOWED_LICENSE = /^(CC0|Public domain|CC BY(-SA)? \d\.\d)/i;

async function main() {
  fs.mkdirSync(MEDIA, { recursive: true });
  let added = 0;
  for (const pick of PICKS) {
    try {
      const found = await commonsInfo(pick.title);
      if (!found) { console.warn(`  ! not found: ${pick.title}`); await sleep(1200); continue; }
      const { page, info } = found;
      const md = info.extmetadata ?? {};
      const license = stripHtml(md.LicenseShortName?.value ?? md.License?.value ?? '');
      if (!ALLOWED_LICENSE.test(license)) { console.warn(`  ! licence ${license} not allowed: ${page.title}`); await sleep(1200); continue; }
      const sourceUrl = info.descriptionurl;
      if (existing.has(sourceUrl)) { console.log(`  = already imported: ${page.title}`); await sleep(1200); continue; }
      if (!info.mime || !/^image\/(jpeg|png|webp)$/.test(info.mime)) { console.warn(`  ! unsupported mime ${info.mime}: ${page.title}`); continue; }
      const buffer = await fetchBuffer(info.thumburl || info.url);
      if (buffer.length < 8000) { console.warn(`  ! tiny file: ${page.title}`); continue; }
      const keyBase = `seed/festivals/${pick.slug}/${pick.key}`;
      const dims = await saveVariants(buffer, keyBase);
      let artist = stripHtml(md.Artist?.value ?? '');
      if (!artist) artist = 'Wikimedia Commons contributor';
      if (artist.length > 180) artist = artist.slice(0, 177) + '…';
      const item = {
        kind: 'festival',
        festival_slug: pick.slug,
        storage_key: keyBase + '-full.webp',
        medium_key: keyBase + '-medium.webp',
        thumb_key: keyBase + '-thumb.webp',
        width: dims.width,
        height: dims.height,
        caption: pick.caption,
        attribution: artist.slice(0, 200),
        license,
        source_url: sourceUrl,
        is_primary: Boolean(pick.is_primary),
      };
      manifest.items.push(item);
      existing.set(sourceUrl, item);
      fs.writeFileSync(OUT, JSON.stringify(manifest, null, 2));
      added++;
      console.log(`  + ${pick.slug}/${pick.key} (${page.title}) — ${artist} · ${license}`);
    } catch (err) {
      console.warn(`  ! ${pick.title}: ${err.message}`);
    }
    await sleep(1800);
  }
  console.log(`Done. Added ${added} festival photos; manifest has ${manifest.items.length} photos.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
