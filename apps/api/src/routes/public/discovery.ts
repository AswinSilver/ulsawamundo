import type { FastifyPluginAsync } from 'fastify';
import { query, one } from '../../db.js';
import { addDaysISO, clampInt, isoDate, todayISO } from '../../lib/core.js';
import { publicMediaUrl } from '../../lib/storage.js';
import { CATEGORIES } from '../../lib/schemas.js';

export const discoveryRoutes: FastifyPluginAsync = async (fastify) => {
  // Home page / dashboard summary of what's on across Kerala
  fastify.get('/discovery/overview', async (_req, reply) => {
    const today = todayISO();
    const weekEnd = addDaysISO(today, 7);
    const monthEnd = addDaysISO(today, 30);
    const [counts, todayCount, weekCount, monthCount, categoryRows, upcoming, monthly] = await Promise.all([
      one(`
        SELECT
          (SELECT count(*)::int FROM institutions WHERE status = 'published') AS institutions,
          (SELECT count(*)::int FROM institutions WHERE status = 'published' AND type = 'temple') AS temples,
          (SELECT count(*)::int FROM institutions WHERE status = 'published' AND type = 'church') AS churches,
          (SELECT count(*)::int FROM festivals WHERE status = 'published') AS festivals,
          (SELECT count(*)::int FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published' WHERE fe.end_date >= $1) AS upcoming_editions,
          (SELECT count(*)::int FROM districts) AS districts,
          (SELECT count(*)::int FROM taluks) AS taluks`, [today]),
      one(`SELECT count(*)::int AS n FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id JOIN institutions i ON i.id = f.institution_id WHERE f.status = 'published' AND i.status = 'published' AND fe.start_date <= $1 AND fe.end_date >= $1`, [today]),
      one(`SELECT count(*)::int AS n FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id JOIN institutions i ON i.id = f.institution_id WHERE f.status = 'published' AND i.status = 'published' AND fe.end_date >= $1 AND fe.start_date <= $2`, [today, weekEnd]),
      one(`SELECT count(*)::int AS n FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id JOIN institutions i ON i.id = f.institution_id WHERE f.status = 'published' AND i.status = 'published' AND fe.end_date >= $1 AND fe.start_date <= $2`, [today, monthEnd]),
      query(`SELECT f.category, count(DISTINCT f.id)::int AS festivals,
                    (SELECT count(*)::int FROM festival_editions fe2 JOIN festivals f2 ON f2.id = fe2.festival_id JOIN institutions i2 ON i2.id = f2.institution_id WHERE f2.category = f.category AND f2.status = 'published' AND i2.status = 'published' AND fe2.end_date >= $1) AS upcoming_editions
             FROM festivals f JOIN institutions i ON i.id = f.institution_id
             WHERE f.status = 'published' AND i.status = 'published' GROUP BY f.category ORDER BY festivals DESC`, [today]),
      query(`
        SELECT fe.id AS edition_id, fe.year, fe.start_date, fe.end_date, fe.main_day,
               f.id AS festival_id, f.slug AS festival_slug, f.name AS festival_name, f.category,
               i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type,
               d.slug AS district_slug, d.name AS district_name, t.name AS taluk_name,
               fp.thumb_key AS photo_thumb, fp.medium_key AS photo_medium, fp.storage_key AS photo_full,
               ip.thumb_key AS inst_thumb
        FROM festival_editions fe
        JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
        JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
        JOIN districts d ON d.id = i.district_id
        LEFT JOIN taluks t ON t.id = i.taluk_id
        LEFT JOIN LATERAL (SELECT * FROM festival_photos fp WHERE fp.festival_id = f.id AND fp.status = 'published' ORDER BY fp.created_at ASC LIMIT 1) fp ON true
        LEFT JOIN LATERAL (SELECT * FROM institution_photos ip2 WHERE ip2.institution_id = i.id AND ip2.status = 'published' ORDER BY ip2.is_primary DESC, ip2.created_at ASC LIMIT 1) ip ON true
        WHERE fe.end_date >= $1
        ORDER BY fe.start_date ASC, fe.end_date ASC LIMIT 6`, [today]),
      // Next 6 calendar months of celebration volume (by start date)
      query(`
        WITH months AS (
          SELECT generate_series(date_trunc('month', $1::date), date_trunc('month', $1::date) + interval '5 months', interval '1 month')::date AS m
        )
        SELECT to_char(m, 'YYYY-MM') AS month,
               to_char(m, 'Mon YYYY') AS label,
               (SELECT count(*)::int FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
                 JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
                 WHERE fe.start_date >= m AND fe.start_date < (m + interval '1 month')::date) AS editions
        FROM months ORDER BY m`, [today]),
    ]);
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      today,
      totals: counts,
      windows: {
        today: todayCount?.n ?? 0,
        week: weekCount?.n ?? 0,
        month: monthCount?.n ?? 0,
        upcoming: counts?.upcoming_editions ?? 0,
      },
      categories: categoryRows,
      upcoming: upcoming.map((r: any) => ({
        edition_id: r.edition_id, year: r.year, start_date: isoDate(r.start_date), end_date: isoDate(r.end_date), main_day: isoDate(r.main_day),
        festival_id: r.festival_id, festival_slug: r.festival_slug, festival_name: r.festival_name, category: r.category,
        institution_id: r.institution_id, institution_slug: r.institution_slug, institution_name: r.institution_name, institution_type: r.institution_type,
        district_slug: r.district_slug, district_name: r.district_name, taluk_name: r.taluk_name,
        photo: r.photo_medium ? { thumb: publicMediaUrl(r.photo_thumb), medium: publicMediaUrl(r.photo_medium), full: publicMediaUrl(r.photo_full) }
          : r.inst_thumb ? { thumb: publicMediaUrl(r.inst_thumb), medium: publicMediaUrl(r.inst_thumb.replace('thumb.webp', 'medium.webp')), full: publicMediaUrl(r.inst_thumb.replace('thumb.webp', 'full.webp')) } : null,
      })),
      monthly,
    };
  });

  // Chronological "Upcoming in Kerala" feed
  fastify.get('/discovery/upcoming', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const today = todayISO();
    const limit = clampInt(q.limit, 20, 1, 100);
    const offset = clampInt(q.offset, 0, 0, 100000);
    const params: unknown[] = [today];
    const where: string[] = [`fe.end_date >= $1`, `f.status = 'published'`, `i.status = 'published'`];
    const add = (sql: string, val: unknown) => {
      params.push(val);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.days) {
      const days = clampInt(q.days, 30, 1, 366);
      params.push(addDaysISO(today, days));
      where.push(`fe.start_date <= $${params.length}`);
    }
    if (q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from)) add('fe.end_date >= ?', q.from);
    if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) add('fe.start_date <= ?', q.to);
    if (q.district) add('d.slug = ?', q.district);
    if (q.taluk) add('i.taluk_id = ?', clampInt(q.taluk, 0, 0, 1e9));
    if (q.type && ['temple', 'church'].includes(q.type)) add('i.type = ?', q.type);
    if (q.category) {
      const cats = q.category.split(',').filter((c) => (CATEGORIES as readonly string[]).includes(c));
      if (cats.length) add('f.category = ANY(?)', cats);
    }
    const rows = await query(
      `SELECT fe.id AS edition_id, fe.year, fe.start_date, fe.end_date, fe.main_day, fe.programmes AS edition_programmes, fe.notes,
              f.id AS festival_id, f.slug AS festival_slug, f.name AS festival_name, f.category, f.description, f.main_day_rule,
              i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type,
              d.slug AS district_slug, d.name AS district_name, t.slug AS taluk_slug, t.name AS taluk_name,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
              fp.thumb_key AS photo_thumb, fp.medium_key AS photo_medium, fp.storage_key AS photo_full, fp.attribution AS photo_attribution, fp.license AS photo_license,
              ip.thumb_key AS inst_thumb,
              COUNT(*) OVER()::int AS total_count
       FROM festival_editions fe
       JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
       JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
       JOIN districts d ON d.id = i.district_id
       LEFT JOIN taluks t ON t.id = i.taluk_id
       LEFT JOIN LATERAL (SELECT * FROM festival_photos fp WHERE fp.festival_id = f.id AND fp.status = 'published' ORDER BY fp.created_at ASC LIMIT 1) fp ON true
       LEFT JOIN LATERAL (SELECT * FROM institution_photos ip2 WHERE ip2.institution_id = i.id AND ip2.status = 'published' ORDER BY ip2.is_primary DESC, ip2.created_at ASC LIMIT 1) ip ON true
       WHERE ${where.join(' AND ')}
       ORDER BY fe.start_date ASC, fe.end_date ASC, f.name ASC
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    reply.header('Cache-Control', 'public, max-age=30');
    return {
      total: rows.length ? rows[0].total_count : 0,
      limit,
      offset,
      today,
      items: rows.map((r: any) => ({
        edition_id: r.edition_id, year: r.year, start_date: isoDate(r.start_date), end_date: isoDate(r.end_date), main_day: isoDate(r.main_day),
        notes: r.notes,
        festival_id: r.festival_id, festival_slug: r.festival_slug, festival_name: r.festival_name, category: r.category,
        description: r.description, main_day_rule: r.main_day_rule,
        institution_id: r.institution_id, institution_slug: r.institution_slug, institution_name: r.institution_name, institution_type: r.institution_type,
        district_slug: r.district_slug, district_name: r.district_name, taluk_slug: r.taluk_slug, taluk_name: r.taluk_name,
        latitude: Number(r.latitude), longitude: Number(r.longitude),
        photo: r.photo_medium ? { thumb: publicMediaUrl(r.photo_thumb), medium: publicMediaUrl(r.photo_medium), full: publicMediaUrl(r.photo_full), attribution: r.photo_attribution, license: r.photo_license }
          : r.inst_thumb ? { thumb: publicMediaUrl(r.inst_thumb), medium: publicMediaUrl(r.inst_thumb.replace('thumb.webp', 'medium.webp')), full: publicMediaUrl(r.inst_thumb.replace('thumb.webp', 'full.webp')) } : null,
      })),
    };
  });

  // Community photo gallery — real, attributed festival photos for the home page
  fastify.get('/discovery/photos', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = clampInt(q.limit, 24, 1, 48);
    const rows = await query(
      `WITH ranked AS (
         SELECT fp.id, fp.width, fp.height, fp.caption, fp.attribution, fp.license, fp.source_url,
                fp.thumb_key, fp.medium_key, fp.storage_key, fp.created_at,
                f.slug AS festival_slug, f.name AS festival_name, f.category,
                i.name AS institution_name,
                d.slug AS district_slug, d.name AS district_name,
                ROW_NUMBER() OVER (
                  PARTITION BY fp.festival_id
                  ORDER BY fp.created_at ASC, fp.storage_key ASC
                )::int AS rn
         FROM festival_photos fp
         JOIN festivals f ON f.id = fp.festival_id AND f.status = 'published'
         JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
         JOIN districts d ON d.id = i.district_id
         WHERE fp.status = 'published'
       )
       SELECT *, COUNT(*) OVER()::int AS total_count
       FROM ranked
       ORDER BY rn ASC, created_at ASC, storage_key ASC
       LIMIT ${limit}`,
    );
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      total: rows.length ? rows[0].total_count : 0,
      items: rows.map((r: any) => ({
        id: r.id,
        caption: r.caption,
        attribution: r.attribution,
        license: r.license,
        source_url: r.source_url,
        width: r.width,
        height: r.height,
        thumb: publicMediaUrl(r.thumb_key),
        medium: publicMediaUrl(r.medium_key),
        full: publicMediaUrl(r.storage_key),
        festival_slug: r.festival_slug,
        festival_name: r.festival_name,
        category: r.category,
        institution_name: r.institution_name,
        district_slug: r.district_slug,
        district_name: r.district_name,
      })),
    };
  });

  // Unified search across institutions, festivals, districts and taluks
  fastify.get('/search', async (req, reply) => {
    const q = ((req.query as { q?: string }).q ?? '').trim().slice(0, 80);
    if (q.length < 2) return { query: q, institutions: [], festivals: [], districts: [], taluks: [] };
    const today = todayISO();
    const [institutions, festivals, districts, taluks] = await Promise.all([
      query(
        `SELECT i.id, i.slug, i.name, i.name_local, i.type, d.name AS district_name, d.slug AS district_slug, t.name AS taluk_name,
                GREATEST(similarity(i.name, $1), similarity(COALESCE(i.name_local, ''), $1)) AS score
         FROM institutions i JOIN districts d ON d.id = i.district_id LEFT JOIN taluks t ON t.id = i.taluk_id
         WHERE i.status = 'published' AND (i.name ILIKE '%' || $1 || '%' OR COALESCE(i.name_local, '') ILIKE '%' || $1 || '%' OR similarity(i.name, $1) > 0.3)
         ORDER BY (i.name ILIKE $1 || '%') DESC, score DESC, i.name LIMIT 12`, [q]),
      query(
        `SELECT f.id, f.slug, f.name, f.category, i.name AS institution_name, d.name AS district_name,
                (SELECT min(fe.start_date) FROM festival_editions fe WHERE fe.festival_id = f.id AND fe.end_date >= $2) AS next_start,
                GREATEST(similarity(f.name, $1), similarity(i.name, $1)) AS score
         FROM festivals f JOIN institutions i ON i.id = f.institution_id AND i.status = 'published' JOIN districts d ON d.id = i.district_id
         WHERE f.status = 'published' AND (f.name ILIKE '%' || $1 || '%' OR i.name ILIKE '%' || $1 || '%' OR similarity(f.name, $1) > 0.35)
         ORDER BY score DESC, f.name LIMIT 8`, [q, today]),
      query(`SELECT id, slug, name FROM districts WHERE name ILIKE '%' || $1 || '%' ORDER BY name LIMIT 5`, [q]),
      query(`SELECT t.id, t.slug, t.name, d.slug AS district_slug, d.name AS district_name FROM taluks t JOIN districts d ON d.id = t.district_id WHERE t.name ILIKE '%' || $1 || '%' ORDER BY t.name LIMIT 6`, [q]),
    ]);
    reply.header('Cache-Control', 'public, max-age=30');
    return { query: q, institutions, festivals, districts, taluks };
  });
};
