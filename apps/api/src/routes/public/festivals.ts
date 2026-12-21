import type { FastifyPluginAsync } from 'fastify';
import { query, one } from '../../db.js';
import { HttpError, addDaysISO, clampInt, isoDate, todayISO } from '../../lib/core.js';
import { publicMediaUrl } from '../../lib/storage.js';
import { CATEGORIES } from '../../lib/schemas.js';
import { photoJson } from './institutions.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function mapEdition(prefix: string, row: any) {
  return {
    id: row[`${prefix}id`],
    year: row[`${prefix}year`],
    start_date: isoDate(row[`${prefix}start_date`]) ?? '',
    end_date: isoDate(row[`${prefix}end_date`]) ?? '',
    main_day: isoDate(row[`${prefix}main_day`]),
    programmes: row[`${prefix}programmes`] ?? [],
    notes: row[`${prefix}notes`] ?? null,
    source: row[`${prefix}source`] ?? null,
    source_url: row[`${prefix}source_url`] ?? null,
    last_verified_at: row[`${prefix}last_verified_at`] ?? null,
  };
}

export const festivalRoutes: FastifyPluginAsync = async (fastify) => {
  // Festival listing — one card per festival, carrying the edition most relevant to the requested window.
  fastify.get('/festivals', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const today = todayISO();
    const limit = clampInt(q.limit, 24, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 100000);
    const when = ['today', 'week', 'month', 'upcoming', 'past', 'all'].includes(q.when ?? '') ? q.when! : 'all';
    const params: unknown[] = [today];
    const where: string[] = [`f.status = 'published'`, `i.status = 'published'`];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.district) add('d.slug = ?', q.district);
    if (q.taluk) add('i.taluk_id = ?', clampInt(q.taluk, 0, 0, 1e9));
    if (q.institution) add(UUID_RE.test(q.institution) ? 'i.id = ?' : 'i.slug = ?', q.institution);
    if (q.type && ['temple', 'church'].includes(q.type)) add('i.type = ?', q.type);
    if (q.category) {
      const cats = q.category.split(',').filter((c) => (CATEGORIES as readonly string[]).includes(c));
      if (cats.length) add('f.category = ANY(?)', cats);
    }
    if (q.q) {
      params.push(q.q);
      where.push(`(f.name ILIKE '%' || $${params.length} || '%' OR COALESCE(f.name_local,'') ILIKE '%' || $${params.length} || '%' OR i.name ILIKE '%' || $${params.length} || '%')`);
    }

    // Edition selection window
    let edWhere = '';
    let edOrder = '';
    if (when === 'past') {
      edWhere = `fe.end_date < $1`;
      edOrder = `fe.start_date DESC`;
    } else if (when === 'today') {
      edWhere = `fe.start_date <= $1 AND fe.end_date >= $1`;
      edOrder = `fe.start_date ASC`;
    } else if (when === 'week') {
      params.push(addDaysISO(today, 7));
      edWhere = `fe.end_date >= $1 AND fe.start_date <= $${params.length}`;
      edOrder = `fe.start_date ASC`;
    } else if (when === 'month') {
      params.push(addDaysISO(today, 30));
      edWhere = `fe.end_date >= $1 AND fe.start_date <= $${params.length}`;
      edOrder = `fe.start_date ASC`;
    } else if (when === 'upcoming') {
      edWhere = `fe.end_date >= $1`;
      edOrder = `fe.start_date ASC`;
    } else {
      edWhere = `true`;
      edOrder = `(fe.end_date < $1), CASE WHEN fe.end_date >= $1 THEN fe.start_date END ASC, fe.start_date DESC`;
    }
    // Date-range filter (optional): applies to the chosen edition
    const range: string[] = [];
    if (q.from && DATE_RE.test(q.from)) {
      params.push(q.from);
      range.push(`fe.end_date >= $${params.length}`);
    }
    if (q.to && DATE_RE.test(q.to)) {
      params.push(q.to);
      range.push(`fe.start_date <= $${params.length}`);
    }
    const rangeSql = range.length ? ` AND ${range.join(' AND ')}` : '';

    const sql = `
      SELECT f.id, f.slug, f.name, f.name_local, f.category, f.description, f.main_day_rule, f.programmes, f.last_verified_at,
             i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type, i.denomination,
             d.id AS district_id, d.slug AS district_slug, d.name AS district_name,
             t.id AS taluk_id, t.slug AS taluk_slug, t.name AS taluk_name,
             ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
             e.fe_id, e.fe_year, e.fe_start_date, e.fe_end_date, e.fe_main_day, e.fe_programmes, e.fe_notes, e.fe_source, e.fe_source_url, e.fe_last_verified_at,
             (SELECT count(*) FROM festival_editions fe2 WHERE fe2.festival_id = f.id)::int AS edition_count,
             p.id AS p_id, p.caption AS p_caption, p.attribution AS p_attribution, p.license AS p_license, p.source_url AS p_source_url,
             p.width AS p_width, p.height AS p_height, p.storage_key AS p_storage_key, p.medium_key AS p_medium_key, p.thumb_key AS p_thumb_key,
             ip.thumb_key AS inst_thumb_key,
             COUNT(*) OVER()::int AS total_count
      FROM festivals f
      JOIN institutions i ON i.id = f.institution_id
      JOIN districts d ON d.id = i.district_id
      LEFT JOIN taluks t ON t.id = i.taluk_id
      JOIN LATERAL (
        SELECT fe.id AS fe_id, fe.year AS fe_year, fe.start_date AS fe_start_date, fe.end_date AS fe_end_date, fe.main_day AS fe_main_day,
               fe.programmes AS fe_programmes, fe.notes AS fe_notes, fe.source AS fe_source, fe.source_url AS fe_source_url, fe.last_verified_at AS fe_last_verified_at
        FROM festival_editions fe
        WHERE fe.festival_id = f.id AND (${edWhere})${rangeSql}
        ORDER BY ${edOrder} LIMIT 1
      ) e ON true
      LEFT JOIN LATERAL (
        SELECT fp.* FROM festival_photos fp WHERE fp.festival_id = f.id AND fp.status = 'published' ORDER BY fp.created_at ASC LIMIT 1
      ) p ON true
      LEFT JOIN LATERAL (
        SELECT ip.thumb_key FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published' ORDER BY ip.is_primary DESC, ip.created_at ASC LIMIT 1
      ) ip ON true
      WHERE ${where.join(' AND ')}
      ORDER BY e.fe_start_date ASC, f.name ASC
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
        category: r.category,
        description: r.description,
        main_day_rule: r.main_day_rule,
        programmes: r.programmes ?? [],
        last_verified_at: r.last_verified_at,
        edition_count: r.edition_count,
        edition: mapEdition('fe_', r),
        institution: {
          id: r.institution_id, slug: r.institution_slug, name: r.institution_name, type: r.institution_type, denomination: r.denomination,
          district: { id: r.district_id, slug: r.district_slug, name: r.district_name },
          taluk: r.taluk_id ? { id: r.taluk_id, slug: r.taluk_slug, name: r.taluk_name } : null,
          latitude: Number(r.latitude), longitude: Number(r.longitude),
          thumb: r.inst_thumb_key ? publicMediaUrl(r.inst_thumb_key) : null,
        },
        photo: r.p_id ? photoJson(r, 'p_') : null,
      })),
    };
  });

  // Calendar — every edition overlapping [from, to]
  fastify.get('/festivals/calendar', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const from = q.from && DATE_RE.test(q.from) ? q.from : todayISO().slice(0, 8) + '01';
    const to = q.to && DATE_RE.test(q.to) ? q.to : addDaysISO(from, 62);
    const params: unknown[] = [from, to];
    const where = [`f.status = 'published'`, `i.status = 'published'`, `fe.end_date >= $1`, `fe.start_date <= $2`];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.district) add('d.slug = ?', q.district);
    if (q.taluk) add('i.taluk_id = ?', clampInt(q.taluk, 0, 0, 1e9));
    if (q.type && ['temple', 'church'].includes(q.type)) add('i.type = ?', q.type);
    if (q.category) {
      const cats = q.category.split(',').filter((c) => (CATEGORIES as readonly string[]).includes(c));
      if (cats.length) add('f.category = ANY(?)', cats);
    }
    const rows = await query(
      `SELECT fe.id AS edition_id, fe.year, fe.start_date, fe.end_date, fe.main_day,
              f.id AS festival_id, f.slug AS festival_slug, f.name AS festival_name, f.category,
              i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type,
              d.slug AS district_slug, d.name AS district_name, t.name AS taluk_name
       FROM festival_editions fe
       JOIN festivals f ON f.id = fe.festival_id
       JOIN institutions i ON i.id = f.institution_id
       JOIN districts d ON d.id = i.district_id
       LEFT JOIN taluks t ON t.id = i.taluk_id
       WHERE ${where.join(' AND ')}
       ORDER BY fe.start_date ASC, f.name ASC LIMIT 600`,
      params,
    );
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      from, to,
      items: rows.map((r: any) => ({
        edition_id: r.edition_id, year: r.year, start_date: isoDate(r.start_date), end_date: isoDate(r.end_date), main_day: isoDate(r.main_day),
        festival_id: r.festival_id, festival_slug: r.festival_slug, festival_name: r.festival_name, category: r.category,
        institution_id: r.institution_id, institution_slug: r.institution_slug, institution_name: r.institution_name, institution_type: r.institution_type,
        district_slug: r.district_slug, district_name: r.district_name, taluk_name: r.taluk_name,
      })),
    };
  });

  // Resolve a single edition (used to prefill correction forms).
  fastify.get('/festivals/editions/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) throw new HttpError(404, 'Edition not found', 'not_found');
    const row = await one<any>(
      `SELECT fe.id, fe.year, fe.start_date, fe.end_date, fe.main_day, fe.notes, fe.programmes, fe.source, fe.source_url,
              f.id AS festival_id, f.slug AS festival_slug, f.name AS festival_name, f.category,
              i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name
       FROM festival_editions fe
       JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
       JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
       WHERE fe.id = $1`,
      [id],
    );
    if (!row) throw new HttpError(404, 'Edition not found', 'not_found');
    reply.header('Cache-Control', 'public, max-age=30');
    return {
      id: row.id, year: row.year, start_date: isoDate(row.start_date), end_date: isoDate(row.end_date), main_day: isoDate(row.main_day),
      notes: row.notes, programmes: row.programmes ?? [], source: row.source, source_url: row.source_url,
      festival: { id: row.festival_id, slug: row.festival_slug, name: row.festival_name, category: row.category },
      institution: { id: row.institution_id, slug: row.institution_slug, name: row.institution_name },
    };
  });

  fastify.get('/festivals/:idOrSlug', async (req, reply) => {
    const { idOrSlug } = req.params as { idOrSlug: string };
    const byId = UUID_RE.test(idOrSlug);
    const today = todayISO();
    const f = await one(
      `SELECT f.*, i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.name_local AS institution_name_local,
              i.type AS institution_type, i.denomination, i.address AS institution_address, i.slug AS institution_slug,
              d.slug AS district_slug, d.name AS district_name, t.slug AS taluk_slug, t.name AS taluk_name,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
              (SELECT ip.thumb_key FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published' ORDER BY ip.is_primary DESC, ip.created_at ASC LIMIT 1) AS inst_thumb_key
       FROM festivals f
       JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
       JOIN districts d ON d.id = i.district_id
       LEFT JOIN taluks t ON t.id = i.taluk_id
       WHERE f.status = 'published' AND ${byId ? 'f.id = $1' : 'f.slug = $1'}`,
      [idOrSlug],
    );
    if (!f) throw new HttpError(404, 'Festival not found', 'not_found');
    const [editions, photos, siblings] = await Promise.all([
      query(`SELECT * FROM festival_editions WHERE festival_id = $1 ORDER BY start_date DESC`, [f.id]),
      query(`SELECT * FROM festival_photos WHERE festival_id = $1 AND status = 'published' ORDER BY created_at ASC`, [f.id]),
      query(
        `SELECT f.id, f.slug, f.name, f.category,
                (SELECT min(fe.start_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= $2) AS next_start
         FROM festivals f WHERE f.institution_id = $1 AND f.id <> $3 AND f.status = 'published' ORDER BY next_start NULLS LAST, f.name`,
        [f.institution_id, today, f.id],
      ),
    ]);
    const mapped = editions.map((e: any) => ({
      id: e.id, year: e.year, start_date: isoDate(e.start_date) ?? '', end_date: isoDate(e.end_date) ?? '', main_day: isoDate(e.main_day),
      programmes: e.programmes ?? [], notes: e.notes, source: e.source, source_url: e.source_url, last_verified_at: e.last_verified_at,
    }));
    const upcoming = mapped.filter((e) => e.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date));
    const past = mapped.filter((e) => e.end_date < today).sort((a, b) => b.start_date.localeCompare(a.start_date));

    reply.header('Cache-Control', 'public, max-age=30');
    return {
      id: f.id, slug: f.slug, name: f.name, name_local: f.name_local, category: f.category,
      description: f.description, main_day_rule: f.main_day_rule, programmes: f.programmes ?? [],
      last_verified_at: f.last_verified_at, created_at: f.created_at, updated_at: f.updated_at,
      institution: {
        id: f.institution_id, slug: f.institution_slug, name: f.institution_name, name_local: f.institution_name_local,
        type: f.institution_type, denomination: f.denomination, address: f.institution_address,
        district: { slug: f.district_slug, name: f.district_name }, taluk: f.taluk_id ? { slug: f.taluk_slug, name: f.taluk_name } : null,
        latitude: Number(f.latitude), longitude: Number(f.longitude),
        thumb: f.inst_thumb_key ? publicMediaUrl(f.inst_thumb_key) : null,
      },
      upcoming_editions: upcoming,
      past_editions: past,
      editions: mapped,
      photos: photos.map((p: any) => photoJson(p)),
      siblings: siblings.map((s: any) => ({ id: s.id, slug: s.slug, name: s.name, category: s.category, next_start: isoDate(s.next_start) })),
    };
  });
};
