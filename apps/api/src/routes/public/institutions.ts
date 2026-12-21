import type { FastifyPluginAsync } from 'fastify';
import { query, one } from '../../db.js';
import { HttpError, clampInt, isoDate, todayISO, parseBoolean } from '../../lib/core.js';
import { publicMediaUrl } from '../../lib/storage.js';

export function photoJson(row: any, prefix = '') {
  return {
    id: row.id,
    caption: row.caption,
    attribution: row.attribution,
    license: row.license,
    source_url: row.source_url,
    width: row.width,
    height: row.height,
    thumb: publicMediaUrl(row[`${prefix}thumb_key`]),
    medium: publicMediaUrl(row[`${prefix}medium_key`]),
    full: publicMediaUrl(row[`${prefix}storage_key`]),
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const institutionRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/institutions', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const today = todayISO();
    const limit = clampInt(q.limit, 24, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 100000);
    const where: string[] = [`i.status = 'published'`];
    const params: unknown[] = [today];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.district) add('d.slug = ?', q.district);
    if (q.taluk) add('t.id = ?', clampInt(q.taluk, 0, 0, 1e9));
    if (q.type && ['temple', 'church'].includes(q.type)) add('i.type = ?', q.type);
    if (q.category) add(`EXISTS (SELECT 1 FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published' AND f.category = ?)`, q.category);
    if (q.has_festivals === 'true') add(`EXISTS (SELECT 1 FROM festivals f JOIN festival_editions fe ON fe.festival_id = f.id WHERE f.institution_id = i.id AND f.status = 'published' AND fe.end_date >= ?)`, today);
    if (q.q) {
      add(`(i.name ILIKE '%' || ? || '%' OR i.name_local ILIKE '%' || ? || '%')`, q.q);
      // replace the single placeholder duplicated above
      const idx = params.length;
      where[where.length - 1] = `(i.name ILIKE '%' || $${idx} || '%' OR COALESCE(i.name_local, '') ILIKE '%' || $${idx} || '%')`;
    }
    const sort = q.sort === 'verified' ? 'i.verified_at DESC NULLS LAST, i.name' : q.sort === 'festivals' ? 'festival_count DESC, i.name' : 'i.name ASC';
    const sql = `
      SELECT i.id, i.slug, i.name, i.name_local, i.type, i.denomination, i.address, i.website, i.phone,
             i.description, i.source, i.wikidata_qid, i.verified_at,
             d.id AS district_id, d.slug AS district_slug, d.name AS district_name,
             t.id AS taluk_id, t.slug AS taluk_slug, t.name AS taluk_name,
             ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
             (SELECT count(*) FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published')::int AS festival_count,
             (SELECT count(*) FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published')::int AS photo_count,
             p.id AS p_id, p.caption AS p_caption, p.attribution AS p_attribution, p.license AS p_license, p.source_url AS p_source_url,
             p.width AS p_width, p.height AS p_height, p.storage_key AS p_storage_key, p.medium_key AS p_medium_key, p.thumb_key AS p_thumb_key,
             ne.edition AS next_edition,
             COUNT(*) OVER()::int AS total_count
      FROM institutions i
      JOIN districts d ON d.id = i.district_id
      LEFT JOIN taluks t ON t.id = i.taluk_id
      LEFT JOIN LATERAL (
        SELECT ip.* FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published'
        ORDER BY ip.is_primary DESC, ip.created_at ASC LIMIT 1
      ) p ON true
      LEFT JOIN LATERAL (
        SELECT jsonb_build_object('id', fe.id, 'year', fe.year, 'start_date', fe.start_date, 'end_date', fe.end_date, 'main_day', fe.main_day,
               'festival_id', f.id, 'festival_slug', f.slug, 'festival_name', f.name, 'category', f.category) AS edition
        FROM festivals f JOIN festival_editions fe ON fe.festival_id = f.id
        WHERE f.institution_id = i.id AND f.status = 'published' AND fe.end_date >= $1
        ORDER BY fe.start_date ASC LIMIT 1
      ) ne ON true
      WHERE ${where.join(' AND ')}
      ORDER BY ${sort}
      LIMIT ${limit} OFFSET ${offset}`;
    const rows = await query(sql, params);
    const total = rows.length ? rows[0].total_count : 0;
    reply.header('Cache-Control', 'public, max-age=30');
    return {
      total,
      limit,
      offset,
      items: rows.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        name_local: r.name_local,
        type: r.type,
        denomination: r.denomination,
        address: r.address,
        district: { id: r.district_id, slug: r.district_slug, name: r.district_name },
        taluk: r.taluk_id ? { id: r.taluk_id, slug: r.taluk_slug, name: r.taluk_name } : null,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        festival_count: r.festival_count,
        photo_count: r.photo_count,
        verified_at: r.verified_at,
        primary_photo: r.p_id
          ? {
              id: r.p_id, caption: r.p_caption, attribution: r.p_attribution, license: r.p_license, source_url: r.p_source_url,
              width: r.p_width, height: r.p_height,
              thumb: publicMediaUrl(r.p_thumb_key), medium: publicMediaUrl(r.p_medium_key), full: publicMediaUrl(r.p_storage_key),
            }
          : null,
        next_edition: r.next_edition ?? null,
      })),
    };
  });

  fastify.get('/institutions/:idOrSlug', async (req, reply) => {
    const { idOrSlug } = req.params as { idOrSlug: string };
    const today = todayISO();
    const byId = UUID_RE.test(idOrSlug);
    const inst = await one(
      `SELECT i.*, d.slug AS district_slug, d.name AS district_name, d.name_ml AS district_name_ml,
              t.slug AS taluk_slug, t.name AS taluk_name,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude
       FROM institutions i JOIN districts d ON d.id = i.district_id LEFT JOIN taluks t ON t.id = i.taluk_id
       WHERE i.status = 'published' AND ${byId ? 'i.id = $1' : 'i.slug = $1'}`,
      [idOrSlug],
    );
    if (!inst) throw new HttpError(404, 'Institution not found', 'not_found');

    const [photos, festivals, nearby, photoCount, updates] = await Promise.all([
      query(`SELECT * FROM institution_photos WHERE institution_id = $1 AND status = 'published' ORDER BY is_primary DESC, created_at ASC`, [inst.id]),
      query(
        `SELECT f.id, f.slug, f.name, f.name_local, f.category, f.description, f.main_day_rule, f.programmes, f.last_verified_at,
                ne.edition AS next_edition, pe.edition AS last_edition
         FROM festivals f
         LEFT JOIN LATERAL (
           SELECT jsonb_build_object('id', fe.id, 'year', fe.year, 'start_date', fe.start_date, 'end_date', fe.end_date, 'main_day', fe.main_day, 'programmes', fe.programmes) AS edition
           FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= $2 ORDER BY fe.start_date ASC LIMIT 1
         ) ne ON true
         LEFT JOIN LATERAL (
           SELECT jsonb_build_object('id', fe.id, 'year', fe.year, 'start_date', fe.start_date, 'end_date', fe.end_date, 'main_day', fe.main_day) AS edition
           FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date < $2 ORDER BY fe.start_date DESC LIMIT 1
         ) pe ON true
         WHERE f.institution_id = $1 AND f.status = 'published'
         ORDER BY (ne.edition IS NULL), (ne.edition->>'start_date') ASC, f.name`,
        [inst.id, today],
      ),
      query(
        `SELECT i.id, i.slug, i.name, i.type, d.slug AS district_slug, d.name AS district_name,
                ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
                ROUND((ST_Distance(i.location, $2::geography) / 1000.0)::numeric, 1)::float AS distance_km,
                (SELECT ip.thumb_key FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published' ORDER BY ip.is_primary DESC, ip.created_at ASC LIMIT 1) AS thumb_key
         FROM institutions i JOIN districts d ON d.id = i.district_id
         WHERE i.id <> $1 AND i.status = 'published' AND ST_DWithin(i.location, $2::geography, 12000)
         ORDER BY i.location <-> $2::geography LIMIT 6`,
        [inst.id, `SRID=4326;POINT(${inst.longitude} ${inst.latitude})`],
      ),
      one(`SELECT count(*)::int AS n FROM festivals WHERE institution_id = $1 AND status = 'published'`, [inst.id]),
      query(
        `SELECT s.kind, s.payload, s.reviewed_at, s.created_at
         FROM community_submissions s
         WHERE s.status = 'approved' AND (
           s.result_institution_id = $1
           OR s.result_festival_id IN (SELECT id FROM festivals WHERE institution_id = $1)
           OR (s.kind = 'correction' AND s.payload->>'target_type' = 'institution' AND s.payload->>'target_id' = $1::text)
         )
         ORDER BY COALESCE(s.reviewed_at, s.created_at) DESC LIMIT 8`,
        [inst.id],
      ),
    ]);
    const communityUpdates = updates.map((u: any) => {
      const p = u.payload ?? {};
      let summary = 'Community contribution published';
      if (u.kind === 'institution') summary = 'New institution page published after moderation';
      else if (u.kind === 'festival') summary = `New festival “${p.name ?? 'Festival'}” added${p.start_date ? `, first edition ${String(p.start_date).slice(0, 4)}` : ''}`;
      else if (u.kind === 'festival_update') summary = `Festival dates updated for ${p.festival_name ?? 'festival'} ${p.year ?? ''}`.trim();
      else if (u.kind === 'correction') summary = `Correction applied${Array.isArray(Object.keys(p.changes ?? {})) && Object.keys(p.changes ?? {}).length ? `: ${Object.keys(p.changes).join(', ')}` : ''}`;
      return { kind: u.kind, summary, published_at: u.reviewed_at ?? u.created_at };
    });

    const festivalCards = festivals.map((f: any) => ({
      id: f.id,
      slug: f.slug,
      name: f.name,
      name_local: f.name_local,
      category: f.category,
      description: f.description,
      main_day_rule: f.main_day_rule,
      last_verified_at: f.last_verified_at,
      next_edition: f.next_edition ?? null,
      last_edition: f.last_edition ?? null,
    }));
    const upcoming = festivalCards.filter((f: any) => f.next_edition).sort((a: any, b: any) => String(a.next_edition.start_date).localeCompare(String(b.next_edition.start_date)));

    reply.header('Cache-Control', 'public, max-age=30');
    return {
      id: inst.id,
      slug: inst.slug,
      name: inst.name,
      name_local: inst.name_local,
      type: inst.type,
      denomination: inst.denomination,
      address: inst.address,
      district: { id: inst.district_id, slug: inst.district_slug, name: inst.district_name, name_ml: inst.district_name_ml },
      taluk: inst.taluk_id ? { id: inst.taluk_id, slug: inst.taluk_slug, name: inst.taluk_name } : null,
      latitude: Number(inst.latitude),
      longitude: Number(inst.longitude),
      description: inst.description,
      history: inst.history,
      website: inst.website,
      phone: inst.phone,
      source: inst.source,
      source_url: inst.source_url,
      wikidata_qid: inst.wikidata_qid,
      osm_id: inst.osm_id,
      verified_at: inst.verified_at,
      created_at: inst.created_at,
      updated_at: inst.updated_at,
      photo_count: photos.length,
      photos: photos.map((p: any) => photoJson(p)),
      festivals: festivalCards,
      upcoming_editions: upcoming.map((f: any) => ({
        ...f.next_edition,
        festival_id: f.id, festival_slug: f.slug, festival_name: f.name, category: f.category,
      })),
      past_editions: festivalCards
        .filter((f: any) => f.last_edition)
        .map((f: any) => ({ ...f.last_edition, festival_id: f.id, festival_slug: f.slug, festival_name: f.name, category: f.category }))
        .sort((a: any, b: any) => String(b.start_date).localeCompare(String(a.start_date))),
      nearby: nearby.map((n: any) => ({
        id: n.id, slug: n.slug, name: n.name, type: n.type,
        district_slug: n.district_slug, district_name: n.district_name,
        latitude: Number(n.latitude), longitude: Number(n.longitude), distance_km: Number(n.distance_km),
        thumb: n.thumb_key ? publicMediaUrl(n.thumb_key) : null,
      })),
      festival_count: photoCount?.n ?? festivalCards.length,
      community_updates: communityUpdates,
    };
  });
};
