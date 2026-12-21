import type { FastifyPluginAsync } from 'fastify';
import { one, query } from '../../db.js';
import { todayISO } from '../../lib/core.js';
import { publicMediaUrl } from '../../lib/storage.js';

export const dashboardRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/dashboard', async (_req, reply) => {
    const today = todayISO();
    const [totals, submissionStats, pendingByKind, recent, upcoming, byDistrict, byCategory, trend, attempts] = await Promise.all([
      one<any>(`
        SELECT
          (SELECT count(*)::int FROM institutions WHERE status = 'published') AS institutions,
          (SELECT count(*)::int FROM institutions WHERE status = 'published' AND type = 'temple') AS temples,
          (SELECT count(*)::int FROM institutions WHERE status = 'published' AND type = 'church') AS churches,
          (SELECT count(*)::int FROM institutions WHERE status = 'hidden') AS hidden_institutions,
          (SELECT count(*)::int FROM festivals WHERE status = 'published') AS festivals,
          (SELECT count(*)::int FROM festival_editions) AS editions,
          (SELECT count(*)::int FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published' WHERE fe.end_date >= $1) AS upcoming_editions,
          (SELECT count(*)::int FROM districts) AS districts,
          (SELECT count(*)::int FROM taluks) AS taluks,
          (SELECT count(*)::int FROM institution_photos) AS institution_photos,
          (SELECT count(*)::int FROM festival_photos) AS festival_photos`, [today]),
      one<any>(`
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE status = 'pending')::int AS pending,
               count(*) FILTER (WHERE status = 'approved')::int AS approved,
               count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
               count(*) FILTER (WHERE status = 'needs_info')::int AS needs_info,
               count(*) FILTER (WHERE status = 'approved' AND reviewed_at > now() - interval '30 days')::int AS approved_30d
        FROM community_submissions`),
      query<any>(`
        SELECT kind, status, count(*)::int AS n FROM community_submissions
        WHERE status IN ('pending', 'needs_info') GROUP BY kind, status ORDER BY kind, status`),
      query<any>(`
        SELECT s.id, s.reference_code, s.kind, s.status, s.created_at, s.duplicate_score,
               COALESCE(s.payload->>'name', s.payload->>'festival_name', s.payload->>'target_label', 'Contribution') AS title,
               COALESCE(s.payload->>'institution_name', s.payload->>'district_name', s.payload->>'target_label', '') AS subtitle,
               (SELECT count(*)::int FROM submission_photos sp WHERE sp.submission_id = s.id) AS photo_count
        FROM community_submissions s ORDER BY s.created_at DESC LIMIT 8`),
      query<any>(`
        SELECT fe.id AS edition_id, fe.year, fe.start_date, fe.end_date, fe.main_day,
               f.slug AS festival_slug, f.name AS festival_name, f.category,
               i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type,
               d.name AS district_name
        FROM festival_editions fe
        JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
        JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
        JOIN districts d ON d.id = i.district_id
        WHERE fe.end_date >= $1 ORDER BY fe.start_date ASC LIMIT 8`, [today]),
      query<any>(`
        SELECT d.name, d.slug,
               count(i.id) FILTER (WHERE i.status = 'published')::int AS institutions,
               count(i.id) FILTER (WHERE i.status = 'published' AND i.type = 'temple')::int AS temples,
               count(i.id) FILTER (WHERE i.status = 'published' AND i.type = 'church')::int AS churches
        FROM districts d LEFT JOIN institutions i ON i.district_id = d.id
        GROUP BY d.id, d.name, d.slug ORDER BY institutions DESC, d.name`),
      query<any>(`
        SELECT f.category, count(DISTINCT f.id)::int AS festivals,
               (SELECT count(*)::int FROM festival_editions fe2 JOIN festivals f2 ON f2.id = fe2.festival_id WHERE f2.category = f.category AND f2.status = 'published' AND fe2.end_date >= $1) AS upcoming_editions
        FROM festivals f WHERE f.status = 'published' GROUP BY f.category ORDER BY festivals DESC`, [today]),
      query<any>(`
        WITH days AS (SELECT generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - 13, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day')::date AS d)
        SELECT to_char(days.d, 'YYYY-MM-DD') AS day,
               count(s.id)::int AS received,
               count(s.id) FILTER (WHERE s.status = 'approved')::int AS approved
        FROM days LEFT JOIN community_submissions s ON (s.created_at AT TIME ZONE 'Asia/Kolkata')::date = days.d
        GROUP BY days.d ORDER BY days.d`),
      one<any>(`
        SELECT count(*)::int AS failed_24h FROM admin_login_attempts WHERE success = false AND created_at > now() - interval '24 hours'`),
    ]);
    const pendingTotal = (submissionStats?.pending ?? 0) + (submissionStats?.needs_info ?? 0);
    reply.header('Cache-Control', 'no-store');
    return {
      today,
      totals: { ...totals, pending_submissions: pendingTotal, failed_admin_logins_24h: attempts?.failed_24h ?? 0 },
      submissions: submissionStats,
      queue: pendingByKind,
      recent_submissions: recent.map((r: any) => ({
        ...r,
        title: r.title,
        media: r.photo_count ? null : null,
      })),
      upcoming: upcoming.map((r: any) => ({ ...r, end_date: r.end_date, start_date: r.start_date, main_day: r.main_day })),
      by_district: byDistrict,
      by_category: byCategory,
      trend,
    };
  });

  // Tiny helper for the admin UI: public URL for a published storage key (seed previews etc.)
  fastify.get('/media-url', async (req) => {
    const key = String((req.query as { key?: string }).key ?? '').replace(/^\/+/, '');
    if (!key || key.length > 300 || key.includes('..') || key.includes('\\') || key.startsWith('staging/') || !/^[A-Za-z0-9._/-]+$/.test(key)) {
      return { url: null };
    }
    return { url: publicMediaUrl(key) };
  });
};
