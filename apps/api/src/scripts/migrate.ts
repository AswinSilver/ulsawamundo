import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { pool } from '../db.js';

async function main() {
  const dir = path.join(config.apiRoot, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const applied = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const file of files) {
      if (applied.has(file)) { console.log(`= ${file} (already applied)`); continue; }
      console.log(`→ applying ${file}`);
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
    const postgis = await client.query(`SELECT PostGIS_Lib_Version() AS v`);
    console.log(`Migrations complete. PostGIS ${postgis.rows[0].v}`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
