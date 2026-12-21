import crypto from 'node:crypto';
import type pg from 'pg';
import { one, query, withTransaction } from '../db.js';
import { HttpError, cleanLine, cleanText, slugify, uniqueSlug, safeHttpUrl, normalizePhone } from './core.js';
import { CATEGORIES } from './schemas.js';
import { promoteStagedImage, deletePrefix, publicMediaUrl } from './storage.js';

export interface PhotoDecision {
  id: string;
  action: 'approve' | 'reject';
}

export interface ReviewInput {
  action: 'approve' | 'reject' | 'needs_info';
  note?: string;
  photos?: PhotoDecision[];
  /** For duplicate institution submissions: attach photos to an existing institution instead of creating a new one. */
  merge_into_institution_id?: string;
  /** Optional admin-corrected values applied instead of the submitted payload. */
  overrides?: Record<string, unknown>;
}

export interface ReviewResult {
  status: 'approved' | 'rejected' | 'needs_info';
  result?: {
    institution_id?: string | null;
    institution_slug?: string | null;
    festival_id?: string | null;
    festival_slug?: string | null;
    edition_id?: string | null;
    edition_year?: number | null;
  };
  photos_published?: number;
}

type Client = pg.PoolClient;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(v: unknown, field: string): string {
  const s = String(v ?? '');
  if (!DATE_RE.test(s) || Number.isNaN(new Date(s + 'T00:00:00Z').getTime())) {
    throw new HttpError(422, `Invalid date for ${field}. Use YYYY-MM-DD.`, 'validation_error', { _field: field });
  }
  return s;
}

function pickStrings(payload: Record<string, any>, overrides: Record<string, unknown>, keys: string[]): Record<string, any> {
  const out: Record<string, any> = { ...payload };
  for (const k of keys) {
    if (overrides[k] !== undefined) out[k] = overrides[k];
  }
  return out;
}

async function insertPhoto(client: Client, table: 'institution_photos' | 'festival_photos', scopeId: string, keyPrefix: string, keys: { storageKey: string; mediumKey: string; thumbKey: string }, photo: any, opts: { caption?: string | null; editionId?: string | null } = {}): Promise<void> {
  if (table === 'institution_photos') {
    await client.query(
      `INSERT INTO institution_photos (institution_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url, is_primary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, NULL, $9)`,
      [scopeId, keys.storageKey, keys.thumbKey, keys.mediumKey, photo.width ?? null, photo.height ?? null, opts.caption ?? null, 'ULSAVAM Kerala community contribution', photo.is_primary ?? false],
    );
  } else {
    await client.query(
      `INSERT INTO festival_photos (festival_id, edition_id, storage_key, thumb_key, medium_key, width, height, caption, attribution, license, source_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, NULL)`,
      [scopeId, opts.editionId ?? null, keys.storageKey, keys.thumbKey, keys.mediumKey, photo.width ?? null, photo.height ?? null, opts.caption ?? null, 'ULSAVAM Kerala community contribution'],
    );
  }
}

async function publishPhotos(
  client: Client,
  submissionId: string,
  scope: { kind: 'institution' | 'festival'; id: string; editionId?: string | null },
  decisions: PhotoDecision[] | undefined,
): Promise<{ published: number; rejected: string[] }> {
  const photos = await query<any>(`SELECT * FROM submission_photos WHERE submission_id = $1 ORDER BY created_at ASC`, [submissionId], client);
  const decisionMap = new Map((decisions ?? []).map((d) => [d.id, d.action]));
  const rejected: string[] = [];
  let published = 0;

  // For institutions, find out whether a primary photo already exists.
  let hasPrimary = true;
  if (scope.kind === 'institution') {
    const p = await one<any>(`SELECT 1 AS x FROM institution_photos WHERE institution_id = $1 AND is_primary = true AND status = 'published' LIMIT 1`, [scope.id], client);
    hasPrimary = Boolean(p);
  }

  for (const photo of photos) {
    const decision = decisionMap.get(photo.id) ?? 'approve';
    if (photo.status !== 'pending' || decision !== 'approve') {
      if (photo.status === 'pending') {
        await client.query(`UPDATE submission_photos SET status = 'rejected' WHERE id = $1`, [photo.id]);
        rejected.push(photo.id);
      }
      continue;
    }
    const keys = await promoteStagedImage(
      { stagingKey: photo.staging_key, mediumKey: photo.medium_key, thumbKey: photo.thumb_key },
      { kind: scope.kind, id: scope.id },
    );
    await insertPhoto(client, scope.kind === 'institution' ? 'institution_photos' : 'festival_photos', scope.id, '', keys, photo, {
      editionId: scope.kind === 'festival' ? scope.editionId ?? null : null,
      caption: null,
    });
    if (scope.kind === 'institution' && !hasPrimary) {
      await client.query(`UPDATE institution_photos SET is_primary = true WHERE institution_id = $1 AND storage_key = $2`, [scope.id, keys.storageKey]);
      hasPrimary = true;
    }
    await client.query(`UPDATE submission_photos SET status = 'approved' WHERE id = $1`, [photo.id]);
    published++;
  }
  return { published, rejected };
}

export async function reviewSubmission(submissionId: string, adminId: string, input: ReviewInput): Promise<ReviewResult> {
  const reviewNote = cleanText(input.note ?? '', 1000) || null;
  const stagedToClean: string[] = [];

  const result = await withTransaction(async (client) => {
    const rows = await query<any>(`SELECT * FROM community_submissions WHERE id = $1 FOR UPDATE`, [submissionId], client);
    const sub = rows[0];
    if (!sub) throw new HttpError(404, 'Submission not found.', 'not_found');
    if (sub.status === 'approved') throw new HttpError(409, 'This submission has already been approved.', 'already_reviewed');
    const payload: Record<string, any> = sub.payload ?? {};
    const overrides: Record<string, unknown> = input.overrides && typeof input.overrides === 'object' ? input.overrides : {};

    // ---- Non-approval decisions ----
    if (input.action === 'reject' || input.action === 'needs_info') {
      if (input.action === 'needs_info' && !reviewNote) {
        throw new HttpError(422, 'Add a short note explaining what information is needed.', 'validation_error', { note: 'Required' });
      }
      // The review action is `reject`, but the stored submission status is `rejected`.
      const nextStatus = input.action === 'reject' ? 'rejected' : 'needs_info';
      await client.query(
        `UPDATE community_submissions SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now() WHERE id = $1`,
        [submissionId, nextStatus, reviewNote, adminId],
      );
      if (input.action === 'reject') {
        await client.query(`UPDATE submission_photos SET status = 'rejected' WHERE submission_id = $1 AND status = 'pending'`, [submissionId]);
        stagedToClean.push(`staging/${submissionId}`);
      }
      return { status: nextStatus } satisfies ReviewResult;
    }

    // ---- Approval ----
    let scope: { kind: 'institution' | 'festival'; id: string; editionId?: string | null } | null = null;
    const res: NonNullable<ReviewResult['result']> = {};

    if (sub.kind === 'institution') {
      const p = pickStrings(payload, overrides, ['name', 'name_local', 'type', 'denomination', 'district_id', 'taluk_id', 'address', 'description', 'history', 'website', 'phone', 'latitude', 'longitude']);
      if (!['temple', 'church'].includes(p.type)) throw new HttpError(422, 'Institution type must be temple or church.', 'validation_error');
      const name = cleanLine(p.name, 120);
      if (name.length < 2) throw new HttpError(422, 'Institution name is too short.', 'validation_error');
      const lat = Number(p.latitude), lon = Number(p.longitude);
      if (!(lat >= 8 && lat <= 13 && lon >= 74.5 && lon <= 77.8)) throw new HttpError(422, 'Coordinates are outside Kerala.', 'validation_error');
      const districtId = Number(p.district_id);
      const district = await one<{ id: number; name: string }>(`SELECT id, name FROM districts WHERE id = $1`, [districtId], client);
      if (!district) throw new HttpError(422, 'District not found.', 'validation_error');

      if (input.merge_into_institution_id) {
        const target = await one<any>(`SELECT id, slug FROM institutions WHERE id = $1`, [input.merge_into_institution_id], client);
        if (!target) throw new HttpError(422, 'The institution to merge into was not found.', 'validation_error');
        res.institution_id = target.id;
        res.institution_slug = target.slug;
        scope = { kind: 'institution', id: target.id };
      } else {
        // Re-verify geometry: the pin must fall in the chosen district (or within the 1.5 km boundary tolerance).
        const geo = await one<any>(
          `SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) AS inside,
                  ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 1500) AS near_boundary
           FROM districts WHERE id = $3`,
          [lat, lon, districtId],
          client,
        );
        if (!geo?.inside && !geo?.near_boundary) {
          throw new HttpError(422, `The pinned location does not fall inside ${district.name} district. Correct the district or coordinates before approving.`, 'validation_error');
        }
        const taluk = await one<{ id: number }>(
          `SELECT id FROM taluks WHERE district_id = $3 AND ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 2500)
           ORDER BY ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) DESC, ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
          [lat, lon, districtId],
          client,
        );
        // slug generation
        const root = slugify(name);
        let slug = root;
        for (let i = 2; await one(`SELECT 1 FROM institutions WHERE slug = $1`, [slug], client); i++) slug = `${root}-${i}`;

        const website = p.website ? safeHttpUrl(p.website) : null;
        const phone = p.phone ? normalizePhone(p.phone) : null;
        const inserted = await one<any>(
          `INSERT INTO institutions (slug, name, name_local, type, denomination, district_id, taluk_id, address, location, description, history, website, phone, source, source_url, status, verified_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography, $11, $12, $13, $14, 'community', NULL, 'published', now())
           RETURNING id, slug`,
          [
            slug, name, cleanLine(p.name_local, 160) || null, p.type, cleanLine(p.denomination, 80) || null, districtId,
            taluk?.id ?? null, cleanLine(p.address, 300) || null, lat, lon,
            cleanText(p.description, 3000) || null, cleanText(p.history, 3000) || null, website, phone,
          ],
          client,
        );
        res.institution_id = inserted.id;
        res.institution_slug = inserted.slug;
        scope = { kind: 'institution', id: inserted.id };
      }
    } else if (sub.kind === 'festival') {
      const p = pickStrings(payload, overrides, ['institution_id', 'name', 'name_local', 'category', 'start_date', 'end_date', 'main_day', 'description', 'main_day_rule', 'programmes']);
      const basePlace: Record<string, any> | null = payload.place && typeof payload.place === 'object' ? { ...payload.place } : null;
      if (basePlace && overrides.place && typeof overrides.place === 'object') Object.assign(basePlace, overrides.place as Record<string, unknown>);

      let inst: any = p.institution_id
        ? await one<any>(`SELECT id, slug, name, district_id FROM institutions WHERE id = $1`, [p.institution_id], client)
        : null;
      if (!inst && basePlace) {
        const placeName = cleanLine(basePlace.name, 120);
        if (placeName.length < 2) throw new HttpError(422, 'Place name is too short.', 'validation_error');
        const type = ['temple', 'church'].includes(basePlace.type) ? basePlace.type : 'temple';
        const lat = Number(basePlace.latitude), lon = Number(basePlace.longitude);
        if (!(lat >= 8 && lat <= 13 && lon >= 74.5 && lon <= 77.8)) throw new HttpError(422, 'Coordinates are outside Kerala.', 'validation_error');
        const districtId = Number(basePlace.district_id);
        const district = await one<any>(`SELECT id, name FROM districts WHERE id = $1`, [districtId], client);
        if (!district) throw new HttpError(422, 'District not found.', 'validation_error');
        const geo = await one<any>(
          `SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2, $1), 4326)) AS inside,
                  ST_DWithin(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, 3000) AS near_boundary
           FROM districts WHERE id = $3`,
          [lat, lon, districtId],
          client,
        );
        if (!geo?.inside && !geo?.near_boundary) {
          throw new HttpError(422, `The pinned location does not fall inside ${district.name} district. Correct the district or coordinates before approving.`, 'validation_error');
        }
        const taluk = await one<{ id: number }>(
          `SELECT id FROM taluks WHERE district_id = $3
           ORDER BY ST_Distance(boundary::geography, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC LIMIT 1`,
          [lat, lon, districtId],
          client,
        );
        const root = slugify(placeName);
        let slug = root;
        for (let i = 2; await one(`SELECT 1 FROM institutions WHERE slug = $1`, [slug], client); i++) slug = `${root}-${i}`;
        const inserted = await one<any>(
          `INSERT INTO institutions (slug, name, type, district_id, taluk_id, address, location, source, status, verified_at)
           VALUES ($1, $2, $3, $4, $5, $6, ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography, 'community', 'published', now())
           RETURNING id, slug, name, district_id`,
          [slug, placeName, type, districtId, taluk?.id ?? null, cleanLine(basePlace.address, 300) || null, lat, lon],
          client,
        );
        inst = inserted;
        res.institution_id = inserted.id;
        res.institution_slug = inserted.slug;
      }
      if (!inst) throw new HttpError(422, 'The place for this ulsavam could not be found.', 'validation_error');
      const name = cleanLine(p.name, 120);
      if (name.length < 2) throw new HttpError(422, 'Festival name is too short.', 'validation_error');
      if (!CATEGORIES.includes(p.category)) throw new HttpError(422, 'Unknown festival category.', 'validation_error');
      const start = assertDate(p.start_date, 'start_date');
      const end = assertDate(p.end_date, 'end_date');
      if (end < start) throw new HttpError(422, 'End date cannot be before start date.', 'validation_error');
      const mainDay = p.main_day ? assertDate(p.main_day, 'main_day') : null;
      if (mainDay && (mainDay < start || mainDay > end)) throw new HttpError(422, 'Main day must fall inside the festival dates.', 'validation_error');
      const year = Number(start.slice(0, 4));
      const root = slugify(`${name}-${inst.name}`).slice(0, 80);
      let slug = root;
      for (let i = 2; await one(`SELECT 1 FROM festivals WHERE slug = $1`, [slug], client); i++) slug = `${root}-${i}`;
      const programmes = Array.isArray(p.programmes) ? p.programmes : [];
      const fest = await one<any>(
        `INSERT INTO festivals (institution_id, slug, name, name_local, category, description, main_day_rule, programmes, status, last_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'published', now()) RETURNING id, slug`,
        [inst.id, slug, name, cleanLine(p.name_local, 160) || null, p.category, cleanText(p.description, 3000) || null, cleanLine(p.main_day_rule, 200) || null, JSON.stringify(programmes)],
        client,
      );
      const edition = await one<any>(
        `INSERT INTO festival_editions (festival_id, year, start_date, end_date, main_day, programmes, notes, source, last_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, now())
         ON CONFLICT (festival_id, year) DO UPDATE SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, main_day = EXCLUDED.main_day, updated_at = now()
         RETURNING id, year`,
        [fest.id, year, start, end, mainDay, JSON.stringify(programmes), `Community-submitted details (${sub.reference_code})`, `Community submission ${sub.reference_code}`],
        client,
      );
      res.institution_id = inst.id;
      res.institution_slug = inst.slug;
      res.festival_id = fest.id;
      res.festival_slug = fest.slug;
      res.edition_id = edition.id;
      res.edition_year = edition.year;
      scope = { kind: 'festival', id: fest.id, editionId: edition.id };
    } else if (sub.kind === 'festival_update') {
      const p = pickStrings(payload, overrides, ['festival_id', 'year', 'start_date', 'end_date', 'main_day', 'notes', 'source_note']);
      const fest = await one<any>(`SELECT id, slug, name, institution_id FROM festivals WHERE id = $1`, [p.festival_id], client);
      if (!fest) throw new HttpError(422, 'The festival no longer exists.', 'validation_error');
      const start = assertDate(p.start_date, 'start_date');
      const end = assertDate(p.end_date, 'end_date');
      if (end < start) throw new HttpError(422, 'End date cannot be before start date.', 'validation_error');
      const mainDay = p.main_day ? assertDate(p.main_day, 'main_day') : null;
      if (mainDay && (mainDay < start || mainDay > end)) throw new HttpError(422, 'Main day must fall inside the festival dates.', 'validation_error');
      const year = Number(p.year ?? start.slice(0, 4));
      if (Number(start.slice(0, 4)) !== year) throw new HttpError(422, 'The year must match the start date.', 'validation_error');
      const edition = await one<any>(
        `INSERT INTO festival_editions (festival_id, year, start_date, end_date, main_day, notes, source, last_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now())
         ON CONFLICT (festival_id, year) DO UPDATE SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, main_day = EXCLUDED.main_day,
           notes = EXCLUDED.notes, source = EXCLUDED.source, last_verified_at = now(), updated_at = now()
         RETURNING id, year`,
        [fest.id, year, start, end, mainDay, cleanText(p.notes, 1000) || null, cleanLine(p.source_note, 200) || `Community update ${sub.reference_code}`],
        client,
      );
      await client.query(`UPDATE festivals SET last_verified_at = now(), updated_at = now() WHERE id = $1`, [fest.id]);
      res.festival_id = fest.id;
      res.festival_slug = fest.slug;
      res.edition_id = edition.id;
      res.edition_year = edition.year;
      scope = { kind: 'festival', id: fest.id, editionId: edition.id };
    } else {
      // ---- correction ----
      const targetType = payload.target_type as 'institution' | 'festival' | 'edition';
      const targetId = String(payload.target_id);
      const changes: Record<string, any> = { ...(payload.changes ?? {}), ...overrides };
      if (targetType === 'institution') {
        const cur = await one<any>(`SELECT * FROM institutions WHERE id = $1`, [targetId], client);
        if (!cur) throw new HttpError(422, 'The institution no longer exists.', 'validation_error');
        const allowed = ['name', 'name_local', 'denomination', 'address', 'description', 'history', 'website', 'phone', 'latitude', 'longitude'];
        const sets: string[] = [];
        const params: unknown[] = [targetId];
        for (const key of allowed) {
          if (changes[key] === undefined) continue;
          if (key === 'latitude' || key === 'longitude') continue; // handled together below
          let value: any = changes[key];
          if (key === 'website') {
            value = value ? safeHttpUrl(value) : null;
          } else if (key === 'phone') {
            value = value ? normalizePhone(value) : null;
          } else if (key === 'description' || key === 'history') {
            value = cleanText(value, 3000) || null;
          } else if (key === 'address') {
            value = cleanLine(value, 300);
          } else if (key === 'name') {
            value = cleanLine(value, 120);
            if (String(value).length < 2) continue;
          } else {
            value = cleanLine(value, 160) || null;
          }
          params.push(value);
          sets.push(`${key} = $${params.length}`);
        }
        const newLat = changes.latitude !== undefined ? Number(changes.latitude) : null;
        const newLon = changes.longitude !== undefined ? Number(changes.longitude) : null;
        if (newLat !== null || newLon !== null) {
          if ((newLat !== null && (!Number.isFinite(newLat) || newLat < 8 || newLat > 13)) || (newLon !== null && (!Number.isFinite(newLon) || newLon < 74.5 || newLon > 77.8))) {
            throw new HttpError(422, 'Coordinates are outside Kerala.', 'validation_error');
          }
          const curPt = await one<any>(`SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lon FROM institutions WHERE id = $1`, [targetId], client);
          const lat = newLat ?? Number(curPt.lat);
          const lon = newLon ?? Number(curPt.lon);
          params.push(lat, lon);
          sets.push(`location = ST_SetSRID(ST_MakePoint($${params.length}, $${params.length - 1}), 4326)::geography`);
          // keep district & taluk consistent with the new pin
          const d = await one<any>(
            `SELECT d.id, (SELECT t.id FROM taluks t WHERE t.district_id = d.id AND (ST_Contains(t.boundary, p.geom) OR ST_DWithin(t.boundary::geography, p.geom::geography, 2500)) ORDER BY ST_Contains(t.boundary, p.geom) DESC, ST_Distance(t.boundary::geography, p.geom::geography) ASC LIMIT 1) AS taluk_id
             FROM districts d, (SELECT ST_SetSRID(ST_MakePoint($2, $1), 4326) AS geom) p
             WHERE ST_Contains(d.boundary, p.geom) OR ST_DWithin(d.boundary::geography, p.geom::geography, 1500)
             ORDER BY ST_Contains(d.boundary, p.geom) DESC, ST_Distance(d.boundary, p.geom) ASC LIMIT 1`,
            [lat, lon],
            client,
          );
          if (d) {
            params.push(d.id, d.taluk_id ?? null);
            sets.push(`district_id = $${params.length - 1}`, `taluk_id = $${params.length}`);
          }
        }
        if (sets.length) {
          await client.query(`UPDATE institutions SET ${sets.join(', ')}, updated_at = now(), verified_at = now() WHERE id = $1`, params);
        }
        res.institution_id = cur.id;
        res.institution_slug = cur.slug;
        scope = { kind: 'institution', id: cur.id };
      } else if (targetType === 'festival') {
        const cur = await one<any>(`SELECT * FROM festivals WHERE id = $1`, [targetId], client);
        if (!cur) throw new HttpError(422, 'The festival no longer exists.', 'validation_error');
        const sets: string[] = [];
        const params: unknown[] = [targetId];
        for (const key of ['name', 'name_local', 'category', 'description', 'main_day_rule']) {
          if (changes[key] === undefined) continue;
          let value: any = changes[key];
          if (key === 'category') {
            if (!CATEGORIES.includes(value)) throw new HttpError(422, 'Unknown festival category.', 'validation_error');
          } else if (key === 'description') value = cleanText(value, 3000) || null;
          else if (key === 'name') value = cleanLine(value, 140);
          else value = cleanLine(value, 200) || null;
          params.push(value);
          sets.push(`${key} = $${params.length}`);
        }
        if (sets.length) {
          await client.query(`UPDATE festivals SET ${sets.join(', ')}, updated_at = now(), last_verified_at = now() WHERE id = $1`, params);
        }
        res.festival_id = cur.id;
        res.festival_slug = cur.slug;
        scope = { kind: 'festival', id: cur.id };
      } else {
        const cur = await one<any>(
          `SELECT fe.*, f.slug AS festival_slug FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id WHERE fe.id = $1`,
          [targetId],
          client,
        );
        if (!cur) throw new HttpError(422, 'The festival edition no longer exists.', 'validation_error');
        const start = changes.start_date !== undefined ? assertDate(changes.start_date, 'start_date') : String(cur.start_date);
        const end = changes.end_date !== undefined ? assertDate(changes.end_date, 'end_date') : String(cur.end_date);
        if (end < start) throw new HttpError(422, 'End date cannot be before the start date.', 'validation_error');
        const mainDay = changes.main_day !== undefined ? (changes.main_day ? assertDate(changes.main_day, 'main_day') : null) : cur.main_day;
        if (mainDay && (mainDay < start || mainDay > end)) throw new HttpError(422, 'Main day must fall within the festival dates.', 'validation_error');
        const year = Number(start.slice(0, 4));
        const clash = await one<any>(`SELECT id FROM festival_editions WHERE festival_id = $1 AND year = $2 AND id <> $3`, [cur.festival_id, year, cur.id], client);
        if (clash) throw new HttpError(409, `Another ${year} edition already exists for this festival. Edit that edition instead.`, 'conflict');
        await client.query(
          `UPDATE festival_editions SET year = $2, start_date = $3, end_date = $4, main_day = $5, notes = COALESCE($6, notes), last_verified_at = now(), updated_at = now() WHERE id = $1`,
          [cur.id, year, start, end, mainDay, changes.notes !== undefined ? cleanText(changes.notes, 1000) || null : null],
        );
        res.festival_id = cur.festival_id;
        res.festival_slug = cur.festival_slug;
        res.edition_id = cur.id;
        res.edition_year = year;
      }
    }

    // ---- Photos ----
    let published = 0;
    if (scope) {
      // Only attach photos on corrections when the submission actually carried them.
      const out = await publishPhotos(client, submissionId, scope, input.photos);
      published = out.published;
    } else {
      await client.query(`UPDATE submission_photos SET status = 'rejected' WHERE submission_id = $1 AND status = 'pending'`, [submissionId]);
      stagedToClean.push(`staging/${submissionId}`);
    }

    await client.query(
      `UPDATE community_submissions
       SET status = 'approved', review_note = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now(),
           result_institution_id = $4, result_festival_id = $5, result_edition_id = $6
       WHERE id = $1`,
      [submissionId, reviewNote, adminId, res.institution_id ?? null, res.festival_id ?? null, res.edition_id ?? null],
    );
    // Remove any leftover staged files for this submission (rejected photos, merged submissions, etc.)
    stagedToClean.push(`staging/${submissionId}`);
    return { status: 'approved' as const, result: res, photos_published: published };
  });

  for (const prefix of stagedToClean) await deletePrefix(prefix);
  return result;
}

export function mediaUrls(row: any): { thumb: string; medium: string; full: string } {
  return { thumb: publicMediaUrl(row.thumb_key), medium: publicMediaUrl(row.medium_key), full: publicMediaUrl(row.storage_key) };
}
