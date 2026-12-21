import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
for (const q of ['Attukal','Vadakkunnathan','Sabarimala','Kalpathy','Manarcad','Parumala','Chettikulangara','Arthunkal','Guruvayur','Chottanikkara']) {
  const r = await pool.query(`SELECT id, slug, name, type, source, wikidata_qid, ST_Y(location::geometry) lat, ST_X(location::geometry) lon FROM institutions WHERE name ILIKE $1 ORDER BY (source='osm+wikidata') DESC, length(name) LIMIT 5`, ['%'+q+'%']);
  console.log(q, r.rows.map(x=>`${x.name} | ${x.slug} | ${x.type} | ${x.source} | ${x.wikidata_qid} | ${x.lat.toFixed(4)},${x.lon.toFixed(4)}`).join('\n   '));
}
await pool.end();
