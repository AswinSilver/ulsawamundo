import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
const rec = [{ slug: 'test-x', name: 'Test Temple', name_local: null, type: 'temple', denomination: null, address: null, latitude: 9.5, longitude: 76.3, description: null, history: null, website: null, phone: null, osm_id: 'node/1', wikidata_qid: null, source: 'osm', source_url: null }];
const sql = `WITH rec AS (
  SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(
    slug text, name text, name_local text, type text, denomination text, address text,
    latitude double precision, longitude double precision, description text, history text,
    website text, phone text, osm_id text, wikidata_qid text, source text, source_url text)
), pts AS (
  SELECT rec.*, ST_SetSRID(ST_MakePoint(latitude, longitude), 4326) AS geom FROM rec
), located AS (
  SELECT pts.*, d.id AS district_id,
         (SELECT t.id FROM taluks t WHERE t.district_id = d.id
           ORDER BY (ST_Contains(t.boundary, pts.geom)) DESC, ST_Distance(t.boundary, pts.geom) ASC LIMIT 1) AS taluk_id
  FROM pts
  JOIN LATERAL (
    SELECT dd.id FROM districts dd
    WHERE ST_Contains(dd.boundary, pts.geom)
       OR (NOT EXISTS (SELECT 1 FROM districts d2 WHERE ST_Contains(d2.boundary, pts.geom))
           AND ST_DWithin(dd.boundary::geography, pts.geom::geography, 5000))
    ORDER BY ST_Contains(dd.boundary, pts.geom) DESC, ST_Distance(dd.boundary, pts.geom) ASC
    LIMIT 1
  ) d ON true
)
SELECT * FROM located`;
try { console.log((await pool.query(sql, [JSON.stringify(rec)])).rows); } catch (e) { console.error('ERR', e.message, e.code, e.where); }
console.log((await pool.query(`SELECT id, name, ST_GeometryType(boundary) t, ST_SRID(boundary) s FROM districts LIMIT 2`)).rows);
await pool.end();
