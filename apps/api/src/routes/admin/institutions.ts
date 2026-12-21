import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { one, query } from '../../db.js';
import { HttpError, clampInt, cleanLine, cleanText, normalizePhone, safeHttpUrl, slugify, todayISO } from '../../lib/core.js';
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, deleteKeys, processImage, publicMediaUrl, storePublicImage } from '../../lib/storage.js';
import { photoJson } from '../public/institutions.js';
import { writeAudit } from '../../lib/admin-auth.js';
import { readMultipart } from './util.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const baseFields = {
  name: z.string().trim().min(2).max(140),
  name_local: z.string().max(160).optional().nullable(),
  type: z.enum(['temple', 'church']),
  denomination: z.string().max(80).optional().nullable(),
  district_id: z.coerce.number().int().positive(),
  taluk_id: z.coerce.number().int().positive().nullable().optional(),
  address: z.string().max(300).optional().nullable(),
  latitude: z.coerce.number().min(8).max(13),
  longitude: z.coerce.number().min(74.5).max(77.8),
  description: z.string().max(5000).optional().nullable(),
  history: z.string().max(5000).optional().nullable(),
  website: z.string().max(300).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  status: z.enum(['published', 'hidden', 'archived']).optional(),
};

const createSchema = z.object(baseFields);
const updateSchema = z.object(baseFields).partial();

function normOptionalText(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return null;
  const s = cleanText(v, max);
  return s || null;
}
function normOptionalLine(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return null;
  const s = cleanLine(v, max);
  return s || null;
}

/** Locate the district & taluk for a pin using the real boundary polygons (nearest within tolerance). */
async function locate(lat: number, lon: number, preferredDistrictId?: number): Promise<{ district_id: number | null; taluk_id: number | null }> {
  const district = preferredDistrictId
    ? await one<{ id: number }>(`SELECT id FROM districts WHERE id = $1`, [preferredDistrictId])
    : await one<{ id: number }>(
        `SELECT id FROM districts WHERE ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326))
            OR ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 1500)
         ORDER BY ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) DESC,
                  ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
        [lat, lon],
      );
  if (!district) return { district_id: null, taluk_id: null };
  const taluk = await one<{ id: number }>(
    `SELECT id FROM taluks WHERE district_id = $3
       AND (ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326))
            OR ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 2500))
     ORDER BY ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) DESC,
              ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
    [lat, lon, district.id],
  );
  return { district_id: district.id, taluk_id: taluk?.id ?? null };
}

export const adminInstitutionRoutes: FastifyPluginAsync = async (fastify) => {
  // ---- List ----
  fastify.get('/institutions', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = clampInt(q.limit, 25, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 1000000);
    const today = todayISO();
    const params: unknown[] = [];
    const where: string[] = [];
    if (q.status && ['published', 'hidden', 'archived', 'all'].includes(q.status)) {
      if (q.status !== 'all') { params.push(q.status); where.push(`i.status = $${params.length}`); }
    } else where.push(`i.status <> 'archived'`);
    if (q.district) { params.push(q.district); where.push(`d.slug = $${params.length}`); }
    if (q.taluk) { params.push(clampInt(q.taluk, 0, 1, 1e9)); where.push(`i.taluk_id = $${params.length}`); }
    if (q.type && ['temple', 'church'].includes(q.type)) { params.push(q.type); where.push(`i.type = $${params.length}`); }
    if (q.source && ['osm', 'osm+wikidata', 'wikidata', 'community'].includes(q.source)) { params.push(q.source); where.push(`i.source = $${params.length}`); }
    if (q.has_festivals === 'true') where.push(`EXISTS (SELECT 1 FROM festivals f WHERE f.institution_id = i.id)`);
    if (q.no_festivals === 'true') where.push(`NOT EXISTS (SELECT 1 FROM festivals f WHERE f.institution_id = i.id)`);
    if (q.q) {
      params.push(`%${q.q.slice(0, 80)}%`);
      const p = `$${params.length}`;
      where.push(`(i.name ILIKE ${p} OR COALESCE(i.name_local, '') ILIKE ${p} OR i.slug ILIKE ${p})`);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const todayIdx = params.length + 1;
    const [rows, total] = await Promise.all([
      query<any>(
        `SELECT i.id, i.slug, i.name, i.name_local, i.type, i.denomination, i.address, i.status, i.source, i.wikidata_qid, i.osm_id,
                i.verified_at, i.created_at, d.id AS district_id, d.slug AS district_slug, d.name AS district_name,
                t.id AS taluk_id, t.name AS taluk_name, ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
                (SELECT count(*)::int FROM festivals f WHERE f.institution_id = i.id) AS festival_count,
                (SELECT count(*)::int FROM institution_photos ip WHERE ip.institution_id = i.id) AS photo_count,
                (SELECT ip.thumb_key FROM institution_photos ip WHERE ip.institution_id = i.id ORDER BY is_primary DESC, created_at ASC LIMIT 1) AS thumb_key,
                (SELECT min(fe.start_date) FROM festivals f JOIN festival_editions fe ON fe.festival_id = f.id WHERE f.institution_id = i.id AND f.status = 'published' AND fe.end_date >= $${todayIdx}) AS next_start
         FROM institutions i JOIN districts d ON d.id = i.district_id LEFT JOIN taluks t ON t.id = i.taluk_id
         ${whereSql}
         ORDER BY i.updated_at DESC, i.name ASC LIMIT ${limit} OFFSET ${offset}`,
        [...params, today],
      ),
      one<any>(`SELECT count(*)::int AS n FROM institutions i JOIN districts d ON d.id = i.district_id ${whereSql}`, params),
    ]);
    return {
      total: total?.n ?? 0, limit, offset,
      items: rows.map((r: any) => ({
        id: r.id, slug: r.slug, name: r.name, name_local: r.name_local, type: r.type, denomination: r.denomination,
        address: r.address, status: r.status, source: r.source, wikidata_qid: r.wikidata_qid, osm_id: r.osm_id,
        verified_at: r.verified_at, created_at: r.created_at,
        district: { id: r.district_id, slug: r.district_slug, name: r.district_name },
        taluk: r.taluk_id ? { id: r.taluk_id, name: r.taluk_name } : null,
        latitude: Number(r.latitude), longitude: Number(r.longitude),
        festival_count: r.festival_count, photo_count: r.photo_count,
        thumb: r.thumb_key ? publicMediaUrl(r.thumb_key) : null,
        next_start: r.next_start ?? null,
      })),
    };
  });

  // ---- Create ----
  fastify.post('/institutions', async (req, reply) => {
    const ctx = req.adminCtx!;
    const parsed = createSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the institution details.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data;
    const district = await one<any>(`SELECT id, name FROM districts WHERE id = $1`, [p.district_id]);
    if (!district) throw new HttpError(422, 'District not found.', 'validation_error', { district_id: 'Choose a district' });
    let talukId: number | null = p.taluk_id ?? null;
    if (p.taluk_id) {
      const t = await one<any>(`SELECT id FROM taluks WHERE id = $1 AND district_id = $2`, [p.taluk_id, p.district_id]);
      if (!t) throw new HttpError(422, 'That taluk does not belong to the chosen district.', 'validation_error', { taluk_id: 'Choose a taluk in this district' });
    } else {
      talukId = (await locate(p.latitude, p.longitude, p.district_id)).taluk_id;
    }
    const website = p.website ? safeHttpUrl(p.website) : null;
    if (p.website && !website) throw new HttpError(422, 'Website must be a valid http(s) URL.', 'validation_error', { website: 'Enter a valid URL' });
    const phone = p.phone ? normalizePhone(p.phone) : null;
    if (p.phone && !phone) throw new HttpError(422, 'Phone number looks invalid.', 'validation_error', { phone: 'Enter a valid phone number' });
    const root = slugify(p.name) || 'institution';
    let slug = root;
    for (let i = 2; await one(`SELECT 1 FROM institutions WHERE slug = $1`, [slug]); i++) slug = `${root}-${i}`;
    const row = await one<any>(
      `INSERT INTO institutions (slug, name, name_local, type, denomination, district_id, taluk_id, address, location, description, history, website, phone, source, status, verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography, $11, $12, $13, $14, 'admin', $15, now())
       RETURNING id, slug`,
      [slug, cleanLine(p.name, 140), normOptionalLine(p.name_local, 160), p.type, normOptionalLine(p.denomination, 80), p.district_id, talukId,
       normOptionalLine(p.address, 300), p.latitude, p.longitude, normOptionalText(p.description, 5000), normOptionalText(p.history, 5000), website, phone, p.status ?? 'published'],
    );
    await writeAudit(req, ctx.admin.id, 'institution.created', 'institution', row.id, { name: p.name, district: district.name });
    reply.code(201);
    return { id: row.id, slug: row.slug };
  });

  // ---- Detail ----
  fastify.get('/institutions/:id', async (req) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Institution not found.', 'not_found');
    const i = await one<any>(
      `SELECT i.*, d.slug AS district_slug, d.name AS district_name, t.slug AS taluk_slug, t.name AS taluk_name,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude
       FROM institutions i JOIN districts d ON d.id = i.district_id LEFT JOIN taluks t ON t.id = i.taluk_id WHERE i.id = $1`, [id]);
    if (!i) throw new HttpError(404, 'Institution not found.', 'not_found');
    const [photos, festivals] = await Promise.all([
      query<any>(`SELECT * FROM institution_photos WHERE institution_id = $1 ORDER BY is_primary DESC, created_at ASC`, [id]),
      query<any>(
        `SELECT f.id, f.slug, f.name, f.category, f.status,
                (SELECT count(*)::int FROM festival_editions fe WHERE fe.festival_id = f.id) AS edition_count,
                (SELECT min(fe.start_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= CURRENT_DATE) AS next_start
         FROM festivals f WHERE f.institution_id = $1 ORDER BY f.name`, [id]),
    ]);
    return {
      institution: {
        id: i.id, slug: i.slug, name: i.name, name_local: i.name_local, type: i.type, denomination: i.denomination,
        district: { id: i.district_id, slug: i.district_slug, name: i.district_name },
        taluk: i.taluk_id ? { id: i.taluk_id, slug: i.taluk_slug, name: i.taluk_name } : null,
        address: i.address, latitude: Number(i.latitude), longitude: Number(i.longitude),
        description: i.description, history: i.history, website: i.website, phone: i.phone,
        source: i.source, source_url: i.source_url, osm_id: i.osm_id, wikidata_qid: i.wikidata_qid,
        status: i.status, verified_at: i.verified_at, created_at: i.created_at, updated_at: i.updated_at,
      },
      photos: photos.map((p: any) => ({ ...photoJson(p), is_primary: p.is_primary, status: p.status, created_at: p.created_at })),
      festivals,
    };
  });

  // ---- Update ----
  fastify.patch('/institutions/:id', async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Institution not found.', 'not_found');
    const cur = await one<any>(`SELECT * FROM institutions WHERE id = $1`, [id]);
    if (!cur) throw new HttpError(404, 'Institution not found.', 'not_found');
    const parsed = updateSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the institution details.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data as Record<string, any>;
    const sets: string[] = [];
    const params: unknown[] = [id];
    const set = (col: string, val: unknown) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (p.name !== undefined) {
      const name = cleanLine(p.name, 140);
      if (name.length < 2) throw new HttpError(422, 'Name is too short.', 'validation_error', { name: 'Name is too short' });
      set('name', name);
    }
    if (p.name_local !== undefined) set('name_local', normOptionalLine(p.name_local, 160));
    if (p.type !== undefined) set('type', p.type);
    if (p.denomination !== undefined) set('denomination', p.type === 'temple' ? null : normOptionalLine(p.denomination, 80));
    if (p.address !== undefined) set('address', normOptionalLine(p.address, 300));
    if (p.description !== undefined) set('description', normOptionalText(p.description, 5000));
    if (p.history !== undefined) set('history', normOptionalText(p.history, 5000));
    if (p.website !== undefined) {
      if (p.website === null || p.website === '') set('website', null);
      else {
        const url = safeHttpUrl(p.website);
        if (!url) throw new HttpError(422, 'Website must be a valid http(s) URL.', 'validation_error', { website: 'Enter a valid URL' });
        set('website', url);
      }
    }
    if (p.phone !== undefined) {
      if (p.phone === null || p.phone === '') set('phone', null);
      else {
        const ph = normalizePhone(p.phone);
        if (!ph) throw new HttpError(422, 'Phone number looks invalid.', 'validation_error', { phone: 'Enter a valid phone number' });
        set('phone', ph);
      }
    }
    if (p.status !== undefined) set('status', p.status);
    if (p.district_id !== undefined) {
      const d = await one<any>(`SELECT id FROM districts WHERE id = $1`, [p.district_id]);
      if (!d) throw new HttpError(422, 'District not found.', 'validation_error', { district_id: 'Unknown district' });
      set('district_id', p.district_id);
      if (p.taluk_id === undefined) set('taluk_id', null);
    }
    if (p.taluk_id !== undefined) {
      if (p.taluk_id === null) set('taluk_id', null);
      else {
        const districtId = p.district_id ?? cur.district_id;
        const t = await one<any>(`SELECT id FROM taluks WHERE id = $1 AND district_id = $2`, [p.taluk_id, districtId]);
        if (!t) throw new HttpError(422, 'That taluk does not belong to the district.', 'validation_error', { taluk_id: 'Choose a taluk in this district' });
        set('taluk_id', p.taluk_id);
      }
    }
    if (p.latitude !== undefined || p.longitude !== undefined) {
      const lat = p.latitude ?? (await one<any>(`SELECT ST_Y(location::geometry) AS y FROM institutions WHERE id = $1`, [id])).y;
      const lon = p.longitude ?? (await one<any>(`SELECT ST_X(location::geometry) AS x FROM institutions WHERE id = $1`, [id])).x;
      params.push(Number(lat), Number(lon));
      sets.push(`location = ST_SetSRID(ST_MakePoint($${params.length}, $${params.length - 1}), 4326)::geography`);
      if (p.district_id === undefined && p.taluk_id === undefined) {
        const loc = await locate(Number(lat), Number(lon));
        if (loc.district_id) {
          const prev = await one<any>(`SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lon FROM institutions WHERE id = $1`, [id]);
          if (prev && (Math.abs(Number(prev.lat) - Number(lat)) > 1e-7 || Math.abs(Number(prev.lon) - Number(lon)) > 1e-7)) {
            set('district_id', loc.district_id);
            set('taluk_id', loc.taluk_id);
          }
        }
      }
    }
    if (!sets.length) return { ok: true, unchanged: true };
    await query(`UPDATE institutions SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
    await writeAudit(req, ctx.admin.id, 'institution.updated', 'institution', id, { fields: Object.keys(p) });
    return { ok: true };
  });

  // ---- Archive (soft delete; published media retained for restore) ----
  fastify.delete('/institutions/:id', async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Institution not found.', 'not_found');
    const row = await one<any>(`UPDATE institutions SET status = 'archived', updated_at = now() WHERE id = $1 RETURNING id, name`, [id]);
    if (!row) throw new HttpError(404, 'Institution not found.', 'not_found');
    await writeAudit(req, ctx.admin.id, 'institution.archived', 'institution', id, { name: row.name });
    return { ok: true };
  });

  // ---- Photos ----
  fastify.post('/institutions/:id/photos', async (req, reply) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Institution not found.', 'not_found');
    const inst = await one<any>(`SELECT id, name FROM institutions WHERE id = $1`, [id]);
    if (!inst) throw new HttpError(404, 'Institution not found.', 'not_found');
    const { fields, files } = await readMultipart(req);
    if (!files.length) throw new HttpError(422, 'Choose at least one image to upload.', 'validation_error');
    const caption = cleanLine(fields.caption ?? '', 200) || null;
    const attribution = cleanLine(fields.attribution ?? '', 200) || 'ULSAVAM KERALA';
    const license = cleanLine(fields.license ?? '', 80) || null;
    const sourceUrl = fields.source_url ? safeHttpUrl(fields.source_url) : null;
    if (fields.source_url && !sourceUrl) throw new HttpError(422, 'Source link must be a valid http(s) URL.', 'validation_error');
    const makePrimary = fields.is_primary === 'true';
    const created: any[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i]!;
      if (!ALLOWED_MIME.includes(f.mimetype)) throw new HttpError(400, 'Photos must be JPEG, PNG or WebP images.', 'invalid_image_type');
      if (f.buffer.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
      const img = await processImage(f.buffer);
      const keys = await storePublicImage(img, { kind: 'institution', id });
      const isPrimary = makePrimary && i === 0;
      if (isPrimary) await query(`UPDATE institution_photos SET is_primary = false WHERE institution_id = $1`, [id]);
      const row = await one<any>(
        `INSERT INTO institution_photos (institution_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url, is_primary)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [id, keys.storageKey, keys.thumbKey, keys.mediumKey, img.width, img.height, caption, attribution, license, sourceUrl, isPrimary],
      );
      created.push(row);
    }
    await writeAudit(req, ctx.admin.id, 'institution.photos_uploaded', 'institution', id, { count: created.length });
    reply.code(201);
    return { ok: true, photos: created.map((r) => ({ ...photoJson(r), is_primary: r.is_primary, status: r.status, created_at: r.created_at })) };
  });

  fastify.patch('/institution-photos/:photoId', async (req) => {
    const ctx = req.adminCtx!;
    const { photoId } = req.params as { photoId: string };
    if (!UUID_RE.test(photoId)) throw new HttpError(404, 'Photo not found.', 'not_found');
    const photo = await one<any>(`SELECT * FROM institution_photos WHERE id = $1`, [photoId]);
    if (!photo) throw new HttpError(404, 'Photo not found.', 'not_found');
    const parsed = z.object({
      caption: z.string().max(200).nullable().optional(),
      attribution: z.string().max(200).optional(),
      license: z.string().max(80).nullable().optional(),
      is_primary: z.boolean().optional(),
      status: z.enum(['published', 'hidden']).optional(),
    }).safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the photo details.', 'validation_error');
    const p = parsed.data;
    if (p.is_primary === true) await query(`UPDATE institution_photos SET is_primary = false WHERE institution_id = $1`, [photo.institution_id]);
    const sets: string[] = [];
    const params: unknown[] = [photoId];
    const set = (c: string, v: unknown) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (p.caption !== undefined) set('caption', cleanLine(p.caption ?? '', 200) || null);
    if (p.attribution !== undefined) set('attribution', cleanLine(p.attribution, 200) || 'ULSAVAM KERALA');
    if (p.license !== undefined) set('license', cleanLine(p.license ?? '', 80) || null);
    if (p.is_primary !== undefined) {
      set('is_primary', p.is_primary);
      if (p.is_primary === false && photo.is_primary) throw new HttpError(422, 'Choose another photo as the primary image instead of unsetting this one.', 'validation_error');
    }
    if (p.status !== undefined) set('status', p.status);
    if (sets.length) await query(`UPDATE institution_photos SET ${sets.join(', ')} WHERE id = $1`, params);
    await writeAudit(req, ctx.admin.id, 'institution.photo_updated', 'institution_photo', photoId, { fields: Object.keys(p) });
    return { ok: true };
  });

  fastify.delete('/institution-photos/:photoId', async (req) => {
    const ctx = req.adminCtx!;
    const { photoId } = req.params as { photoId: string };
    if (!UUID_RE.test(photoId)) throw new HttpError(404, 'Photo not found.', 'not_found');
    const photo = await one<any>(`DELETE FROM institution_photos WHERE id = $1 RETURNING *`, [photoId]);
    if (!photo) throw new HttpError(404, 'Photo not found.', 'not_found');
    await deleteKeys([photo.storage_key, photo.medium_key, photo.thumb_key]);
    if (photo.is_primary) {
      const next = await one<any>(`SELECT id FROM institution_photos WHERE institution_id = $1 ORDER BY created_at ASC LIMIT 1`, [photo.institution_id]);
      if (next) await query(`UPDATE institution_photos SET is_primary = true WHERE id = $1`, [next.id]);
    }
    await writeAudit(req, ctx.admin.id, 'institution.photo_deleted', 'institution_photo', photoId, { institution_id: photo.institution_id });
    return { ok: true };
  });
};
