import type { FastifyPluginAsync } from 'fastify';
import { query, one } from '../../db.js';
import { HttpError, todayISO } from '../../lib/core.js';
import { publicMediaUrl } from '../../lib/storage.js';

const NEXT_EDITION_SQL = `
  SELECT jsonb_build_object(
    'festival_id', f.id, 'festival_slug', f.slug, 'festival_name', f.name, 'category', f.category,
    'institution_id', i.id, 'institution_slug', i.slug, 'institution_name', i.name, 'institution_type', i.type,
    'start_date', fe.start_date, 'end_date', fe.end_date, 'main_day', fe.main_day,
    'district_slug', dx.slug, 'district_name', dx.name,
    'taluk_slug', tx.slug, 'taluk_name', tx.name
  )
  FROM festival_editions fe
  JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
  JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
  JOIN districts dx ON dx.id = i.district_id
  LEFT JOIN taluks tx ON tx.id = i.taluk_id
  WHERE fe.end_date >= $1`;

function districtFeature(row: any) {
  return {
    type: 'Feature' as const,
    id: row.id,
    geometry: row.geometry,
    properties: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      name_ml: row.name_ml,
      headquarters: row.headquarters,
      area_km2: row.area_km2 === null ? null : Number(row.area_km2),
      description: row.description,
      centroid: row.centroid.coordinates,
      counts: {
        temples: Number(row.temples),
        churches: Number(row.churches),
        institutions: Number(row.institutions),
        festivals: Number(row.festivals),
        upcoming_editions: Number(row.upcoming_editions),
      },
      next_edition: row.next_edition ?? null,
    },
  };
}

function talukFeature(row: any) {
  return {
    type: 'Feature' as const,
    id: row.id,
    geometry: row.geometry,
    properties: {
      id: row.id,
      district_id: row.district_id,
      district_slug: row.district_slug,
      slug: row.slug,
      name: row.name,
      area_km2: row.area_km2 === null ? null : Number(row.area_km2),
      centroid: row.centroid.coordinates,
      counts: {
        temples: Number(row.temples),
        churches: Number(row.churches),
        institutions: Number(row.institutions),
        festivals: Number(row.festivals),
        upcoming_editions: Number(row.upcoming_editions),
      },
      next_edition: row.next_edition ?? null,
    },
  };
}

const DISTRICT_BASE_SQL = `
  SELECT d.id, d.slug, d.name, d.name_ml, d.headquarters, d.area_km2, d.description,
         ST_AsGeoJSON(d.boundary)::jsonb AS geometry,
         jsonb_build_object('type', 'Point', 'coordinates', jsonb_build_array(ST_X(d.centroid::geometry), ST_Y(d.centroid::geometry))) AS centroid,
         COALESCE(ic.temples, 0) AS temples, COALESCE(ic.churches, 0) AS churches, COALESCE(ic.institutions, 0) AS institutions,
         COALESCE(fc.festivals, 0) AS festivals, COALESCE(fc.upcoming_editions, 0) AS upcoming_editions, fc.next_edition AS next_edition
  FROM districts d
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE i.type = 'temple') AS temples,
           count(*) FILTER (WHERE i.type = 'church') AS churches,
           count(*) AS institutions
    FROM institutions i WHERE i.district_id = d.id AND i.status = 'published'
  ) ic ON true
  LEFT JOIN LATERAL (
    SELECT count(DISTINCT f.id) AS festivals,
           count(fe.id) FILTER (WHERE fe.end_date >= $1) AS upcoming_editions,
           (${NEXT_EDITION_SQL} AND i.district_id = d.id ORDER BY fe.start_date ASC LIMIT 1) AS next_edition
    FROM festivals f
    JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
    LEFT JOIN festival_editions fe ON fe.festival_id = f.id
    WHERE i.district_id = d.id AND f.status = 'published'
  ) fc ON true`;

const TALUK_BASE_SQL = `
  SELECT t.id, t.district_id, t.slug, t.name, t.area_km2, d.slug AS district_slug,
         ST_AsGeoJSON(t.boundary)::jsonb AS geometry,
         jsonb_build_object('type', 'Point', 'coordinates', jsonb_build_array(ST_X(t.centroid::geometry), ST_Y(t.centroid::geometry))) AS centroid,
         COALESCE(ic.temples, 0) AS temples, COALESCE(ic.churches, 0) AS churches, COALESCE(ic.institutions, 0) AS institutions,
         COALESCE(fc.festivals, 0) AS festivals, COALESCE(fc.upcoming_editions, 0) AS upcoming_editions, fc.next_edition AS next_edition
  FROM taluks t
  JOIN districts d ON d.id = t.district_id
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE i.type = 'temple') AS temples,
           count(*) FILTER (WHERE i.type = 'church') AS churches,
           count(*) AS institutions
    FROM institutions i WHERE i.taluk_id = t.id AND i.status = 'published'
  ) ic ON true
  LEFT JOIN LATERAL (
    SELECT count(DISTINCT f.id) AS festivals,
           count(fe.id) FILTER (WHERE fe.end_date >= $1) AS upcoming_editions,
           (${NEXT_EDITION_SQL} AND i.taluk_id = t.id ORDER BY fe.start_date ASC LIMIT 1) AS next_edition
    FROM festivals f
    JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
    LEFT JOIN festival_editions fe ON fe.festival_id = f.id
    WHERE i.taluk_id = t.id AND f.status = 'published'
  ) fc ON true`;

export const geoRoutes: FastifyPluginAsync = async (fastify) => {
  // Level 1 — all 14 districts as a GeoJSON FeatureCollection with live counts
  fastify.get('/geo/districts', async (_req, reply) => {
    const today = todayISO();
    const rows = await query(`${DISTRICT_BASE_SQL} ORDER BY d.name`, [today]);
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      type: 'FeatureCollection',
      generated_at: new Date().toISOString(),
      features: rows.map(districtFeature),
    };
  });

  // Level 2 — a single district with its real taluk boundaries, counts and upcoming celebrations
  fastify.get('/geo/districts/:slug', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const today = todayISO();
    const rows = await query(`${DISTRICT_BASE_SQL} WHERE d.slug = $2`, [today, slug]);
    if (!rows.length) throw new HttpError(404, 'District not found', 'not_found');
    const district = districtFeature(rows[0]);

    const talukRows = await query(`${TALUK_BASE_SQL} WHERE t.district_id = $2 ORDER BY t.name`, [today, rows[0].id]);
    const upcoming = await query(
      `SELECT fe.id AS edition_id, fe.year, fe.start_date, fe.end_date, fe.main_day,
              f.id AS festival_id, f.slug AS festival_slug, f.name AS festival_name, f.category,
              i.id AS institution_id, i.slug AS institution_slug, i.name AS institution_name, i.type AS institution_type,
              t.name AS taluk_name, t.slug AS taluk_slug
       FROM festival_editions fe
       JOIN festivals f ON f.id = fe.festival_id AND f.status = 'published'
       JOIN institutions i ON i.id = f.institution_id AND i.status = 'published'
       JOIN districts d ON d.id = i.district_id
       LEFT JOIN taluks t ON t.id = i.taluk_id
       WHERE d.slug = $1 AND fe.end_date >= $2
       ORDER BY fe.start_date ASC LIMIT 8`,
      [slug, today],
    );
    const institutions = await query(
      `SELECT i.id, i.slug, i.name, i.type, COALESCE(t.name, '') AS taluk_name, COALESCE(t.slug, '') AS taluk_slug
       FROM institutions i LEFT JOIN taluks t ON t.id = i.taluk_id
       WHERE i.district_id = $1 AND i.status = 'published' ORDER BY i.name LIMIT 12`,
      [rows[0].id],
    );
    // Lightweight coordinates for every published institution in the district (used for the clustered explorer map).
    const points = await query(
      `SELECT i.id, i.slug, i.name, i.type, ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude
       FROM institutions i WHERE i.district_id = $1 AND i.status = 'published' ORDER BY i.name`,
      [rows[0].id],
    );
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      district,
      taluks: { type: 'FeatureCollection', features: talukRows.map(talukFeature) },
      upcoming,
      institutions,
      points: points.map((p: any) => ({
        id: p.id, slug: p.slug, name: p.name, type: p.type,
        latitude: Number(p.latitude), longitude: Number(p.longitude),
      })),
    };
  });

  // Level 3 — a taluk: boundary, stats and the published institutions that have at least one published festival
  fastify.get('/geo/taluks/:id', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid taluk id', 'bad_request');
    const today = todayISO();
    const rows = await query(`${TALUK_BASE_SQL} WHERE t.id = $2`, [today, id]);
    if (!rows.length) throw new HttpError(404, 'Taluk not found', 'not_found');
    const taluk = talukFeature(rows[0]);
    const districtRow = await one(`SELECT id, slug, name FROM districts WHERE id = $1`, [rows[0].district_id]);
    const institutions = await query(
      `SELECT i.id, i.slug, i.name, i.name_local, i.type, i.denomination, i.address,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
              (SELECT count(*) FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published') AS festival_count,
              (SELECT ip.thumb_key FROM institution_photos ip WHERE ip.institution_id = i.id AND ip.status = 'published'
                ORDER BY ip.is_primary DESC, ip.created_at ASC LIMIT 1) AS primary_thumb_key,
              ne.next_edition
       FROM institutions i
       LEFT JOIN LATERAL (
         SELECT jsonb_build_object('id', fe.id, 'year', fe.year, 'main_day', fe.main_day,
           'festival_id', f.id, 'festival_slug', f.slug, 'festival_name', f.name, 'category', f.category,
           'start_date', fe.start_date, 'end_date', fe.end_date) AS next_edition
         FROM festivals f JOIN festival_editions fe ON fe.festival_id = f.id
         WHERE f.institution_id = i.id AND f.status = 'published' AND fe.end_date >= $2
         ORDER BY fe.start_date ASC LIMIT 1
       ) ne ON true
       WHERE i.taluk_id = $1 AND i.status = 'published'
         AND EXISTS (SELECT 1 FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published')
       ORDER BY i.name`,
      [id, today],
    );
    reply.header('Cache-Control', 'public, max-age=60');
    return {
      taluk,
      district: districtRow,
      institutions: institutions.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        name_local: r.name_local,
        type: r.type,
        denomination: r.denomination,
        address: r.address,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        festival_count: Number(r.festival_count),
        primary_photo: r.primary_thumb_key ? { thumb: publicMediaUrl(r.primary_thumb_key), medium: publicMediaUrl(r.primary_thumb_key.replace('thumb.webp', 'medium.webp')) } : null,
        next_edition: r.next_edition ?? null,
      })),
    };
  });

  // Lightweight list of districts + taluks used to populate selectors in forms
  fastify.get('/geo/divisions', async (_req, reply) => {
    const districts = await query(`SELECT id, slug, name, name_ml FROM districts ORDER BY name`);
    const taluks = await query(`SELECT id, district_id, slug, name FROM taluks ORDER BY name`);
    reply.header('Cache-Control', 'public, max-age=300');
    return { districts, taluks };
  });
};
