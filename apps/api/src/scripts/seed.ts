/* eslint-disable no-console */
// Seeds ULSAVAM KERALA from real, attributed open data:
//  • Districts & taluks: Census of India boundaries via github.com/geohacker/kerala (GeoJSON)
//  • Institutions: OpenStreetMap contributors (ODbL) + Wikidata (CC0), merged & located with PostGIS
//  • Photos: Wikimedia Commons files (with attribution + licence from the manifest built by data/scripts/fetch_photos.mjs)
//  • Festivals: curated, source-noted seed (data/seed/festivals.curated.json)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { pool, query, withTransaction } from '../db.js';
import { cleanLine, cleanText, normalizeName, safeHttpUrl, slugify } from '../lib/core.js';
import { CATEGORIES } from '../lib/schemas.js';

const DATA = path.join(config.projectRoot, 'data');

const DISTRICT_META: Record<string, { name_ml: string; headquarters: string; description: string }> = {
  Alappuzha: { name_ml: 'ആലപ്പുഴ', headquarters: 'Alappuzha', description: "The Venice of the East: the backwater country of Kuttanad, coir villages and long snake-boat races like the Nehru Trophy and Payippad Jalotsavam." },
  Ernakulam: { name_ml: 'എറണാകുളം', headquarters: 'Kakkanad', description: "Kerala's commercial capital, home to Kochi's historic Fort Kochi churches, the Ernakulathappan Temple and the hill shrine of Chottanikkara." },
  Idukki: { name_ml: 'ഇടുക്കി', headquarters: 'Painavu', description: "Kerala's largest district by area: a high-range landscape of cardamom hills, dams, spice plantations and misty Western Ghats." },
  Kannur: { name_ml: 'കണ്ണൂർ', headquarters: 'Kannur', description: "The land of looms and lores, where Theyyam shrines, handloom weaving and the Malabar coast shape a distinct cultural identity." },
  Kasaragod: { name_ml: 'കാസർഗോഡ്', headquarters: 'Kasaragod', description: "Kerala's northernmost district, known for Theyyam, Yakshagana, the Ananthapura Lake Temple and a multilingual cultural heritage." },
  Kollam: { name_ml: 'കൊല്ലം', headquarters: 'Kollam', description: "The historic port district on Ashtamudi Lake, known for cashew and coir, the Oachira temple traditions and Kollam Pooram." },
  Kottayam: { name_ml: 'കോട്ടയം', headquarters: 'Kottayam', description: "The land of letters, latex and lakes: home to Manarcad, Thirunakkara and Kerala's earliest printing presses." },
  Kozhikode: { name_ml: 'കോഴിക്കോട്', headquarters: 'Kozhikode', description: "The city of spices and the Zamorin's legacy, with the historic Tali Temple, the Kallayi river and a celebrated food culture." },
  Malappuram: { name_ml: 'മലപ്പുറം', headquarters: 'Malappuram', description: "A Malabar district of rivers, laterite hills and a rich Mappila cultural heritage, from the Bharathapuzha to the Nilambur forests." },
  Palakkad: { name_ml: 'പാലക്കാട്', headquarters: 'Palakkad', description: "The gateway to Kerala through the Palakkad Gap: home to the Kalpathy Ratholsavam and the cycle of poorams of the central region." },
  Pathanamthitta: { name_ml: 'പത്തനംതിട്ട', headquarters: 'Pathanamthitta', description: "The pilgrim district of Kerala, home to Sabarimala, the Pamba river valley and the Aranmula boat race." },
  Thiruvananthapuram: { name_ml: 'തിരുവനന്തപുരം', headquarters: 'Thiruvananthapuram', description: "Kerala's capital district, home to the Padmanabhaswamy Temple, Attukal Bhagavathy Temple and a long coastline along the Arabian Sea." },
  Thrissur: { name_ml: 'തൃശ്ശൂർ', headquarters: 'Thrissur', description: "The cultural capital of Kerala, home to Vadakkunnathan Temple, Guruvayur and the world-famous Thrissur Pooram." },
  Wayanad: { name_ml: 'വയനാട്', headquarters: 'Kalpetta', description: "The green highland district of the Western Ghats, home to Valliyoorkkavu and ancient tribal heritage." },
};

const DENOM_MAP: Record<string, string> = {
  catholic: 'Catholic', roman_catholic: 'Roman Catholic', syro_malabar_catholic: 'Syro-Malabar Catholic', syro_malabar: 'Syro-Malabar Catholic',
  latin_catholic: 'Latin Catholic', latin: 'Latin Catholic', orthodox: 'Orthodox', indian_orthodox: 'Indian Orthodox', syriac_orthodox: 'Syriac Orthodox',
  jacobite: 'Jacobite Orthodox', jacobite_syrian: 'Jacobite Orthodox', malankara_catholic: 'Malankara Catholic', marthoma: 'Mar Thoma',
  csi: 'Church of South India', protestant: 'Protestant', pentecostal: 'Pentecostal', anglican: 'Anglican', baptist: 'Baptist',
  evangelical: 'Evangelical', hindu: '', shaivism: '', shaktism: '', vaishnavism: '',
};

function denominationLabel(raw: string): string {
  const k = raw.trim().toLowerCase();
  if (!k) return '';
  if (DENOM_MAP[k] !== undefined) return DENOM_MAP[k];
  return k.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function diceTokens(a: string, b: string): number {
  const A = new Set(normalizeName(a).split(' ').filter((t) => t.length > 1));
  const B = new Set(normalizeName(b).split(' ').filter((t) => t.length > 1));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return (2 * inter) / (A.size + B.size);
}

interface OSMRecord {
  osm: string; name: string; lat: number; lon: number; religion: string; denomination: string; name_ml: string;
  website: string; phone: string; wikidata: string; wikipedia: string; addr_city: string; addr_street: string; addr_postcode: string; building: string;
}
interface WDRecord {
  qid: string; kind: string; label: string | null; desc: string | null; coord: string; images: string[]; websites: string[]; denoms: string[]; religions: string[]; admins: string[]; sitelinks: number;
}
interface InstitutionSeed {
  slug: string; name: string; name_local: string | null; type: 'temple' | 'church'; denomination: string | null;
  address: string | null; latitude: number; longitude: number; description: string | null; history: string | null;
  website: string | null; phone: string | null; osm_id: string | null; wikidata_qid: string | null; source: string; source_url: string | null;
}

function parsePoint(wkt: string): { lon: number; lat: number } | null {
  const m = wkt.match(/POINT\(([-\d.]+)\s+([-\d.]+)\)/);
  return m ? { lon: Number(m[1]), lat: Number(m[2]) } : null;
}

function wdType(w: WDRecord): 'temple' | 'church' {
  const s = `${w.label ?? ''} ${w.desc ?? ''} ${(w.denoms ?? []).join(' ')}`.toLowerCase();
  const hinduStrong = /\b(hindu temple|kovil|kshethram|kshetram|devaswom|bhagavathi|bhagavathy|sree krishna|sri krishna|shiva temple|vishnu temple|sastha|ayyappa|ganapathi|murugan|devi temple)\b/.test(s);
  const churchStrong = /\b(church|basilica|cathedral|parish|chapel|diocese|archdiocese|marthoma|mar thoma|catholic|orthodox|syrian|jacobite|malankara|csi|pentecostal|protestant|anglican|baptist|brethren|shrine of st|st\.? [a-z]+'s|saint [a-z]+)\b/.test(s);
  if (churchStrong && !hinduStrong) return 'church';
  if (/\b(hindu|temple|kovil|devaswom)\b/.test(s) && !churchStrong) return 'temple';
  return w.kind === 'church' ? 'church' : 'temple';
}

function isGenericDesc(desc: string | null): boolean {
  if (!desc) return true;
  return /^(hindu temple|temple|church|church building|cathedral|basilica|building|religious building|place of worship|shrine|chapel)( in|,)? (india|kerala|kerala, india|india\.?)?$/i.test(desc.trim()) || desc.trim().length < 12;
}

async function seedGeography() {
  const districts = JSON.parse(fs.readFileSync(path.join(DATA, 'raw/geo/district.geojson'), 'utf8'));
  const taluks = JSON.parse(fs.readFileSync(path.join(DATA, 'raw/geo/taluk.geojson'), 'utf8'));
  console.log(`Geography: ${districts.features.length} districts, ${taluks.features.length} taluks`);
  // Source layers carry Z=0 coordinates and a few invalid rings; normalise to 2D valid MultiPolygons.
  const GEOM = (ph: string) => `ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(${ph}), 4326))), 3))`;
  // The census taluk layer spells the capital district "Thiruvanthapuram"; normalise it.
  const DISTRICT_ALIASES: Record<string, string> = { thiruvanthapuram: 'Thiruvananthapuram', trivandrum: 'Thiruvananthapuram' };
  for (const f of districts.features) {
    const name = String(f.properties.DISTRICT).trim();
    const slug = slugify(name);
    const meta = DISTRICT_META[name] ?? { name_ml: '', headquarters: '', description: '' };
    await query(
      `INSERT INTO districts (slug, name, name_ml, headquarters, centroid, boundary, area_km2, description)
       VALUES ($1, $2, $3, $4,
               ST_Centroid(${GEOM('$5')})::geography,
               ${GEOM('$6')},
               ST_Area(${GEOM('$7')}::geography) / 1000000.0, $8)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, name_ml = EXCLUDED.name_ml, headquarters = EXCLUDED.headquarters,
         centroid = EXCLUDED.centroid, boundary = EXCLUDED.boundary, area_km2 = EXCLUDED.area_km2, description = EXCLUDED.description`,
      [slug, name, meta.name_ml, meta.headquarters, JSON.stringify(f.geometry), JSON.stringify(f.geometry), JSON.stringify(f.geometry), meta.description],
    );
  }
  const districtRows = await query<{ id: number; name: string }>(`SELECT id, name FROM districts`);
  const byName = new Map(districtRows.map((d) => [d.name.toLowerCase(), d.id]));
  let inserted = 0;
  for (const f of taluks.features) {
    const name = String(f.properties.TALUK).trim();
    const rawDistrict = String(f.properties.DISTRICT).trim();
    const districtName = DISTRICT_ALIASES[rawDistrict.toLowerCase()] ?? rawDistrict;
    const districtId = byName.get(districtName.toLowerCase());
    if (!districtId) { console.warn('  ! taluk district not found:', name, rawDistrict); continue; }
    await query(
      `INSERT INTO taluks (district_id, slug, name, centroid, boundary, area_km2)
       VALUES ($1, $2, $3,
               ST_Centroid(${GEOM('$4')})::geography,
               ${GEOM('$5')},
               ST_Area(${GEOM('$6')}::geography) / 1000000.0)
       ON CONFLICT (district_id, slug) DO UPDATE SET name = EXCLUDED.name, centroid = EXCLUDED.centroid, boundary = EXCLUDED.boundary, area_km2 = EXCLUDED.area_km2`,
      [districtId, slugify(name), name, JSON.stringify(f.geometry), JSON.stringify(f.geometry), JSON.stringify(f.geometry)],
    );
    inserted++;
  }
  console.log(`  inserted/updated ${inserted} taluks`);
}

function buildInstitutions(): InstitutionSeed[] {
  const osmRaw = JSON.parse(fs.readFileSync(path.join(DATA, 'raw/osm/worship.json'), 'utf8')) as OSMRecord[];
  const wdRaw = JSON.parse(fs.readFileSync(path.join(DATA, 'raw/wikidata/institutions.json'), 'utf8')) as WDRecord[];
  console.log(`Institutions: ${osmRaw.length} OSM + ${wdRaw.length} Wikidata raw records`);

  // ---- 1. Deduplicate OSM records (same normalised name within ~110 m) ----
  const osmByKey = new Map<string, OSMRecord>();
  for (const o of osmRaw) {
    const name = cleanLine(o.name, 140);
    if (name.length < 2) continue;
    const lat = Number(o.lat), lon = Number(o.lon);
    if (!(lat >= 8.0 && lat <= 13.0 && lon >= 74.5 && lon <= 77.8)) continue;
    const key = `${normalizeName(name)}|${Math.round(lat * 500)}|${Math.round(lon * 500)}`;
    const prev = osmByKey.get(key);
    const richness = (x: OSMRecord) => (x.website ? 1 : 0) + (x.phone ? 1 : 0) + (x.name_ml ? 1 : 0) + (x.wikidata ? 2 : 0) + (x.denomination ? 1 : 0);
    if (!prev || richness(o) > richness(prev)) osmByKey.set(key, { ...o, name, lat, lon });
  }
  const keptOSM = [...osmByKey.values()];
  console.log(`  OSM after de-duplication: ${keptOSM.length}`);

  // ---- 2. Grid index for matching Wikidata items to OSM features ----
  const cell = 0.01;
  const grid = new Map<string, number[]>();
  const cellKey = (lat: number, lon: number) => `${Math.floor(lat / cell)}:${Math.floor(lon / cell)}`;
  keptOSM.forEach((o, i) => {
    const k = cellKey(o.lat, o.lon);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k)!.push(i);
  });
  const nearOSM = (lat: number, lon: number): number[] => {
    const out: number[] = [];
    const ci = Math.floor(lat / cell), cj = Math.floor(lon / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = grid.get(`${ci + a}:${cj + b}`);
      if (list) out.push(...list);
    }
    return out;
  };
  const distM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const dx = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
    const dy = (lat2 - lat1) * 110540;
    return Math.hypot(dx, dy);
  };

  // Map OSM items that already carry a Wikidata QID
  const osmByQid = new Map<string, number>();
  keptOSM.forEach((o, i) => { if (o.wikidata && /^Q\d+$/.test(o.wikidata)) osmByQid.set(o.wikidata, i); });

  const enriched = new Map<number, OSMRecord & { wdDesc?: string }>();
  const wdOnly: (WDRecord & { lat: number; lon: number; type: 'temple' | 'church' })[] = [];

  for (const w of wdRaw) {
    const label = cleanLine(w.label ?? '', 160);
    if (label.length < 2) continue;
    const pt = parsePoint(w.coord);
    if (!pt) continue;
    if (!(pt.lat >= 8.0 && pt.lat <= 13.0 && pt.lon >= 74.5 && pt.lon <= 77.8)) continue;
    if (/festival|film|movie|award|college|school|seminar|convention|diocese$|archdiocese$/i.test(label)) continue;
    const type = wdType(w);
    const candidateIdx = new Set<number>();
    const tagged = osmByQid.get(w.qid);
    if (tagged !== undefined) candidateIdx.add(tagged);
    for (const idx of nearOSM(pt.lat, pt.lon)) {
      const o = keptOSM[idx]!;
      const oType = o.religion === 'christian' ? 'church' : 'temple';
      if (oType !== type) continue;
      const d = distM(pt.lat, pt.lon, o.lat, o.lon);
      const sim = diceTokens(label, o.name);
      if (d <= 35 || (d <= 150 && sim >= 0.34) || (d <= 500 && sim >= 0.5)) candidateIdx.add(idx);
    }
    if (candidateIdx.size) {
      // pick closest
      let best = -1, bestD = Infinity;
      for (const idx of candidateIdx) {
        const o = keptOSM[idx]!;
        const d = distM(pt.lat, pt.lon, o.lat, o.lon) - (o.wikidata === w.qid ? 500 : 0);
        if (d < bestD) { bestD = d; best = idx; }
      }
      const o = keptOSM[best]!;
      const cur = enriched.get(best) ?? { ...o };
      if (!cur.wikidata) cur.wikidata = w.qid;
      if (!isGenericDesc(w.desc)) cur.wdDesc = cur.wdDesc ?? w.desc!;
      enriched.set(best, cur);
    } else {
      wdOnly.push({ ...w, label, lat: pt.lat, lon: pt.lon, type });
    }
  }

  const all: InstitutionSeed[] = [];
  const usedSlugs = new Set<string>();
  const uniqueSlug = (name: string, hint?: string) => {
    const root = slugify(name).slice(0, 60) + (hint ? `-${hint}` : '');
    let slug = root, n = 2;
    while (usedSlugs.has(slug)) slug = `${root}-${n++}`;
    usedSlugs.add(slug);
    return slug;
  };

  let mergedCount = 0, osmOnlyCount = 0;
  keptOSM.forEach((o, i) => {
    const e = enriched.get(i);
    const type: 'temple' | 'church' = o.religion === 'christian' ? 'church' : 'temple';
    const website = safeHttpUrl(o.website || '');
    const addressParts = [o.addr_street, o.addr_city].map((s) => cleanLine(s, 120)).filter(Boolean);
    const qid = e?.wikidata && /^Q\d+$/.test(e.wikidata) ? e.wikidata : null;
    if (qid) mergedCount++; else osmOnlyCount++;
    all.push({
      slug: uniqueSlug(o.name, type === 'temple' ? 'tpl' : 'chr'),
      name: cleanLine(o.name, 140),
      name_local: cleanLine(o.name_ml, 160) || null,
      type,
      denomination: denominationLabel(o.denomination) || null,
      address: addressParts.length ? addressParts.join(', ') : null,
      latitude: o.lat, longitude: o.lon,
      description: e?.wdDesc ? cleanText(e.wdDesc, 600) : null,
      history: null,
      website,
      phone: cleanLine(o.phone, 30) || null,
      osm_id: o.osm || null,
      wikidata_qid: qid,
      source: qid ? 'osm+wikidata' : 'osm',
      source_url: `https://www.openstreetmap.org/${o.osm}`,
    });
  });

  let wdAdded = 0;
  for (const w of wdOnly) {
    const desc = !isGenericDesc(w.desc) ? cleanText(w.desc!, 600) : null;
    const website = safeHttpUrl((w.websites ?? []).find((u) => /^https?:\/\//.test(u)) || '');
    all.push({
      slug: uniqueSlug(w.label!, w.type === 'temple' ? 'tpl' : 'chr'),
      name: cleanLine(w.label!, 140),
      name_local: null,
      type: w.type,
      denomination: w.type === 'church' ? denominationLabel((w.denoms ?? [])[0] ?? '') || null : null,
      address: null,
      latitude: w.lat, longitude: w.lon,
      description: desc,
      history: null,
      website,
      phone: null,
      osm_id: null,
      wikidata_qid: w.qid,
      source: 'wikidata',
      source_url: `https://www.wikidata.org/wiki/${w.qid}`,
    });
    wdAdded++;
  }
  console.log(`  merged with Wikidata: ${mergedCount}, OSM-only: ${osmOnlyCount}, Wikidata-only added: ${wdAdded}`);
  return all;
}

async function seedInstitutions() {
  const items = buildInstitutions();
  const inserted = await withTransaction(async (client) => {
    await client.query(`DELETE FROM institutions`);
    const chunkSize = 1500;
    let total = 0;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const res = await client.query(
        `WITH rec AS (
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(
             slug text, name text, name_local text, type text, denomination text, address text,
             latitude double precision, longitude double precision, description text, history text,
             website text, phone text, osm_id text, wikidata_qid text, source text, source_url text)
         ), pts AS (
           SELECT rec.*, ST_SetSRID(ST_MakePoint(longitude, latitude), 4326) AS geom FROM rec
         ), located AS (
           SELECT pts.*, d.id AS district_id,
                  (SELECT t.id FROM taluks t WHERE t.district_id = d.id
                    ORDER BY (ST_Contains(t.boundary, pts.geom)) DESC, ST_Distance(t.boundary, pts.geom) ASC LIMIT 1) AS taluk_id
           FROM pts
           JOIN LATERAL (
             SELECT dd.id FROM districts dd
             WHERE ST_Contains(dd.boundary, pts.geom)
                OR (NOT EXISTS (SELECT 1 FROM districts d2 WHERE ST_Contains(d2.boundary, pts.geom))
                    AND ST_DWithin(dd.boundary::geography, pts.geom::geography, 5000))
             ORDER BY ST_Contains(dd.boundary, pts.geom) DESC, ST_Distance(dd.boundary, pts.geom) ASC
             LIMIT 1
           ) d ON true
         )
         INSERT INTO institutions (slug, name, name_local, type, denomination, district_id, taluk_id, address, location, description, history, website, phone, osm_id, wikidata_qid, source, source_url, verified_at)
         SELECT slug, name, name_local, type, denomination, district_id,
                CASE WHEN taluk_id IS NOT NULL AND EXISTS (SELECT 1 FROM taluks t2 WHERE t2.id = taluk_id AND (ST_Contains(t2.boundary, geom) OR ST_DWithin(t2.boundary::geography, geom::geography, 2500))) THEN taluk_id ELSE NULL END,
                address, geom::geography, description, history, website, phone, osm_id, wikidata_qid, source, source_url, now()
         FROM located
         ON CONFLICT DO NOTHING`,
        [JSON.stringify(chunk)],
      );
      total += res.rowCount ?? 0;
    }
    return total;
  });
  console.log(`  inserted ${inserted} institutions`);
  const stats = await query<any>(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE taluk_id IS NULL)::int AS no_taluk,
            count(*) FILTER (WHERE type='temple')::int AS temples, count(*) FILTER (WHERE type='church')::int AS churches,
            count(*) FILTER (WHERE description IS NOT NULL)::int AS with_desc, count(*) FILTER (WHERE wikidata_qid IS NOT NULL)::int AS with_wikidata
     FROM institutions`,
  );
  console.log('  ', stats[0]);
  const byDistrict = await query<any>(`SELECT d.name, count(i.id)::int AS n FROM districts d LEFT JOIN institutions i ON i.district_id = d.id GROUP BY d.name ORDER BY n DESC`);
  console.log('  per district:', byDistrict.map((r) => `${r.name} ${r.n}`).join(', '));
}

async function seedPhotos() {
  const manifestPath = path.join(DATA, 'seed/photos.json');
  if (!fs.existsSync(manifestPath)) { console.log('Photos: no manifest yet (data/seed/photos.json) — skipping'); return; }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: any[] };
  let n = 0;
  for (const p of manifest.items) {
    const inst = await query<{ id: string }>(`SELECT id FROM institutions WHERE wikidata_qid = $1`, [p.wikidata_qid]);
    if (!inst.length) continue;
    await query(`DELETE FROM institution_photos WHERE institution_id = $1 AND storage_key = $2`, [inst[0]!.id, p.storage_key]);
    await query(
      `INSERT INTO institution_photos (institution_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [inst[0]!.id, p.storage_key, p.thumb_key, p.medium_key, p.width ?? null, p.height ?? null, p.caption ?? null, p.attribution, p.license ?? null, p.source_url ?? null, p.is_primary !== false],
    );
    n++;
  }
  console.log(`Photos: attached ${n} seeded photos`);
}

async function seedFestivals() {
  const file = path.join(DATA, 'seed/festivals.curated.json');
  if (!fs.existsSync(file)) { console.log('Festivals: no curated file — skipping'); return; }
  const curated = JSON.parse(fs.readFileSync(file, 'utf8')) as any[];
  let fCount = 0, eCount = 0;
  const failures: string[] = [];
  for (const f of curated) {
    const anchor = f.institution as { wikidata_qid?: string; osm_id?: string };
    const rows = await query<{ id: string; name: string }>(
      `SELECT id, name FROM institutions WHERE ($1::text IS NOT NULL AND wikidata_qid = $1) OR ($2::text IS NOT NULL AND osm_id = $2) LIMIT 1`,
      [anchor.wikidata_qid ?? null, anchor.osm_id ?? null],
    );
    if (!rows.length) { failures.push(`${f.name} → institution not found (${JSON.stringify(anchor)})`); continue; }
    if (!CATEGORIES.includes(f.category)) { failures.push(`${f.name} → unknown category ${f.category}`); continue; }
    const inst = rows[0]!;
    const slug = f.slug ? slugify(f.slug) : `${slugify(f.name)}-${slugify(inst.name).slice(0, 24).replace(/-+$/, '')}`;
    await query(`DELETE FROM festivals WHERE slug = $1`, [slug]);
    const fest = await query<{ id: string }>(
      `INSERT INTO festivals (institution_id, slug, name, name_local, category, description, main_day_rule, programmes, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9) RETURNING id`,
      [inst.id, slug, cleanLine(f.name, 140), cleanLine(f.name_local ?? '', 160) || null, f.category, cleanText(f.description, 3000), cleanLine(f.main_day_rule ?? '', 240) || null, JSON.stringify(f.programmes ?? []), f.last_verified_at ?? new Date().toISOString()],
    );
    fCount++;
    for (const e of f.editions ?? []) {
      await query(
        `INSERT INTO festival_editions (festival_id, year, start_date, end_date, main_day, programmes, notes, source, source_url, last_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
         ON CONFLICT (festival_id, year) DO UPDATE SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, main_day = EXCLUDED.main_day,
           programmes = EXCLUDED.programmes, notes = EXCLUDED.notes, source = EXCLUDED.source, source_url = EXCLUDED.source_url, last_verified_at = EXCLUDED.last_verified_at, updated_at = now()`,
        [fest[0]!.id, e.year, e.start_date, e.end_date, e.main_day ?? null, JSON.stringify(e.programmes ?? []), cleanText(e.notes ?? '', 1000) || null, cleanLine(e.source ?? '', 200) || null, safeHttpUrl(e.source_url ?? '') ?? null, e.verified_at ?? f.last_verified_at ?? new Date().toISOString()],
      );
      eCount++;
    }
  }
  console.log(`Festivals: ${fCount} festivals, ${eCount} editions`);
  if (failures.length) console.warn('  ! unresolved festival seeds:\n   - ' + failures.join('\n   - '));
}

async function seedFestivalPhotos() {
  const manifestPath = path.join(DATA, 'seed/photos.json');
  if (!fs.existsSync(manifestPath)) return;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { items: any[] };
  const items = manifest.items.filter((p) => p.kind === 'festival');
  let n = 0;
  for (const p of items) {
    const fest = await query<{ id: string }>(`SELECT id FROM festivals WHERE slug = $1`, [p.festival_slug]);
    if (!fest.length) continue;
    await query(`DELETE FROM festival_photos WHERE festival_id = $1 AND storage_key = $2`, [fest[0]!.id, p.storage_key]);
    await query(
      `INSERT INTO festival_photos (festival_id, edition_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url)
       VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [fest[0]!.id, p.storage_key, p.thumb_key, p.medium_key, p.width ?? null, p.height ?? null, p.caption ?? null, p.attribution, p.license ?? null, p.source_url ?? null],
    );
    n++;
  }
  console.log(`Photos: attached ${n} seeded festival photos`);
}

async function main() {
  console.log('Seeding ULSAVAM KERALA…');
  await seedGeography();
  await seedInstitutions();
  await seedPhotos();
  await seedFestivals();
  await seedFestivalPhotos();
  await pool.end();
  console.log('Seed complete.');
}

main().catch(async (err) => { console.error(err); try { await pool.end(); } catch { /* ignore */ } process.exit(1); });
