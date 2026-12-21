import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
for (const q of ['Vadakk%','Viswanath%','Kalpathy%','Kasi Viswanatha%','Thrissur%Shiva%']) {
  const r = await pool.query(`SELECT name, slug, type, source, wikidata_qid, osm_id, ST_Y(location::geometry) lat, ST_X(location::geometry) lon FROM institutions WHERE name ILIKE $1 ORDER BY (wikidata_qid IS NOT NULL) DESC, length(name) LIMIT 8`, [q]);
  console.log(q, '\n  ' + r.rows.map(x=>`${x.name} | ${x.slug} | ${x.source} | ${x.wikidata_qid} | ${x.osm_id} | ${x.lat.toFixed(4)},${x.lon.toFixed(4)}`).join('\n  '));
}
await pool.end();
