import crypto from 'node:crypto';
import { config } from '../config.js';

export class HttpError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;
  constructor(statusCode: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function referenceCode(): string {
  // e.g. ULK-7F3K-9Q2M — unambiguous alphabet (no 0/O/1/I/L)
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const block = (n: number) => {
    const bytes = crypto.randomBytes(n);
    let out = '';
    for (let i = 0; i < n; i++) out += alphabet[bytes[i]! % alphabet.length];
    return out;
  };
  return `ULK-${block(4)}-${block(4)}`;
}

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\u0d00-\u0d7f]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80) || 'item';
}

export async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let i = 2;
  while (await exists(candidate)) {
    candidate = `${root}-${i++}`;
  }
  return candidate;
}

// ---------------------------------------------------------------------------
// Input sanitisation
// ---------------------------------------------------------------------------
const TAG_RE = /<\/?[a-z][^>]*>/gi;
// Strip control chars except newlines/tabs, collapse excessive whitespace.
export function cleanText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  let s = input.normalize('NFC').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  // Remove anything that looks like an HTML tag — output is plain text everywhere.
  s = s.replace(TAG_RE, '');
  // Defuse spreadsheet-style formula prefixes & zero-width smuggling characters
  s = s.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return s.slice(0, maxLen);
}

// Plain text with single-line semantics
export function cleanLine(input: unknown, maxLen: number): string {
  return cleanText(input, maxLen).replace(/\s+/g, ' ').trim();
}

// Only allow http(s) URLs; block javascript:, data:, etc. Returns null for anything else.
export function safeHttpUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw || raw.length > 500) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0d00-\u0d7f]+/g, ' ')
    .replace(/\b(st|saint)\b/g, 'st')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const digits = input.replace(/[^\d+]/g, '');
  if (!digits) return null;
  if (!/^\+?[0-9]{7,15}$/.test(digits)) return null;
  return digits;
}

// ---------------------------------------------------------------------------
// Client identity (never store raw IPs for community submissions — only salted hashes)
// ---------------------------------------------------------------------------
export function hashIp(ip: string | undefined | null): string | null {
  if (!ip) return null;
  return crypto.createHmac('sha256', config.ipHashSalt).update(ip).digest('hex').slice(0, 40);
}

// ---------------------------------------------------------------------------
// AES-256-GCM for secrets at rest (TOTP secret)
// ---------------------------------------------------------------------------
function encryptionKey(): Buffer {
  const raw = config.encryptionKey;
  let buf: Buffer;
  if (/^[0-9a-f]{64}$/i.test(raw)) buf = Buffer.from(raw, 'hex');
  else buf = Buffer.from(raw, 'base64');
  if (buf.length !== 32) throw new Error('APP_ENCRYPTION_KEY must decode to exactly 32 bytes (base64 or 64-char hex)');
  return buf;
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), enc.toString('base64url')].join('.');
}

export function decryptSecret(payload: string): string {
  const [ver, ivB64, tagB64, dataB64] = payload.split('.');
  if (ver !== 'v1' || !ivB64 || !tagB64 || !dataB64) throw new Error('Malformed encrypted secret');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]).toString('utf8');
}

// ---------------------------------------------------------------------------
// CIDR check for optional admin network allow-list
// ---------------------------------------------------------------------------
export function ipInCidr(ip: string, cidr: string): boolean {
  const norm = (addr: string) => addr.replace(/^::ffff:/, '');
  const client = norm(ip);
  const [range, bitsStr] = cidr.split('/');
  if (!range) return false;
  const isV6 = range.includes(':');
  const clientIsV6 = client.includes(':');
  if (isV6 !== clientIsV6) return false;
  const toBig = (addr: string) => {
    if (clientIsV6) {
      // Expand IPv6
      const full = expandIPv6(addr);
      return BigInt('0x' + full.replace(/:/g, ''));
    }
    return BigInt('0x' + addr.split('.').map((p) => Number(p).toString(16).padStart(2, '0')).join(''));
  };
  try {
    const maxBits = isV6 ? 128 : 32;
    const bits = bitsStr ? Number(bitsStr) : maxBits;
    if (bits < 0 || bits > maxBits) return false;
    const shift = BigInt(maxBits - bits);
    return toBig(client) >> shift === toBig(range) >> shift;
  } catch {
    return false;
  }
}

function expandIPv6(addr: string): string {
  const parts = addr.split('::');
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts[1] ? parts[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  const full = [...head, ...Array(Math.max(missing, 0)).fill('0'), ...tail];
  return full.map((p) => p.padStart(4, '0')).join(':');
}

export function parseBoolean(v: unknown): boolean {
  return v === true || v === 'true' || v === '1' || v === 1;
}

export function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(Math.max(Math.trunc(n), min), max);
}

export function isoDate(d: unknown): string | null {
  if (d == null) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

export function todayISO(): string {
  // Discovery "today" is evaluated in Kerala Standard Time (Asia/Kolkata, UTC+05:30)
  const now = new Date(Date.now() + 5.5 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
