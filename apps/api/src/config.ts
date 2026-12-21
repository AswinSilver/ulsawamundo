import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// apps/api/src or apps/api/dist -> apps/api
const apiRoot = path.resolve(__dirname, '..');
const projectRoot = path.resolve(apiRoot, '..', '..');

dotenv.config({ path: path.join(apiRoot, '.env') });

function required(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(`Missing required environment variable ${name}. Copy apps/api/.env.example to apps/api/.env and fill it in.`);
  }
  return v.trim();
}
function optional(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : fallback;
}
function intInRange(name: string, fallback: number, min: number, max: number): number {
  const raw = optional(name, String(fallback));
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max} (got "${raw}").`);
  }
  return n;
}
/** Resolve a path relative to the API package (apps/api) so the default `storage` sits beside the server code. */
function resolveFromApi(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(apiRoot, p);
}

const nodeEnv = optional('NODE_ENV', 'development');
const isProd = nodeEnv === 'production';

const RESERVED_ADMIN_PATHS = new Set([
  'map', 'map3d', 'explore', 'upcoming', 'calendar', 'search', 'contribute', 'about', 'privacy', 'terms',
  'districts', 'taluks', 'institutions', 'festivals', 'api', 'assets', 'media', 'sitemap.xml', 'robots.txt',
  'favicon.ico', 'favicon.svg', 'site.webmanifest', 'health',
]);

/** Secret owner-panel path segment. A random slug keeps the sign-in page from being found by guessing /admin. */
function parseAdminPath(): string {
  const raw = optional('ADMIN_PATH', 'admin').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{2,47}$/.test(raw)) {
    throw new Error('ADMIN_PATH must be 3 to 48 characters using lowercase letters, numbers, hyphen or underscore.');
  }
  if (RESERVED_ADMIN_PATHS.has(raw)) {
    throw new Error(`ADMIN_PATH cannot be "${raw}" because it clashes with a public route.`);
  }
  return raw;
}

/** TRUST_PROXY: 'false' | 'true' | 'loopback' | comma-separated IPs/CIDRs (e.g. '127.0.0.1,10.0.0.0/8'). */
function parseTrustProxy(raw: string): boolean | string {
  const v = raw.trim();
  if (v === 'false' || v === '') return false;
  if (v === 'true') return true;
  return v;
}

export const config = {
  nodeEnv,
  isProd,
  apiRoot,
  projectRoot,
  port: Number(optional('PORT', '8787')),
  host: optional('HOST', '127.0.0.1'),
  // Behind a reverse proxy on the same host, loopback trust is enough to read the real client IP from X-Forwarded-For.
  trustProxy: parseTrustProxy(optional('TRUST_PROXY', isProd ? 'loopback' : 'false')),
  databaseUrl: required('DATABASE_URL'),
  publicOrigin: optional('PUBLIC_ORIGIN', 'http://localhost:5173').replace(/\/+$/, ''),
  ipHashSalt: required('IP_HASH_SALT'),
  // 32-byte key, base64 or hex, used for AES-256-GCM encryption of TOTP secrets at rest.
  encryptionKey: required('APP_ENCRYPTION_KEY'),
  storage: {
    driver: optional('STORAGE_DRIVER', 'local'),
    dir: resolveFromApi(optional('STORAGE_DIR', 'storage')),
    mediaBaseUrl: optional('MEDIA_BASE_URL', '/media').replace(/\/+$/, ''),
    s3: {
      endpoint: optional('S3_ENDPOINT', ''),
      region: optional('S3_REGION', 'auto'),
      bucket: optional('S3_BUCKET', ''),
      accessKeyId: optional('S3_ACCESS_KEY_ID', ''),
      secretAccessKey: optional('S3_SECRET_ACCESS_KEY', ''),
      forcePathStyle: optional('S3_FORCE_PATH_STYLE', 'true') === 'true',
    },
    supabase: {
      url: optional('SUPABASE_URL', '').replace(/\/+$/, ''),
      secretKey: optional('SUPABASE_SECRET_KEY', ''),
      bucket: optional('SUPABASE_BUCKET', 'ulsavam-media'),
    },
  },
  webauthn: {
    rpID: optional('WEBAUTHN_RP_ID', 'localhost'),
    rpName: optional('WEBAUTHN_RP_NAME', 'ULSAVAM KERALA'),
    origins: optional('WEBAUTHN_ORIGINS', 'http://localhost:5173,http://localhost:8787')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },
  admin: {
    // Owner panel URL segment (UI: /<path>, API: /api/<path>). Defaults to "admin" for local dev.
    path: parseAdminPath(),
    // Optional extra network gate. Left empty = disabled. Accepts CIDR list; when set, the admin
    // area refuses requests whose socket address is not inside one of the ranges. This is an ADDITIONAL
    // layer on top of auth (never a replacement for it).
    allowedCidrs: optional('ADMIN_ALLOWED_CIDRS', '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    sessionTtlHours: intInRange('ADMIN_SESSION_TTL_HOURS', 8, 1, 72),
    sessionIdleMinutes: intInRange('ADMIN_SESSION_IDLE_MINUTES', 60, 5, 720),
    maxFailedLogins: intInRange('ADMIN_MAX_FAILED_LOGINS', 5, 3, 20),
    lockoutMinutes: intInRange('ADMIN_LOCKOUT_MINUTES', 15, 1, 240),
    cookieSecure: optional('ADMIN_COOKIE_SECURE', isProd ? 'true' : 'false') === 'true',
  },
  webDist: path.join(projectRoot, 'apps', 'web', 'dist'),
  seedDir: path.join(projectRoot, 'data', 'seed'),
} as const;

// Values shipped in the local development .env / smoke test. They must never reach production.
const DEV_IP_HASH_SALT = '3ae626bb4cfdca70cffc500f70f1fa2b9462971a1beea41f';
const DEV_ENCRYPTION_KEY = 'Lrkv5OisvEH3Zqmht0mcTjoz/enYncxPW2FX5gwgyG4=';

export function isDevEncryptionKey(raw: string = config.encryptionKey): boolean {
  return raw === DEV_ENCRYPTION_KEY;
}

function encryptionKeyBytes(raw: string): Buffer {
  return /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
}

export function assertProductionSafety(): void {
  if (!config.isProd) return;
  const problems: string[] = [];
  if (!config.admin.cookieSecure) problems.push('ADMIN_COOKIE_SECURE must be true in production');
  if (!config.webauthn.origins.every((o) => o.startsWith('https://'))) problems.push('WEBAUTHN_ORIGINS must be https in production');
  if (!config.publicOrigin.startsWith('https://')) problems.push('PUBLIC_ORIGIN must be an https:// URL in production');
  if (config.trustProxy === true) problems.push('TRUST_PROXY must not be true in production (use loopback or explicit proxy IPs/CIDRs)');
  if (config.storage.driver === 's3' && !config.storage.s3.bucket) problems.push('S3_BUCKET is required when STORAGE_DRIVER=s3');
  if (config.storage.driver === 'supabase') {
    if (!config.storage.supabase.url.startsWith('https://')) problems.push('SUPABASE_URL must be an https:// URL when STORAGE_DRIVER=supabase');
    if (!config.storage.supabase.secretKey) problems.push('SUPABASE_SECRET_KEY is required when STORAGE_DRIVER=supabase');
    if (!config.storage.supabase.bucket) problems.push('SUPABASE_BUCKET is required when STORAGE_DRIVER=supabase');
  }
  if (config.ipHashSalt.length < 32 || config.ipHashSalt === DEV_IP_HASH_SALT) problems.push('IP_HASH_SALT must be a fresh random value of at least 32 characters');
  if (isDevEncryptionKey() || encryptionKeyBytes(config.encryptionKey).length !== 32) {
    problems.push('APP_ENCRYPTION_KEY must be a fresh base64/hex value that decodes to exactly 32 bytes');
  }
  const cidrRe = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-fA-F:]+)\/(?:\d{1,3})$/;
  for (const cidr of config.admin.allowedCidrs) {
    if (!cidrRe.test(cidr)) problems.push(`ADMIN_ALLOWED_CIDRS contains an invalid range: "${cidr}"`);
  }
  if (problems.length) throw new Error('Unsafe production configuration:\n - ' + problems.join('\n - '));
}

export function ensureStorageDirs(): void {
  const dirs = ['media', 'staging', 'tmp', 'original'].map((d) => path.join(config.storage.dir, d));
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });
}
