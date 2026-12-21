#!/usr/bin/env node
// Local PostgreSQL 16 + PostGIS runtime manager for development.
// Production deployments should point DATABASE_URL at a managed PostgreSQL/PostGIS service instead.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = path.join(root, '.runtime');
const pgRoot = path.join(runtime, 'pg', 'pgsql');
const bin = path.join(pgRoot, 'bin');
const dataDir = path.join(runtime, 'pgdata');
const logFile = path.join(runtime, 'postgres.log');
const PORT = process.env.PGPORT_LOCAL || '5433';
const DB_NAME = process.env.PGDATABASE_LOCAL || 'ulsavam_kerala';
const DB_USER = process.env.PGUSER_LOCAL || 'ulsavam';

function exe(name) {
  const p = path.join(bin, process.platform === 'win32' ? `${name}.exe` : name);
  if (!fs.existsSync(p)) {
    console.error(`PostgreSQL binary not found at ${p}.\nRun "node scripts/setup-db.mjs" (see README) to download the portable runtime, or install PostgreSQL + PostGIS system-wide and set DATABASE_URL.`);
    process.exit(1);
  }
  return p;
}

function run(name, args, opts = {}) {
  const res = spawnSync(exe(name), args, { stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || 'ulsavam' } });
  return res;
}

function isRunning() {
  const res = run('pg_ctl', ['-D', dataDir, 'status'], { quiet: true });
  return res.status === 0;
}

function initCluster() {
  if (fs.existsSync(path.join(dataDir, 'PG_VERSION'))) return;
  fs.mkdirSync(dataDir, { recursive: true });
  console.log('Initialising local PostgreSQL cluster…');
  const res = run('initdb', ['-D', dataDir, '-U', DB_USER, '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  if (res.status !== 0) { console.error(res.stderr || res.stdout); process.exit(1); }
  fs.appendFileSync(path.join(dataDir, 'postgresql.conf'), `\n# ULSAVAM local runtime\nport = ${PORT}\nlisten_addresses = '127.0.0.1'\nmax_connections = 40\nshared_buffers = 64MB\nlogging_collector = off\n`);
  // Local-only trust auth on loopback. Never expose this cluster to a network.
  fs.writeFileSync(path.join(dataDir, 'pg_hba.conf'), [
    'local all all trust',
    'host all all 127.0.0.1/32 trust',
    'host all all ::1/128 trust',
    '',
  ].join('\n'));
}

function start() {
  initCluster();
  if (!isRunning()) {
    console.log('Starting PostgreSQL on 127.0.0.1:' + PORT + '…');
    // stdio is detached from the caller so the long-lived postgres child never holds pipes open.
    const res = spawnSync(exe('pg_ctl'), ['-D', dataDir, '-l', logFile, '-w', '-t', '30', 'start'], { stdio: 'ignore', windowsHide: true });
    if (res.status !== 0) {
      console.error('PostgreSQL failed to start. See ' + logFile);
      process.exit(1);
    }
  } else {
    console.log('PostgreSQL is already running.');
  }
  // Ensure database exists
  const check = spawnSync(exe('psql'), ['-h', '127.0.0.1', '-p', PORT, '-U', DB_USER, '-d', 'postgres', '-tAc', `SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'`], { encoding: 'utf8' });
  if (check.stdout.trim() !== '1') {
    console.log(`Creating database ${DB_NAME}…`);
    const c = run('createdb', ['-h', '127.0.0.1', '-p', PORT, '-U', DB_USER, DB_NAME]);
    if (c.status !== 0) process.exit(1);
  }
  console.log(`Ready: postgres://${DB_USER}:ulsavam@127.0.0.1:${PORT}/${DB_NAME}`);
}

function stop() {
  if (!fs.existsSync(dataDir)) { console.log('No local cluster initialised.'); return; }
  if (isRunning()) {
    const res = spawnSync(exe('pg_ctl'), ['-D', dataDir, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore', windowsHide: true });
    if (res.status !== 0) process.exit(1);
    console.log('PostgreSQL stopped.');
  } else {
    console.log('PostgreSQL is not running.');
  }
}

function status() {
  if (!fs.existsSync(dataDir)) { console.log('Local cluster not initialised.'); process.exitCode = 1; return; }
  const running = isRunning();
  console.log(running ? `PostgreSQL is running on 127.0.0.1:${PORT}.` : 'PostgreSQL is stopped.');
  process.exitCode = running ? 0 : 1;
}

const cmd = process.argv[2];
if (cmd === 'start') start();
else if (cmd === 'stop') stop();
else if (cmd === 'status') status();
else if (cmd === 'init') { initCluster(); console.log('Cluster initialised.'); }
else { console.log('Usage: node scripts/db.mjs <start|stop|status|init>'); }
