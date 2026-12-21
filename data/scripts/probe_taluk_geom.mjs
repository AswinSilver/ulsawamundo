import pg from 'pg';
import fs from 'node:fs';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
const g = JSON.parse(fs.readFileSync('data/raw/geo/taluk.geojson', 'utf8'));
const types = {};
for (const f of g.features) {
  const r = await pool.query(`SELECT ST_GeometryType(ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)), 3))) t, ST_SRID(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) s, ST_NDims(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) d`, [JSON.stringify(f.geometry)]);
  const k = r.rows[0].t + ' srid=' + r.rows[0].s + ' ndims=' + r.rows[0].d;
  types[k] = (types[k] || 0) + 1;
  if (!/MultiPolygon srid=4326 ndims=2/.test(k)) console.log(f.properties.TALUK, f.properties.DISTRICT, k, JSON.stringify(f.geometry).slice(0, 80));
}
console.log(types);
console.log((await pool.query("SELECT count(*) FROM districts")).rows);
await pool.end();
