import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { pool, query, one, withTransaction } from '../../db.js';
import { HttpError, cleanLine, cleanText, hashIp, normalizePhone, randomToken, referenceCode, safeHttpUrl, todayISO } from '../../lib/core.js';
import {
  institutionSubmissionSchema,
  festivalSubmissionSchema,
  festivalUpdateSchema,
  correctionSubmissionSchema,
  CATEGORIES,
  CATEGORY_LABELS,
  INSTITUTION_TYPES,
  CORRECTION_FIELDS,
} from '../../lib/schemas.js';
import { findInstitutionDuplicates, findFestivalDuplicates, type DuplicateResult } from '../../lib/duplicates.js';
import { MAX_FILES_PER_SUBMISSION, MAX_UPLOAD_BYTES, ALLOWED_MIME, processImage, storeStagedImage, deletePrefix } from '../../lib/storage.js';

const SUBMISSION_KINDS = ['institution', 'festival', 'festival_update', 'correction'] as const;

interface UploadedFile {
  buffer: Buffer;
  filename: string;
  mimetype: string;
}

function zodDetails(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function parsePayload<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new HttpError(422, 'Please check the highlighted fields.', 'validation_error', zodDetails(result.error));
  }
  return result.data;
}

function validateCorrectionChanges(targetType: 'institution' | 'festival' | 'edition', changes: Record<string, string | number>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const [key, raw] of Object.entries(changes)) {
    if (key === 'latitude' || key === 'longitude') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      const ok = key === 'latitude' ? n >= 8 && n <= 13 : n >= 74.5 && n <= 77.8;
      if (!Number.isFinite(n) || !ok) throw new HttpError(422, `Invalid ${key}`, 'validation_error', { [`changes.${key}`]: `Invalid ${key}` });
      out[key] = n;
    } else if (key === 'start_date' || key === 'end_date' || key === 'main_day') {
      const v = String(raw);
      if (key === 'main_day' && v === '') { out[key] = ''; continue; }
      if (!dateRe.test(v) || Number.isNaN(new Date(v + 'T00:00:00Z').getTime())) {
        throw new HttpError(422, `Invalid date for ${key}`, 'validation_error', { [`changes.${key}`]: 'Use YYYY-MM-DD' });
      }
      out[key] = v;
    } else if (key === 'website') {
      const v = String(raw).trim();
      if (v === '') { out[key] = ''; continue; }
      const url = safeHttpUrl(v);
      if (!url) throw new HttpError(422, 'Website must be a valid http(s) link', 'validation_error', { 'changes.website': 'Enter a valid http(s) URL' });
      out[key] = url;
    } else if (key === 'phone') {
      const v = String(raw).trim();
      if (v === '') { out[key] = ''; continue; }
      const ph = normalizePhone(v);
      if (!ph) throw new HttpError(422, 'Invalid phone number', 'validation_error', { 'changes.phone': 'Enter a valid phone number' });
      out[key] = ph;
    } else if (key === 'description' || key === 'history') {
      out[key] = cleanText(raw, 3000);
    } else if (key === 'category') {
      if (!(CATEGORIES as readonly string[]).includes(String(raw))) throw new HttpError(422, 'Unknown category', 'validation_error', { 'changes.category': 'Unknown category' });
      out[key] = String(raw);
    } else if (key === 'notes') {
      out[key] = cleanText(raw, 1000);
    } else if (key === 'address') {
      out[key] = cleanLine(raw, 300);
    } else {
      out[key] = cleanLine(raw, 200);
    }
    if (targetType === 'edition' && (key === 'start_date' || key === 'end_date' || key === 'main_day') && out[key]) {
      // range checks done later against existing edition
    }
  }
  return out;
}

export const submissionRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/meta', async (_req, reply) => {
    reply.header('Cache-Control', 'public, max-age=300');
    return {
      categories: CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] })),
      institution_types: INSTITUTION_TYPES.map((value) => ({ value, label: value === 'temple' ? 'Temple' : 'Church' })),
      correction_fields: CORRECTION_FIELDS,
      limits: { max_photos: MAX_FILES_PER_SUBMISSION, max_photo_bytes: MAX_UPLOAD_BYTES, photo_types: ALLOWED_MIME },
    };
  });

  fastify.post('/submissions', {
    config: { rateLimit: { max: 20, timeWindow: '10 minutes' } },
    handler: async (req: FastifyRequest, reply) => {
      if (!req.isMultipart()) throw new HttpError(415, 'Submissions must be sent as multipart/form-data.', 'unsupported_media_type');
      const fields: Record<string, string> = {};
      const files: UploadedFile[] = [];
      let tooManyFiles = false;
      let badField = false;

      try {
        const parts = req.parts();
        for await (const part of parts) {
          if (part.type === 'file') {
            if (part.fieldname !== 'photos') {
              part.file.resume();
              continue;
            }
            if (files.length >= MAX_FILES_PER_SUBMISSION) {
              tooManyFiles = true;
              part.file.resume();
              continue;
            }
            const buffer = await part.toBuffer();
            if (part.file.truncated) throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
            files.push({ buffer, filename: part.filename || 'photo', mimetype: part.mimetype });
          } else {
            if (part.fieldname.length > 40) { badField = true; continue; }
            if (typeof part.value === 'string') fields[part.fieldname] = part.value;
            if (Object.keys(fields).length > 40) badField = true;
          }
        }
      } catch (err: any) {
        if (err instanceof HttpError) throw err;
        if (err?.code === 'FST_REQ_FILE_TOO_LARGE' || err?.statusCode === 413) {
          throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
        }
        throw new HttpError(400, 'The submission could not be read. Please try again.', 'bad_multipart');
      }
      if (tooManyFiles) throw new HttpError(400, 'Please upload only one photo.', 'too_many_files');
      if (badField) throw new HttpError(400, 'Too many fields in the submission.', 'bad_request');

      const kind = fields.kind as (typeof SUBMISSION_KINDS)[number];
      if (!SUBMISSION_KINDS.includes(kind)) throw new HttpError(400, 'Unknown submission type.', 'invalid_kind');

      // --- anti-abuse: route rate limit plus a per-IP submission cap in the database ---
      const ipHash = hashIp(req.ip);
      if (ipHash) {
        const recent = await one<{ n: number }>(
          `SELECT count(*)::int AS n FROM community_submissions WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'`,
          [ipHash],
        );
        if ((recent?.n ?? 0) >= 10) {
          throw new HttpError(429, 'You have sent several submissions in the last hour. Please wait a while before sending more.', 'rate_limited');
        }
      }

      let rawPayload: unknown;
      try {
        rawPayload = JSON.parse(fields.payload ?? '');
      } catch {
        throw new HttpError(422, 'Submission data is missing or malformed.', 'validation_error', { _form: 'Malformed payload' });
      }

      const today = todayISO();
      let sanitized: Record<string, unknown> = {};
      let submitterName: string | null = null;
      let submitterContact: string | null = null;
      let sourceNote: string | null = null;
      let duplicate: DuplicateResult = { score: 0, flagged: false, matches: [] };
      let extraPhotoPolicy: 'allow' | 'ignore' = 'allow';

      // ---------------------------------------------------------------------
      // Kind-specific validation & duplicate detection
      // ---------------------------------------------------------------------
      if (kind === 'institution') {
        // Photos are shown for festivals only; any file sent with a new-place submission is ignored.
        extraPhotoPolicy = 'ignore';
        const p = parsePayload(institutionSubmissionSchema, rawPayload);
        const website = p.website ? safeHttpUrl(p.website) : null;
        if (p.website && !website) throw new HttpError(422, 'Website must be a valid http(s) link.', 'validation_error', { website: 'Enter a valid http(s) address (https://…)' });
        const phone = p.phone ? normalizePhone(p.phone) : null;
        if (p.phone && !phone) throw new HttpError(422, 'Phone number looks invalid.', 'validation_error', { phone: 'Enter a valid phone number' });

        // Verify the pin against the real district/taluk polygons
        const district = await one<any>(
          `SELECT id, name, slug, ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) AS inside,
                  ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 1500) AS near_boundary
           FROM districts WHERE id = $3`,
          [p.latitude, p.longitude, p.district_id],
        );
        if (!district) throw new HttpError(422, 'Please choose a district.', 'validation_error', { district_id: 'Unknown district' });
        if (!district.inside) {
          const actual = await one<{ slug: string; name: string }>(
            `SELECT slug, name FROM districts WHERE ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) LIMIT 1`,
            [p.latitude, p.longitude],
          );
          if (actual) {
            throw new HttpError(422, `The pinned location falls in ${actual.name} district, not ${district.name}. Please move the pin or change the district.`, 'validation_error', { latitude: `This pin is in ${actual.name} district` });
          }
          if (!district.near_boundary) {
            throw new HttpError(422, `The pinned location is outside ${district.name} district. Please place the pin on the institution.`, 'validation_error', { latitude: 'Pin is outside the selected district' });
          }
        }
        const taluk = await one<{ id: number; name: string; slug: string }>(
          `SELECT id, name, slug FROM taluks WHERE district_id = $3 AND ST_DWithin(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326), 0.015)
           ORDER BY ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
          [p.latitude, p.longitude, p.district_id],
        );
        if (p.taluk_id && taluk && taluk.id !== p.taluk_id) {
          const chosen = await one<{ id: number; name: string; district_id: number }>(`SELECT id, name, district_id FROM taluks WHERE id = $1`, [p.taluk_id]);
          if (chosen && chosen.district_id === district.id && chosen.id !== taluk.id) {
            throw new HttpError(422, `The pinned location falls in ${taluk.name} taluk, not ${chosen.name}. Please adjust the taluk or move the pin.`, 'validation_error', { taluk_id: `Pin is in ${taluk.name} taluk` });
          }
        }
        duplicate = await findInstitutionDuplicates(p.name, p.latitude, p.longitude);
        sanitized = {
          name: cleanLine(p.name, 120),
          name_local: cleanLine(p.name_local, 160),
          type: p.type,
          denomination: cleanLine(p.denomination, 80),
          district_id: district.id,
          district_name: district.name,
          taluk_id: taluk?.id ?? null,
          taluk_name: taluk?.name ?? null,
          address: cleanLine(p.address, 300),
          latitude: Number(p.latitude.toFixed(6)),
          longitude: Number(p.longitude.toFixed(6)),
          description: cleanText(p.description, 3000),
          history: cleanText(p.history, 3000),
          website,
          phone,
        };
        submitterName = cleanLine(p.submitter_name, 80) || null;
        submitterContact = cleanLine(p.submitter_contact, 120) || null;
        sourceNote = cleanText(p.source_note, 400) || null;
      } else if (kind === 'festival') {
        const p = parsePayload(festivalSubmissionSchema, rawPayload);
        let inst: { id: string; slug: string; name: string; district_id: number } | null = null;
        let newPlace: Record<string, unknown> | null = null;
        let placeName = '';

        if (p.institution_id) {
          inst = await one<{ id: string; slug: string; name: string; district_id: number }>(
            `SELECT id, slug, name, district_id FROM institutions WHERE id = $1 AND status = 'published'`,
            [p.institution_id],
          );
          if (!inst) throw new HttpError(422, 'The selected place could not be found.', 'validation_error', { institution_id: 'Choose a known place' });
        } else if (p.place) {
          const district = await one<any>(
            `SELECT id, name, slug, ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) AS inside,
                    ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 2000) AS near_boundary
             FROM districts WHERE id = $3`,
            [p.place.latitude, p.place.longitude, p.place.district_id],
          );
          if (!district) throw new HttpError(422, 'Please choose a district.', 'validation_error', { 'place.district_id': 'Unknown district' });
          if (!district.inside && !district.near_boundary) {
            const actual = await one<{ name: string }>(
              `SELECT name FROM districts WHERE ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) LIMIT 1`,
              [p.place.latitude, p.place.longitude],
            );
            throw new HttpError(
              422,
              actual ? `The location falls in ${actual.name} district, not ${district.name}.` : `The location is outside ${district.name} district.`,
              'validation_error',
              { 'place.latitude': actual ? `Choose ${actual.name} district` : 'Place the pin inside the district' },
            );
          }
          const taluk = await one<{ id: number; name: string }>(
            `SELECT id, name FROM taluks WHERE district_id = $3
             ORDER BY ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
            [p.place.latitude, p.place.longitude, p.place.district_id],
          );
          placeName = cleanLine(p.place.name, 120);
          newPlace = {
            name: placeName,
            type: p.place.type,
            district_id: district.id,
            district_name: district.name,
            district_slug: district.slug,
            taluk_id: taluk?.id ?? null,
            taluk_name: taluk?.name ?? null,
            address: cleanLine(p.place.address, 300) || null,
            latitude: Number(p.place.latitude.toFixed(6)),
            longitude: Number(p.place.longitude.toFixed(6)),
          };
        }
        const festivalDup = await findFestivalDuplicates(p.name, inst?.id ?? null, inst?.name ?? placeName);
        if (!inst && newPlace) {
          const placeDup = await findInstitutionDuplicates(placeName, Number(newPlace.latitude), Number(newPlace.longitude));
          const matches = [...festivalDup.matches, ...placeDup.matches].sort((a, b) => b.score - a.score).slice(0, 5);
          const score = matches[0]?.score ?? 0;
          duplicate = { score, flagged: score >= 0.62, matches };
        } else {
          duplicate = festivalDup;
        }
        sanitized = {
          institution_id: inst?.id ?? null,
          institution_name: inst?.name ?? placeName,
          place: newPlace,
          name: cleanLine(p.name, 120),
          name_local: cleanLine(p.name_local, 160),
          category: p.category,
          start_date: p.start_date,
          end_date: p.end_date,
          main_day: p.main_day || null,
          description: cleanText(p.description, 3000),
          main_day_rule: cleanLine(p.main_day_rule, 200),
          programmes: (p.programmes || [])
            .filter((x) => x.title && x.title.trim().length >= 2)
            .map((x) => ({
              date: x.date || null,
              time: cleanLine(x.time, 40),
              title: cleanLine(x.title, 120),
              description: cleanText(x.description, 500),
            })),
        };
        submitterName = cleanLine(p.submitter_name, 80) || null;
        submitterContact = cleanLine(p.submitter_contact, 120) || null;
        sourceNote = cleanText(p.source_note, 400) || null;
      } else if (kind === 'festival_update') {
        const p = parsePayload(festivalUpdateSchema, rawPayload);
        const fest = await one<{ id: string; name: string; institution_name: string }>(
          `SELECT f.id, f.name, i.name AS institution_name FROM festivals f JOIN institutions i ON i.id = f.institution_id
           WHERE f.id = $1 AND f.status = 'published' AND i.status = 'published'`,
          [p.festival_id],
        );
        if (!fest) throw new HttpError(422, 'The selected festival could not be found.', 'validation_error', { festival_id: 'Choose a registered festival' });
        const pendingDup = await one<{ id: string }>(
          `SELECT id FROM community_submissions WHERE kind = 'festival_update' AND status IN ('pending','needs_info')
             AND payload->>'festival_id' = $1 AND payload->>'year' = $2 LIMIT 1`,
          [p.festival_id, String(p.year)],
        );
        const existing = await one<{ id: string; start_date: string; end_date: string; main_day: string | null }>(
          `SELECT id, start_date, end_date, main_day FROM festival_editions WHERE festival_id = $1 AND year = $2`,
          [p.festival_id, p.year],
        );
        duplicate = pendingDup
          ? { score: 0.85, flagged: true, matches: [{ kind: 'festival', id: p.festival_id, slug: '', name: fest.name, institution_name: fest.institution_name, score: 0.85, name_similarity: 0 }] }
          : { score: 0, flagged: false, matches: [] };
        sanitized = {
          festival_id: fest.id,
          festival_name: fest.name,
          institution_name: fest.institution_name,
          year: p.year,
          start_date: p.start_date,
          end_date: p.end_date,
          main_day: p.main_day || null,
          notes: cleanText(p.notes, 1000),
          source_note: cleanText(p.source_note, 400),
          current_edition: existing ?? null,
        };
        submitterName = cleanLine(p.submitter_name, 80) || null;
        submitterContact = cleanLine(p.submitter_contact, 120) || null;
        sourceNote = cleanText(p.source_note, 400) || null;
      } else {
        const p = parsePayload(correctionSubmissionSchema, rawPayload);
        extraPhotoPolicy = 'ignore';
        const changes = validateCorrectionChanges(p.target_type, p.changes);
        let targetLabel = '';
        if (p.target_type === 'institution') {
          const t = await one<{ id: string; name: string }>(`SELECT id, name FROM institutions WHERE id = $1 AND status = 'published'`, [p.target_id]);
          if (!t) throw new HttpError(422, 'The institution could not be found.', 'validation_error', { target_id: 'Not found' });
          targetLabel = t.name;
        } else if (p.target_type === 'festival') {
          const t = await one<{ id: string; name: string }>(`SELECT id, name FROM festivals WHERE id = $1 AND status = 'published'`, [p.target_id]);
          if (!t) throw new HttpError(422, 'The festival could not be found.', 'validation_error', { target_id: 'Not found' });
          targetLabel = t.name;
        } else {
          const t = await one<any>(
            `SELECT fe.id, fe.start_date, fe.end_date, fe.main_day, fe.year, f.name AS festival_name
             FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id WHERE fe.id = $1 AND f.status = 'published'`,
            [p.target_id],
          );
          if (!t) throw new HttpError(422, 'The festival edition could not be found.', 'validation_error', { target_id: 'Not found' });
          targetLabel = `${t.festival_name} ${t.year}`;
          const start = String(changes.start_date ?? t.start_date);
          const end = String(changes.end_date ?? t.end_date);
          if (end < start) throw new HttpError(422, 'End date cannot be before the start date.', 'validation_error', { 'changes.end_date': 'End date is before the start date' });
          const mainDay = changes.main_day === '' ? null : String(changes.main_day ?? t.main_day ?? '');
          if (mainDay && (mainDay < start || mainDay > end)) throw new HttpError(422, 'Main day must fall within the festival dates.', 'validation_error', { 'changes.main_day': 'Must be within start and end dates' });
          (sanitized as any).current_edition = { start_date: t.start_date, end_date: t.end_date, main_day: t.main_day };
        }
        const pendingDup = await one<{ id: string }>(
          `SELECT id FROM community_submissions WHERE kind = 'correction' AND status IN ('pending','needs_info') AND payload->>'target_type' = $1 AND payload->>'target_id' = $2 LIMIT 1`,
          [p.target_type, p.target_id],
        );
        duplicate = pendingDup ? { score: 0.8, flagged: true, matches: [] } : { score: 0, flagged: false, matches: [] };
        sanitized = {
          target_type: p.target_type,
          target_id: p.target_id,
          target_label: targetLabel,
          changes,
          reason: cleanText(p.reason, 1000),
          source_note: cleanText(p.source_note, 400),
          ...(sanitized as object),
        };
        submitterName = cleanLine(p.submitter_name, 80) || null;
        submitterContact = cleanLine(p.submitter_contact, 120) || null;
        sourceNote = cleanText(p.source_note, 400) || null;
      }

      // ---------------------------------------------------------------------
      // Photos: validate, re-encode (strips EXIF/GPS), store in private staging
      // ---------------------------------------------------------------------
      const usableFiles = extraPhotoPolicy === 'ignore' ? [] : files;
      for (const f of usableFiles) {
        if (!ALLOWED_MIME.includes(f.mimetype)) {
          throw new HttpError(400, 'Photos must be JPEG, PNG or WebP images.', 'invalid_image_type');
        }
        if (f.buffer.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
      }
      const processed: { img: Awaited<ReturnType<typeof processImage>>; file: UploadedFile }[] = [];
      for (const f of usableFiles) {
        processed.push({ img: await processImage(f.buffer), file: f });
      }

      const submissionId = crypto.randomUUID();
      const userAgent = cleanLine(req.headers['user-agent'] ?? '', 300) || null;
      try {
        await withTransaction(async (client) => {
          // reference code (retry on the tiny chance of collision)
          let ref = referenceCode();
          for (let i = 0; i < 5; i++) {
            const exists = await one(`SELECT 1 FROM community_submissions WHERE reference_code = $1`, [ref], client);
            if (!exists) break;
            ref = referenceCode();
          }
          await client.query(
            `INSERT INTO community_submissions
               (id, reference_code, kind, status, payload, submitter_name, submitter_contact, source_note, ip_hash, user_agent, duplicate_score, duplicate_of_institution, duplicate_of_festival)
             VALUES ($1, $2, $3, 'pending', $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [
              submissionId, ref, kind, JSON.stringify(sanitized), submitterName, submitterContact, sourceNote,
              ipHash, userAgent, duplicate.score.toFixed(2),
              duplicate.matches.find((m) => m.kind === 'institution')?.id ?? null,
              duplicate.matches.find((m) => m.kind === 'festival')?.id ?? null,
            ],
          );
          for (let i = 0; i < processed.length; i++) {
            const { img, file } = processed[i]!;
            const photoId = crypto.randomUUID();
            const keys = await storeStagedImage(submissionId, photoId, img);
            await client.query(
              `INSERT INTO submission_photos (id, submission_id, staging_key, thumb_key, medium_key, original_name, mime, size_bytes, width, height)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
              [photoId, submissionId, keys.storageKey, keys.thumbKey, keys.mediumKey, cleanLine(file.filename, 160), file.mimetype, file.buffer.length, img.width, img.height],
            );
          }
        });
      } catch (err) {
        await deletePrefix(`staging/${submissionId}`);
        throw err;
      }
      reply.code(201).header('Cache-Control', 'no-store');
      return {
        status: 'pending',
        kind,
        photo_count: processed.length,
        duplicate_warning: duplicate.flagged ? { score: duplicate.score, matches: duplicate.matches.slice(0, 3) } : null,
        message: 'Thank you. Your contribution is queued for moderation and has not been published yet.',
      };
    },
  });
};
