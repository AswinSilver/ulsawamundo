import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
for (const q of ['Q3312281','Q1520207','Q4818741','Q6746960','Q13110190','Q7141209','Q5094200']) {
  const r = await pool.query(`SELECT name, slug, type, source, wikidata_qid, osm_id, ST_Y(location::geometry) lat, ST_X(location::geometry) lon, district_id, taluk_id FROM institutions WHERE wikidata_qid = $1`, [q]);
  console.log(q, r.rows);
}
const r = await pool.query(`SELECT name, slug, wikidata_qid, osm_id FROM institutions WHERE name ILIKE '%vadakk%' AND (name ILIKE '%nath%' OR name ILIKE '%nathar%')`);
console.log('more', r.rows);
await pool.end();
