import pg from 'pg';
const pool = new pg.Pool({ connectionString: 'postgres://ulsavam:ulsavam@127.0.0.1:5433/ulsavam_kerala' });
for (const [lat, lon] of [[10.5276, 76.2144], [9.5916, 76.5222], [9.5, 76.3]]) {
  console.log(lat, lon, (await pool.query(`SELECT name, ST_Contains(boundary, ST_SetSRID(ST_MakePoint($2,$1),4326)) c, ST_Distance(boundary, ST_SetSRID(ST_MakePoint($2,$1),4326)) d, ST_IsValid(boundary) v, ST_XMin(boundary) xmin, ST_XMax(boundary) xmax, ST_YMin(boundary) ymin, ST_YMax(boundary) ymax FROM districts ORDER BY d LIMIT 3`, [lat, lon])).rows);
}
await pool.end();
