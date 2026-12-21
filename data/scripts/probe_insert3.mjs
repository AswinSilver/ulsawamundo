import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
const rec = [{ slug: 'test-x', name: 'Test Temple', name_local: null, type: 'temple', denomination: null, address: null, latitude: 10.5276, longitude: 76.2144, description: null, history: null, website: null, phone: null, osm_id: 'node/1', wikidata_qid: null, source: 'osm', source_url: null }];
console.log('rec', (await pool.query(`SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(slug text, name text, latitude double precision, longitude double precision)`, [JSON.stringify(rec)])).rows);
console.log('pts', (await pool.query(`WITH rec AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(slug text, name text, latitude double precision, longitude double precision)), pts AS (SELECT rec.*, ST_SetSRID(ST_MakePoint(latitude, longitude), 4326) AS geom FROM rec) SELECT slug, latitude, longitude, ST_AsText(geom) FROM pts`, [JSON.stringify(rec)])).rows);
console.log('contains', (await pool.query(`WITH rec AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(slug text, name text, latitude double precision, longitude double precision)), pts AS (SELECT rec.*, ST_SetSRID(ST_MakePoint(latitude, longitude), 4326) AS geom FROM rec) SELECT count(*) FROM districts dd, pts WHERE ST_Contains(dd.boundary, pts.geom)`, [JSON.stringify(rec)])).rows);
await pool.end();
