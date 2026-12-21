import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { one, query } from '../../db.js';
import { HttpError, clampInt, cleanLine, cleanText, safeHttpUrl, todayISO, isoDate } from '../../lib/core.js';
import { CATEGORIES } from '../../lib/schemas.js';
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, deleteKeys, processImage, publicMediaUrl, storePublicImage } from '../../lib/storage.js';
import { photoJson } from '../public/institutions.js';
import { writeAudit } from '../../lib/admin-auth.js';
import { readMultipart } from './util.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const dateStr = z.string().regex(DATE_RE, 'Use YYYY-MM-DD');
const programmeSchema = z.object({
  date: z.string().max(10).optional().nullable(),
  time: z.string().max(40).optional().nullable(),
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
});

function normProgrammes(list: unknown): any[] {
  if (!Array.isArray(list)) return [];
  return list.filter((x) => x && typeof x === 'object' && String((x as any).title ?? '').trim().length >= 2).slice(0, 20).map((x: any) => ({
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(x.date ?? '')) ? x.date : null,
    time: cleanLine(x.time ?? '', 40),
    title: cleanLine(x.title, 120),
    description: cleanText(x.description ?? '', 500),
  }));
}

const festivalCreateSchema = z.object({
  institution_id: z.string().uuid(),
  name: z.string().trim().min(2).max(140),
  name_local: z.string().max(160).optional().nullable(),
  category: z.enum(CATEGORIES),
  description: z.string().max(6000).optional().nullable(),
  main_day_rule: z.string().max(240).optional().nullable(),
  programmes: z.array(programmeSchema).max(20).optional(),
  status: z.enum(['published', 'hidden', 'archived']).optional(),
});
const festivalUpdateSchema = festivalCreateSchema.omit({ institution_id: true }).partial().extend({ verified: z.boolean().optional() });

const editionSchema = z.object({
  year: z.coerce.number().int().min(1900).max(2200),
  start_date: dateStr,
  end_date: dateStr,
  main_day: z.string().optional().nullable(),
  notes: z.string().max(1500).optional().nullable(),
  programmes: z.array(programmeSchema).max(20).optional(),
  source: z.string().max(200).optional().nullable(),
  source_url: z.string().max(400).optional().nullable(),
});

function checkEditionDates(start: string, end: string, mainDay: string | null | undefined): string | null {
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return 'Use YYYY-MM-DD dates';
  if (Number.isNaN(new Date(start + 'T00:00:00Z').getTime()) || Number.isNaN(new Date(end + 'T00:00:00Z').getTime())) return 'Invalid date';
  if (end < start) return 'End date cannot be before the start date';
  if ((new Date(end + 'T00:00:00Z').getTime() - new Date(start + 'T00:00:00Z').getTime()) / 86400000 > 90) return 'An edition cannot run longer than 90 days';
  if (mainDay && (mainDay < start || mainDay > end)) return 'Main day must fall within the edition dates';
  return null;
}

export const adminFestivalRoutes: FastifyPluginAsync = async (fastify) => {
  // ---- List ----
  fastify.get('/festivals', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = clampInt(q.limit, 25, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 1000000);
    const today = todayISO();
    const params: unknown[] = [];
    const where: string[] = [];
    if (q.status && ['published', 'hidden', 'archived', 'all'].includes(q.status)) {
      if (q.status !== 'all') { params.push(q.status); where.push(`f.status = $${params.length}`); }
    } else where.push(`f.status <> 'archived'`);
    if (q.district) { params.push(q.district); where.push(`d.slug = $${params.length}`); }
    if (q.category && (CATEGORIES as readonly string[]).includes(q.category)) { params.push(q.category); where.push(`f.category = $${params.length}`); }
    if (q.institution && UUID_RE.test(q.institution)) { params.push(q.institution); where.push(`f.institution_id = $${params.length}`); }
    if (q.q) {
      params.push(`%${q.q.slice(0, 80)}%`);
      const p = `$${params.length}`;
      where.push(`(f.name ILIKE ${p} OR COALESCE(f.name_local, '') ILIKE ${p} OR i.name ILIKE ${p})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const todayIdx = params.length + 1;
    const [rows, total] = await Promise.all([
      query<any>(
        `SELECT f.id, f.slug, f.name, f.name_local, f.category, f.status, f.last_verified_at, f.institution_id,
                i.name AS institution_name, i.slug AS institution_slug, i.type AS institution_type,
                d.name AS district_name, d.slug AS district_slug,
                (SELECT count(*)::int FROM festival_editions fe WHERE fe.festival_id = f.id) AS edition_count,
                (SELECT min(fe.start_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= $${todayIdx}) AS next_start,
                (SELECT min(fe.end_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= $${todayIdx}) AS next_end,
                (SELECT max(fe.start_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date < $${todayIdx}) AS last_start,
                (SELECT fp.thumb_key FROM festival_photos fp WHERE fp.festival_id = f.id ORDER BY created_at ASC LIMIT 1) AS thumb_key
         FROM festivals f JOIN institutions i ON i.id = f.institution_id JOIN districts d ON d.id = i.district_id
         ${whereSql}
         ORDER BY (f.updated_at) DESC, f.name LIMIT ${limit} OFFSET ${offset}`,
        [...params, today],
      ),
      one<any>(`SELECT count(*)::int AS n FROM festivals f JOIN institutions i ON i.id = f.institution_id JOIN districts d ON d.id = i.district_id ${whereSql}`, params),
    ]);
    return {
      total: total?.n ?? 0, limit, offset,
      items: rows.map((r: any) => ({
        id: r.id, slug: r.slug, name: r.name, name_local: r.name_local, category: r.category, status: r.status,
        last_verified_at: r.last_verified_at, institution: { id: r.institution_id, name: r.institution_name, slug: r.institution_slug, type: r.institution_type },
        district: { name: r.district_name, slug: r.district_slug },
        edition_count: r.edition_count, next_start: r.next_start ?? null, next_end: r.next_end ?? null, last_start: r.last_start ?? null,
        thumb: r.thumb_key ? publicMediaUrl(r.thumb_key) : null,
      })),
    };
  });

  // ---- Create ----
  fastify.post('/festivals', async (req, reply) => {
    const ctx = req.adminCtx!;
    const parsed = festivalCreateSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the festival details.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data;
    const inst = await one<any>(`SELECT id, name FROM institutions WHERE id = $1`, [p.institution_id]);
    if (!inst) throw new HttpError(422, 'Institution not found.', 'validation_error', { institution_id: 'Choose an institution' });
    const root = cleanLine(`${p.name} ${inst.name}`, 80).toLowerCase().replace(/[^a-z0-9\u0d00-\u0d7f]+/g, '-').replace(/^-+|-+$/g, '') || 'festival';
    let slug = root;
    for (let i = 2; await one(`SELECT 1 FROM festivals WHERE slug = $1`, [slug]); i++) slug = `${root}-${i}`;
    const row = await one<any>(
      `INSERT INTO festivals (institution_id, slug, name, name_local, category, description, main_day_rule, programmes, status, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, now()) RETURNING id, slug`,
      [p.institution_id, slug, cleanLine(p.name, 140), cleanLine(p.name_local ?? '', 160) || null, p.category, cleanText(p.description ?? '', 6000) || null, cleanLine(p.main_day_rule ?? '', 240) || null, JSON.stringify(normProgrammes(p.programmes)), p.status ?? 'published'],
    );
    await writeAudit(req, ctx.admin.id, 'festival.created', 'festival', row.id, { name: p.name, institution: inst.name });
    reply.code(201);
    return { id: row.id, slug: row.slug };
  });

  // ---- Detail ----
  fastify.get('/festivals/:id', async (req) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Festival not found.', 'not_found');
    const f = await one<any>(
      `SELECT f.*, i.name AS institution_name, i.slug AS institution_slug, i.type AS institution_type, d.name AS district_name
       FROM festivals f JOIN institutions i ON i.id = f.institution_id JOIN districts d ON d.id = i.district_id WHERE f.id = $1`, [id]);
    if (!f) throw new HttpError(404, 'Festival not found.', 'not_found');
    const [editions, photos, otherInstitutions] = await Promise.all([
      query<any>(`SELECT * FROM festival_editions WHERE festival_id = $1 ORDER BY start_date DESC`, [id]),
      query<any>(`SELECT * FROM festival_photos WHERE festival_id = $1 ORDER BY created_at ASC`, [id]),
      query<any>(`SELECT id, name, type FROM institutions WHERE status <> 'archived' ORDER BY name LIMIT 200`),
    ]);
    return {
      festival: {
        id: f.id, slug: f.slug, name: f.name, name_local: f.name_local, category: f.category, description: f.description,
        main_day_rule: f.main_day_rule, programmes: f.programmes ?? [], status: f.status, last_verified_at: f.last_verified_at,
        institution: { id: f.institution_id, name: f.institution_name, slug: f.institution_slug, type: f.institution_type },
        district_name: f.district_name, created_at: f.created_at, updated_at: f.updated_at,
      },
      editions: editions.map((e: any) => ({ ...e, start_date: isoDate(e.start_date), end_date: isoDate(e.end_date), main_day: isoDate(e.main_day) })),
      photos: photos.map((p: any) => ({ ...photoJson(p), edition_id: p.edition_id, status: p.status, created_at: p.created_at })),
      institutions: otherInstitutions,
    };
  });

  // ---- Update ----
  fastify.patch('/festivals/:id', async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Festival not found.', 'not_found');
    const parsed = festivalUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the festival details.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data as Record<string, any>;
    const sets: string[] = [];
    const params: unknown[] = [id];
    const set = (c: string, v: unknown) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (p.name !== undefined) set('name', cleanLine(p.name, 140));
    if (p.name_local !== undefined) set('name_local', cleanLine(p.name_local ?? '', 160) || null);
    if (p.category !== undefined) set('category', p.category);
    if (p.description !== undefined) set('description', cleanText(p.description ?? '', 6000) || null);
    if (p.main_day_rule !== undefined) set('main_day_rule', cleanLine(p.main_day_rule ?? '', 240) || null);
    if (p.programmes !== undefined) set('programmes', JSON.stringify(normProgrammes(p.programmes)));
    if (p.status !== undefined) set('status', p.status);
    if (p.verified) sets.push(`last_verified_at = now()`);
    if (!sets.length) return { ok: true, unchanged: true };
    const row = await one<any>(`UPDATE festivals SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING id, name`, params);
    if (!row) throw new HttpError(404, 'Festival not found.', 'not_found');
    if (p.name && row) {
      // keep the readable slug in sync only when the festival has never been published under old links? Keep slug stable.
    }
    await writeAudit(req, ctx.admin.id, 'festival.updated', 'festival', id, { fields: Object.keys(p) });
    return { ok: true };
  });

  fastify.delete('/festivals/:id', async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Festival not found.', 'not_found');
    const row = await one<any>(`UPDATE festivals SET status = 'archived', updated_at = now() WHERE id = $1 RETURNING id, name`, [id]);
    if (!row) throw new HttpError(404, 'Festival not found.', 'not_found');
    await writeAudit(req, ctx.admin.id, 'festival.archived', 'festival', id, { name: row.name });
    return { ok: true };
  });

  // ---- Editions ----
  fastify.post('/festivals/:id/editions', async (req, reply) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Festival not found.', 'not_found');
    const parsed = editionSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the edition dates.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data;
    const mainDay = p.main_day ? p.main_day : null;
    const dateErr = checkEditionDates(p.start_date, p.end_date, mainDay);
    if (dateErr) throw new HttpError(422, dateErr, 'validation_error', { _form: dateErr });
    if (Number(p.start_date.slice(0, 4)) !== p.year) throw new HttpError(422, 'Year must match the start date.', 'validation_error', { year: 'Year must match the start date' });
    const exists = await one<any>(`SELECT id FROM festival_editions WHERE festival_id = $1 AND year = $2`, [id, p.year]);
    if (exists) throw new HttpError(409, `A ${p.year} edition already exists for this festival. Edit it instead.`, 'conflict');
    const sourceUrl = p.source_url ? safeHttpUrl(p.source_url) : null;
    const row = await one<any>(
      `INSERT INTO festival_editions (festival_id, year, start_date, end_date, main_day, programmes, notes, source, source_url, last_verified_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, now()) RETURNING *`,
      [id, p.year, p.start_date, p.end_date, mainDay, JSON.stringify(normProgrammes(p.programmes)), cleanText(p.notes ?? '', 1500) || null, cleanLine(p.source ?? '', 200) || null, sourceUrl],
    );
    await query(`UPDATE festivals SET last_verified_at = now(), updated_at = now() WHERE id = $1`, [id]);
    await writeAudit(req, ctx.admin.id, 'edition.created', 'festival_edition', row.id, { festival_id: id, year: p.year });
    reply.code(201);
    return { ok: true, edition: { ...row, start_date: isoDate(row.start_date), end_date: isoDate(row.end_date), main_day: isoDate(row.main_day) } };
  });

  fastify.patch('/editions/:editionId', async (req) => {
    const ctx = req.adminCtx!;
    const { editionId } = req.params as { editionId: string };
    if (!UUID_RE.test(editionId)) throw new HttpError(404, 'Edition not found.', 'not_found');
    const cur = await one<any>(`SELECT * FROM festival_editions WHERE id = $1`, [editionId]);
    if (!cur) throw new HttpError(404, 'Edition not found.', 'not_found');
    const parsed = editionSchema.partial().safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the edition dates.', 'validation_error', Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.') || '_form', i.message])));
    const p = parsed.data as Record<string, any>;
    const start = p.start_date ?? isoDate(cur.start_date)!;
    const end = p.end_date ?? isoDate(cur.end_date)!;
    const mainDay = p.main_day !== undefined ? (p.main_day ? p.main_day : null) : isoDate(cur.main_day);
    const year = p.year ?? (p.start_date ? Number(start.slice(0, 4)) : cur.year);
    const dateErr = checkEditionDates(start, end, mainDay);
    if (dateErr) throw new HttpError(422, dateErr, 'validation_error', { _form: dateErr });
    if (Number(start.slice(0, 4)) !== year) throw new HttpError(422, 'Year must match the start date.', 'validation_error', { year: 'Year must match the start date' });
    const clash = await one<any>(`SELECT id FROM festival_editions WHERE festival_id = $1 AND year = $2 AND id <> $3`, [cur.festival_id, year, editionId]);
    if (clash) throw new HttpError(409, `Another ${year} edition already exists for this festival.`, 'conflict');
    await query(
      `UPDATE festival_editions SET year = $2, start_date = $3, end_date = $4, main_day = $5,
         programmes = CASE WHEN $6::jsonb IS NULL THEN programmes ELSE $6::jsonb END,
         notes = CASE WHEN $7 THEN $8 ELSE notes END,
         source = CASE WHEN $9 THEN $10 ELSE source END,
         source_url = CASE WHEN $11 THEN $12 ELSE source_url END,
         last_verified_at = now(), updated_at = now() WHERE id = $1`,
      [editionId, year, start, end, mainDay,
       p.programmes !== undefined ? JSON.stringify(normProgrammes(p.programmes)) : null,
       p.notes !== undefined, cleanText(p.notes ?? '', 1500) || null,
       p.source !== undefined, cleanLine(p.source ?? '', 200) || null,
       p.source_url !== undefined, p.source_url ? safeHttpUrl(p.source_url) : null],
    );
    await query(`UPDATE festivals SET last_verified_at = now(), updated_at = now() WHERE id = $1`, [cur.festival_id]);
    await writeAudit(req, ctx.admin.id, 'edition.updated', 'festival_edition', editionId, { festival_id: cur.festival_id, year });
    return { ok: true };
  });

  fastify.delete('/editions/:editionId', async (req) => {
    const ctx = req.adminCtx!;
    const { editionId } = req.params as { editionId: string };
    if (!UUID_RE.test(editionId)) throw new HttpError(404, 'Edition not found.', 'not_found');
    const row = await one<any>(`DELETE FROM festival_editions WHERE id = $1 RETURNING festival_id, year`, [editionId]);
    if (!row) throw new HttpError(404, 'Edition not found.', 'not_found');
    await writeAudit(req, ctx.admin.id, 'edition.deleted', 'festival_edition', editionId, { festival_id: row.festival_id, year: row.year });
    return { ok: true };
  });

  // ---- Photos ----
  fastify.post('/festivals/:id/photos', async (req, reply) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Festival not found.', 'not_found');
    const fest = await one<any>(`SELECT id FROM festivals WHERE id = $1`, [id]);
    if (!fest) throw new HttpError(404, 'Festival not found.', 'not_found');
    const { fields, files } = await readMultipart(req);
    if (!files.length) throw new HttpError(422, 'Choose at least one image to upload.', 'validation_error');
    const caption = cleanLine(fields.caption ?? '', 200) || null;
    const attribution = cleanLine(fields.attribution ?? '', 200) || 'ULSAVAM KERALA';
    const license = cleanLine(fields.license ?? '', 80) || null;
    const sourceUrl = fields.source_url ? safeHttpUrl(fields.source_url) : null;
    if (fields.source_url && !sourceUrl) throw new HttpError(422, 'Source link must be a valid http(s) URL.', 'validation_error');
    let editionId: string | null = null;
    if (fields.edition_id && UUID_RE.test(fields.edition_id)) {
      const ed = await one<any>(`SELECT id FROM festival_editions WHERE id = $1 AND festival_id = $2`, [fields.edition_id, id]);
      if (!ed) throw new HttpError(422, 'The chosen edition does not belong to this festival.', 'validation_error');
      editionId = ed.id;
    }
    const created: any[] = [];
    for (const f of files) {
      if (!ALLOWED_MIME.includes(f.mimetype)) throw new HttpError(400, 'Photos must be JPEG, PNG or WebP images.', 'invalid_image_type');
      if (f.buffer.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
      const img = await processImage(f.buffer);
      const keys = await storePublicImage(img, { kind: 'festival', id });
      const row = await one<any>(
        `INSERT INTO festival_photos (festival_id, edition_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [id, editionId, keys.storageKey, keys.thumbKey, keys.mediumKey, img.width, img.height, caption, attribution, license, sourceUrl],
      );
      created.push(row);
    }
    await writeAudit(req, ctx.admin.id, 'festival.photos_uploaded', 'festival', id, { count: created.length });
    reply.code(201);
    return { ok: true, photos: created.map((r) => ({ ...photoJson(r), edition_id: r.edition_id, status: r.status, created_at: r.created_at })) };
  });

  fastify.patch('/festival-photos/:photoId', async (req) => {
    const ctx = req.adminCtx!;
    const { photoId } = req.params as { photoId: string };
    if (!UUID_RE.test(photoId)) throw new HttpError(404, 'Photo not found.', 'not_found');
    const parsed = z.object({
      caption: z.string().max(200).nullable().optional(),
      attribution: z.string().max(200).optional(),
      license: z.string().max(80).nullable().optional(),
      status: z.enum(['published', 'hidden']).optional(),
      edition_id: z.string().uuid().nullable().optional(),
    }).safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(422, 'Check the photo details.', 'validation_error');
    const p = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [photoId];
    const set = (c: string, v: unknown) => { params.push(v); sets.push(`${c} = $${params.length}`); };
    if (p.caption !== undefined) set('caption', cleanLine(p.caption ?? '', 200) || null);
    if (p.attribution !== undefined) set('attribution', cleanLine(p.attribution, 200) || 'ULSAVAM KERALA');
    if (p.license !== undefined) set('license', cleanLine(p.license ?? '', 80) || null);
    if (p.status !== undefined) set('status', p.status);
    if (p.edition_id !== undefined) set('edition_id', p.edition_id);
    if (sets.length) {
      const row = await one<any>(`UPDATE festival_photos SET ${sets.join(', ')} WHERE id = $1 RETURNING id`, params);
      if (!row) throw new HttpError(404, 'Photo not found.', 'not_found');
    }
    await writeAudit(req, ctx.admin.id, 'festival.photo_updated', 'festival_photo', photoId, { fields: Object.keys(p) });
    return { ok: true };
  });

  fastify.delete('/festival-photos/:photoId', async (req) => {
    const ctx = req.adminCtx!;
    const { photoId } = req.params as { photoId: string };
    if (!UUID_RE.test(photoId)) throw new HttpError(404, 'Photo not found.', 'not_found');
    const photo = await one<any>(`DELETE FROM festival_photos WHERE id = $1 RETURNING *`, [photoId]);
    if (!photo) throw new HttpError(404, 'Photo not found.', 'not_found');
    await deleteKeys([photo.storage_key, photo.medium_key, photo.thumb_key]);
    await writeAudit(req, ctx.admin.id, 'festival.photo_deleted', 'festival_photo', photoId, { festival_id: photo.festival_id });
    return { ok: true };
  });
};
