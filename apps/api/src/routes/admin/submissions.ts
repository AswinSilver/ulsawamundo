import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { one, query } from '../../db.js';
import { HttpError, clampInt } from '../../lib/core.js';
import { findInstitutionDuplicates, findFestivalDuplicates } from '../../lib/duplicates.js';
import { getObjectBuffer, publicMediaUrl } from '../../lib/storage.js';
import { reviewSubmission } from '../../lib/moderation.js';
import { writeAudit } from '../../lib/admin-auth.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ACTIONS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'];
void ACTIONS;

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject', 'needs_info']),
  note: z.string().max(1000).optional().or(z.literal('')),
  photos: z.array(z.object({ id: z.string().uuid(), action: z.enum(['approve', 'reject']) })).max(12).optional(),
  merge_into_institution_id: z.string().uuid().optional(),
  overrides: z.record(z.string(), z.any()).optional(),
});

const KIND_LABEL: Record<string, string> = {
  institution: 'New institution',
  festival: 'New festival',
  festival_update: 'Festival date update',
  correction: 'Correction',
};

function photoAdminJson(row: any, submissionId: string) {
  return {
    id: row.id,
    original_name: row.original_name,
    mime: row.mime,
    size_bytes: row.size_bytes,
    width: row.width,
    height: row.height,
    status: row.status,
    created_at: row.created_at,
    thumb: `/api/admin/submissions/${submissionId}/photos/${row.id}/thumb`,
    medium: `/api/admin/submissions/${submissionId}/photos/${row.id}/medium`,
    full: `/api/admin/submissions/${submissionId}/photos/${row.id}/full`,
  };
}

export const adminSubmissionRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/submissions', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const status = ['pending', 'approved', 'rejected', 'needs_info', 'all'].includes(q.status ?? '') ? q.status! : 'pending';
    const limit = clampInt(q.limit, 25, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 100000);
    const params: unknown[] = [];
    const where: string[] = [];
    if (status !== 'all') {
      params.push(status === 'pending' ? ['pending', 'needs_info'] : [status]);
      where.push(`s.status = ANY($${params.length}::text[])`);
    }
    if (q.kind && KIND_LABEL[q.kind]) {
      params.push(q.kind);
      where.push(`s.kind = $${params.length}`);
    }
    if (q.flagged === 'true') where.push(`s.duplicate_score >= 0.62`);
    if (q.q) {
      params.push(`%${q.q.slice(0, 80)}%`);
      const p = `$${params.length}`;
      where.push(`(COALESCE(s.payload->>'name', '') ILIKE ${p} OR COALESCE(s.payload->>'festival_name', '') ILIKE ${p} OR COALESCE(s.payload->>'target_label', '') ILIKE ${p} OR COALESCE(s.payload->>'institution_name', '') ILIKE ${p} OR s.reference_code ILIKE ${p})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [items, totals] = await Promise.all([
      query<any>(
        `SELECT s.id, s.reference_code, s.kind, s.status, s.payload, s.submitter_name, s.submitter_contact,
                s.duplicate_score, s.review_note, s.created_at, s.reviewed_at,
                (SELECT count(*)::int FROM submission_photos sp WHERE sp.submission_id = s.id) AS photo_count,
                (SELECT sp.id FROM submission_photos sp WHERE sp.submission_id = s.id ORDER BY sp.created_at ASC LIMIT 1) AS cover_photo_id,
                ri.slug AS result_institution_slug, ri.name AS result_institution_name,
                rf.slug AS result_festival_slug, rf.name AS result_festival_name
         FROM community_submissions s
         LEFT JOIN institutions ri ON ri.id = s.result_institution_id
         LEFT JOIN festivals rf ON rf.id = s.result_festival_id
         ${whereSql}
         ORDER BY (s.status = 'pending') DESC, (s.status = 'needs_info') DESC, s.created_at DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params,
      ),
      one<any>(`SELECT count(*)::int AS n FROM community_submissions s ${whereSql}`, params),
    ]);
    const counts = await query<any>(`SELECT status, count(*)::int AS n FROM community_submissions GROUP BY status`);
    return {
      total: totals?.n ?? 0,
      limit,
      offset,
      counts: Object.fromEntries(counts.map((c: any) => [c.status, c.n])),
      items: items.map((r: any) => ({
        id: r.id,
        reference_code: r.reference_code,
        kind: r.kind,
        kind_label: KIND_LABEL[r.kind] ?? r.kind,
        status: r.status,
        title: r.payload?.name ?? r.payload?.festival_name ?? r.payload?.target_label ?? 'Contribution',
        subtitle: r.payload?.institution_name ?? r.payload?.district_name ?? (r.payload?.target_type ? `${r.payload.target_type} correction` : ''),
        summary: summaryFor(r.kind, r.payload),
        submitter_name: r.submitter_name,
        duplicate_score: r.duplicate_score === null ? null : Number(r.duplicate_score),
        photo_count: r.photo_count,
        cover_url: r.cover_photo_id ? `/api/admin/submissions/${r.id}/photos/${r.cover_photo_id}/thumb` : null,
        created_at: r.created_at,
        reviewed_at: r.reviewed_at,
        review_note: r.review_note,
        result: r.result_festival_slug
          ? { type: 'festival', festival_slug: r.result_festival_slug, festival_name: r.result_festival_name, institution_slug: r.result_institution_slug, institution_name: r.result_institution_name }
          : r.result_institution_slug
            ? { type: 'institution', institution_slug: r.result_institution_slug, institution_name: r.result_institution_name }
            : null,
      })),
    };
  });

  fastify.get('/submissions/:id', async (req) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Submission not found.', 'not_found');
    const sub = await one<any>(`SELECT * FROM community_submissions WHERE id = $1`, [id]);
    if (!sub) throw new HttpError(404, 'Submission not found.', 'not_found');
    const photos = await query<any>(`SELECT * FROM submission_photos WHERE submission_id = $1 ORDER BY created_at ASC`, [id]);
    const p = sub.payload ?? {};

    // Live duplicate lookup against published/hidden data
    let duplicateMatches: any[] = [];
    try {
      if (sub.kind === 'institution') {
        const d = await findInstitutionDuplicates(String(p.name ?? ''), Number(p.latitude), Number(p.longitude));
        duplicateMatches = d.matches;
      } else if (sub.kind === 'festival') {
        const inst = p.institution_id ? await one<any>(`SELECT id, name FROM institutions WHERE id = $1`, [p.institution_id]) : null;
        if (inst) {
          const d = await findFestivalDuplicates(String(p.name ?? ''), inst.id, inst.name);
          duplicateMatches = d.matches;
        } else if (p.place?.name) {
          const d = await findFestivalDuplicates(String(p.name ?? ''), null, String(p.place.name));
          const iDup = await findInstitutionDuplicates(String(p.place.name), Number(p.place.latitude), Number(p.place.longitude));
          duplicateMatches = [...d.matches, ...iDup.matches].sort((a, b) => b.score - a.score).slice(0, 5);
        }
      }
    } catch { /* duplicate lookup is advisory */ }

    // Current state of the target being corrected / updated
    let current: any = null;
    let pendingSameTarget = 0;
    if (sub.kind === 'festival_update') {
      current = {
        festival: await one<any>(`SELECT f.id, f.slug, f.name, f.category, f.description, f.main_day_rule, f.status, i.name AS institution_name, i.slug AS institution_slug
                                   FROM festivals f JOIN institutions i ON i.id = f.institution_id WHERE f.id = $1`, [p.festival_id]),
        edition: await one<any>(`SELECT * FROM festival_editions WHERE festival_id = $1 AND year = $2`, [p.festival_id, Number(p.year)]),
      };
      pendingSameTarget = (await one<any>(
        `SELECT count(*)::int AS n FROM community_submissions WHERE id <> $1 AND kind = 'festival_update' AND status IN ('pending','needs_info')
           AND payload->>'festival_id' = $2 AND payload->>'year' = $3`, [id, String(p.festival_id), String(p.year)],
      ))?.n ?? 0;
      const inst = current.festival ? await one<any>(
        `SELECT d.name AS district_name, t.name AS taluk_name FROM festivals f JOIN institutions i ON i.id = f.institution_id
           JOIN districts d ON d.id = i.district_id LEFT JOIN taluks t ON t.id = i.taluk_id WHERE f.id = $1`, [p.festival_id],
      ) : null;
      if (current.festival && inst) Object.assign(current.festival, inst);
    } else if (sub.kind === 'correction') {
      if (p.target_type === 'institution') {
        current = await one<any>(`SELECT i.id, i.slug, i.name, i.name_local, i.denomination, i.address, i.description, i.history, i.website, i.phone,
                                          ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude, d.name AS district_name
                                   FROM institutions i JOIN districts d ON d.id = i.district_id WHERE i.id = $1`, [p.target_id]);
      } else if (p.target_type === 'festival') {
        current = await one<any>(`SELECT id, slug, name, name_local, category, description, main_day_rule FROM festivals WHERE id = $1`, [p.target_id]);
      } else {
        current = await one<any>(`SELECT fe.id, fe.year, fe.start_date, fe.end_date, fe.main_day, fe.notes, f.name AS festival_name, f.slug AS festival_slug
                                   FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id WHERE fe.id = $1`, [p.target_id]);
      }
      pendingSameTarget = (await one<any>(
        `SELECT count(*)::int AS n FROM community_submissions WHERE id <> $1 AND kind = 'correction' AND status IN ('pending','needs_info')
           AND payload->>'target_type' = $2 AND payload->>'target_id' = $3`, [id, String(p.target_type), String(p.target_id)],
      ))?.n ?? 0;
    } else if (sub.kind === 'festival') {
      const inst = p.institution_id
        ? await one<any>(`SELECT id, slug, name, type, district_id FROM institutions WHERE id = $1`, [p.institution_id])
        : null;
      current = { institution: inst, place: p.place ?? null };
    } else if (sub.kind === 'institution') {
      const named = await one<any>(`SELECT id, slug, name FROM institutions WHERE lower(name) = lower($1) LIMIT 1`, [String(p.name ?? '')]);
      current = { same_name_institution: named };
    }

    return {
      submission: {
        ...sub,
        duplicate_score: sub.duplicate_score === null ? null : Number(sub.duplicate_score),
        kind_label: KIND_LABEL[sub.kind] ?? sub.kind,
      },
      photos: photos.map((ph: any) => photoAdminJson(ph, sub.id)),
      duplicate_matches: duplicateMatches,
      current,
      pending_same_target: pendingSameTarget,
    };
  });

  // Admin-only preview of staged (not yet public) photos
  fastify.get('/submissions/:id/photos/:photoId/:variant', async (req, reply) => {
    const { id, photoId, variant } = req.params as { id: string; photoId: string; variant: string };
    if (!UUID_RE.test(id) || !UUID_RE.test(photoId) || !['thumb', 'medium', 'full'].includes(variant)) {
      throw new HttpError(404, 'Photo not found.', 'not_found');
    }
    const photo = await one<any>(`SELECT * FROM submission_photos WHERE id = $1 AND submission_id = $2`, [photoId, id]);
    if (!photo) throw new HttpError(404, 'Photo not found.', 'not_found');
    // Approved & promoted photo → read from its public location if staging is already cleaned up.
    let key = variant === 'thumb' ? photo.thumb_key : variant === 'medium' ? photo.medium_key : photo.staging_key;
    let obj = await getObjectBuffer(key);
    if (!obj && photo.status === 'approved') {
      // The staged copy was removed on promotion; look up the published copy via the submission result.
      const sub = await one<any>(`SELECT kind, result_institution_id, result_festival_id FROM community_submissions WHERE id = $1`, [id]);
      if (sub) {
        const row = sub.kind === 'festival' || sub.result_festival_id
          ? await one<any>(`SELECT storage_key, medium_key, thumb_key FROM festival_photos WHERE festival_id = ANY($1::uuid[]) OR edition_id IN (SELECT id FROM festival_editions WHERE festival_id = $2) ORDER BY created_at DESC LIMIT 1`, [[sub.result_festival_id].filter(Boolean), sub.result_festival_id])
          : await one<any>(`SELECT storage_key, medium_key, thumb_key FROM institution_photos WHERE institution_id = $1 ORDER BY created_at DESC LIMIT 1`, [sub.result_institution_id]);
        if (row) {
          key = variant === 'thumb' ? row.thumb_key : variant === 'medium' ? row.medium_key : row.storage_key;
          obj = await getObjectBuffer(key);
        }
      }
    }
    if (!obj) throw new HttpError(404, 'Photo file is no longer available.', 'not_found');
    reply.header('Cache-Control', 'private, no-store').header('X-Content-Type-Options', 'nosniff').type(obj.contentType);
    return reply.send(obj.body);
  });

  fastify.post('/submissions/:id/review', async (req, reply) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Submission not found.', 'not_found');
    const parsed = reviewSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new HttpError(422, 'Check the review details.', 'validation_error', { _form: parsed.error.issues[0]?.message ?? 'Invalid request' });
    }
    const input = parsed.data;
    let result;
    try {
      result = await reviewSubmission(id, ctx.admin.id, input);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const pgErr = err as { code?: string; constraint?: string };
      if (pgErr.code === '23505' || pgErr.code === '23514' || pgErr.code === '23503') {
        throw new HttpError(422, 'The submission conflicts with existing data and could not be applied. Check the details and try again.', 'conflict');
      }
      throw err;
    }
    await writeAudit(req, ctx.admin.id, `submission.${input.action}`, 'community_submission', id, {
      reference_code: (await one<any>(`SELECT reference_code FROM community_submissions WHERE id = $1`, [id]))?.reference_code,
      result: result.result ?? null,
      photos_published: result.photos_published ?? 0,
      has_note: Boolean(input.note),
      merged: Boolean(input.merge_into_institution_id),
      overrides: input.overrides ? Object.keys(input.overrides) : [],
    });
    reply.header('Cache-Control', 'no-store');
    return { ok: true, ...result };
  });

  // Signed-in admin preview of a public photo by storage key (for S3 driver, where /media isn't local).
  fastify.get('/media', async (req, reply) => {
    const key = String((req.query as { key?: string }).key ?? '').replace(/^\/+/, '');
    const safeKey = key.length > 0 && key.length <= 300 && !key.includes('..') && !key.includes('\\') && !key.startsWith('staging/') && /^[A-Za-z0-9._/-]+$/.test(key);
    if (!safeKey) throw new HttpError(400, 'Invalid media key', 'bad_request');
    const obj = await getObjectBuffer(key);
    if (!obj) throw new HttpError(404, 'Media not found', 'not_found');
    reply.header('Cache-Control', 'private, max-age=60').type(obj.contentType);
    return reply.send(obj.body);
  });

  void publicMediaUrl;
};

function summaryFor(kind: string, p: any): string {
  if (!p) return '';
  if (kind === 'institution') return `${p.type === 'church' ? 'Church' : 'Temple'}: ${p.taluk_name ? p.taluk_name + ', ' : ''}${p.district_name ?? ''}`;
  if (kind === 'festival') return `${p.category}: ${p.institution_name ?? p.place?.name ?? ''}, ${p.start_date} → ${p.end_date}`;
  if (kind === 'festival_update') return `${p.festival_name ?? ''} ${p.year ?? ''}: ${p.start_date} → ${p.end_date}`;
  if (kind === 'correction') return `${p.target_label ?? ''}: ${Object.keys(p.changes ?? {}).join(', ')}`;
  return '';
}
