import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { hash as argonHash, verify as argonVerify, Algorithm } from '@node-rs/argon2';
import { authenticator } from 'otplib';
import { config } from '../config.js';
import { one, query } from '../db.js';
import { HttpError, cleanLine, hashIp, randomToken, sha256 } from './core.js';

export const ADMIN_COOKIE = 'ulsavam_admin';
/** Admin API prefix, configurable through ADMIN_PATH. */
export const ADMIN_API_PREFIX = `/api/${config.admin.path}`;
/** Scope the session cookie to the admin API only — it is never sent to public pages or media. */
export const ADMIN_COOKIE_PATH = ADMIN_API_PREFIX;
const ARGON_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32, algorithm: Algorithm.Argon2id } as const;

// Used to equalise timing when the supplied username does not exist.
let dummyHashPromise: Promise<string> | null = null;
function dummyHash(): Promise<string> {
  if (!dummyHashPromise) dummyHashPromise = argonHash('not-a-real-password-0000', ARGON_OPTS);
  return dummyHashPromise;
}

export interface AdminRow {
  id: string;
  username: string;
  display_name: string | null;
  password_hash: string;
  totp_secret: string | null;
  totp_enabled: boolean;
  totp_last_used_step: string | null;
  failed_login_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface SessionRow {
  id: string;
  admin_id: string;
  csrf_token: string;
  expires_at: string;
}

export interface AdminContext {
  admin: AdminRow;
  session: SessionRow;
}

declare module 'fastify' {
  interface FastifyRequest {
    adminCtx?: AdminContext;
  }
}

export function clientIp(req: FastifyRequest): string {
  return req.ip || req.socket?.remoteAddress || '';
}

export function clientIpHash(req: FastifyRequest): string | null {
  return hashIp(clientIp(req));
}

export function userAgent(req: FastifyRequest): string | null {
  return cleanLine(req.headers['user-agent'] ?? '', 300) || null;
}

export async function hashPassword(password: string): Promise<string> {
  return argonHash(password, ARGON_OPTS);
}

export async function verifyPassword(hashValue: string | null, password: string): Promise<boolean> {
  const target = hashValue || (await dummyHash());
  try {
    const ok = await argonVerify(target, password);
    return Boolean(hashValue) && ok;
  } catch {
    return false;
  }
}

export function assertStrongPassword(password: string): void {
  if (typeof password !== 'string' || password.length < 12) {
    throw new HttpError(422, 'Password must be at least 12 characters long.', 'weak_password', { password: 'Use at least 12 characters' });
  }
  if (password.length > 200) throw new HttpError(422, 'Password is too long.', 'weak_password');
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes < 3) {
    throw new HttpError(422, 'Use a mix of at least three of: lower-case, upper-case, numbers and symbols.', 'weak_password', { password: 'Make the password less predictable' });
  }
  if (/^(password|qwerty|admin|ulsavam|kerala|welcome)/i.test(password) || /(.)\1{3,}/.test(password)) {
    throw new HttpError(422, 'That password is too easy to guess. Choose something unique.', 'weak_password', { password: 'Choose a less predictable password' });
  }
}

// ---------------------------------------------------------------------------
// TOTP
// ---------------------------------------------------------------------------
export const totp = authenticator.clone({ window: 1 });

export function currentTotpStep(): number {
  return Math.floor(Date.now() / 1000 / 30);
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const token = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(token)) return false;
  try {
    return totp.check(token, secret);
  } catch {
    return false;
  }
}

export function totpUri(username: string, secret: string): string {
  return totp.keyuri(username, 'ULSAVAM KERALA Admin', secret);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
const SESSION_TOUCH_INTERVAL_MS = 60_000;

export async function createSession(adminId: string, req: FastifyRequest, reply: FastifyReply): Promise<SessionRow> {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const ttlHours = config.admin.sessionTtlHours;
  // Opportunistic cleanup of stale sessions and challenges
  void query(`DELETE FROM admin_sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'`).catch(() => {});
  void query(`DELETE FROM admin_auth_challenges WHERE expires_at < now() - interval '1 day'`).catch(() => {});
  const row = await one<SessionRow>(
    `INSERT INTO admin_sessions (admin_id, token_hash, csrf_token, ip_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' hours')::interval)
     RETURNING id, admin_id, csrf_token, expires_at`,
    [adminId, sha256(token), csrf, clientIpHash(req), userAgent(req), String(ttlHours)],
  );
  reply.setCookie(ADMIN_COOKIE, token, {
    path: ADMIN_COOKIE_PATH,
    httpOnly: true,
    sameSite: 'strict',
    secure: config.admin.cookieSecure,
    maxAge: Math.round(ttlHours * 3600),
    priority: 'high',
  });
  return row!;
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(ADMIN_COOKIE, { path: ADMIN_COOKIE_PATH, httpOnly: true, sameSite: 'strict', secure: config.admin.cookieSecure });
}

export async function loadAdminContext(req: FastifyRequest): Promise<AdminContext | null> {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (!token || token.length < 20) return null;
  const row = await one<any>(
    `SELECT s.id AS s_id, s.admin_id, s.csrf_token, s.expires_at, s.last_seen_at, s.revoked_at AS s_revoked_at,
            a.*, (s.expires_at < now()) AS s_expired,
            (s.last_seen_at < now() - ($2 || ' minutes')::interval) AS s_idle
     FROM admin_sessions s JOIN admin_users a ON a.id = s.admin_id
     WHERE s.token_hash = $1`,
    [sha256(token), String(config.admin.sessionIdleMinutes)],
  );
  if (!row || row.s_revoked_at || row.s_expired) return null;
  if (row.s_idle) {
    // Idle timeout: revoke the session so a forgotten browser cannot be reused later.
    void query(`UPDATE admin_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [row.s_id]).catch(() => {});
    return null;
  }
  const admin: AdminRow = {
    id: row.id, username: row.username, display_name: row.display_name, password_hash: row.password_hash,
    totp_secret: row.totp_secret, totp_enabled: row.totp_enabled,
    totp_last_used_step: row.totp_last_used_step === null ? null : String(row.totp_last_used_step),
    failed_login_attempts: row.failed_login_attempts, locked_until: row.locked_until,
    last_login_at: row.last_login_at, created_at: row.created_at,
  };
  const session: SessionRow = { id: row.s_id, admin_id: row.admin_id, csrf_token: row.csrf_token, expires_at: row.expires_at };
  // Slide last_seen (throttled to avoid a write on every request)
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (Date.now() - lastSeen > SESSION_TOUCH_INTERVAL_MS) {
    void query(`UPDATE admin_sessions SET last_seen_at = now() WHERE id = $1`, [session.id]).catch(() => {});
  }
  return { admin, session };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defence in depth on top of SameSite=Strict cookies and the per-session CSRF token:
 * reject browser requests that are clearly cross-site (Origin / Sec-Fetch-Site).
 * Non-browser clients (curl, smoke tests) send no Origin and are still subject to auth + CSRF.
 */
export function assertSameOrigin(req: FastifyRequest): void {
  const site = req.headers['sec-fetch-site'];
  const siteValue = Array.isArray(site) ? site[0] : site;
  if (siteValue && siteValue !== 'same-origin' && siteValue !== 'none') {
    throw new HttpError(403, 'Cross-site admin requests are not allowed.', 'bad_origin');
  }
  if (SAFE_METHODS.has(req.method)) return;
  const originHeader = req.headers.origin;
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!origin) return;
  const allowed = new Set<string>([config.publicOrigin, ...config.webauthn.origins]);
  const host = req.headers.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (!allowed.has(origin)) {
    throw new HttpError(403, 'Cross-origin admin requests are not allowed.', 'bad_origin');
  }
}

/** preHandler: require a valid session, and for mutating requests a matching CSRF header. */
export async function requireAdmin(req: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const ctx = req.adminCtx ?? (await loadAdminContext(req));
  if (!ctx) throw new HttpError(401, 'Your admin session has ended. Please sign in again.', 'unauthenticated');
  if (!SAFE_METHODS.has(req.method)) {
    const header = req.headers['x-csrf-token'];
    const supplied = Array.isArray(header) ? header[0] : header;
    const expected = ctx.session.csrf_token;
    const suppliedBuf = Buffer.from(String(supplied ?? ''), 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (!supplied || suppliedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(suppliedBuf, expectedBuf)) {
      throw new HttpError(403, 'Security token missing or invalid. Refresh the page and try again.', 'csrf_failed');
    }
  }
  req.adminCtx = ctx;
}

/** Revoke every session for the owner except the one making the current request. */
export async function revokeOtherSessions(adminId: string, keepSessionId: string): Promise<void> {
  await query(`UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND id <> $2 AND revoked_at IS NULL`, [adminId, keepSessionId]);
}

export async function writeAudit(
  req: FastifyRequest | null,
  adminId: string | null,
  action: string,
  entityType: string | null = null,
  entityId: string | null = null,
  details: Record<string, unknown> = {},
): Promise<void> {
  await query(
    `INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, details, ip_hash, user_agent)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
    [adminId, action, entityType, entityId, JSON.stringify(details), req ? clientIpHash(req) : null, req ? userAgent(req) : null],
  );
}

// ---------------------------------------------------------------------------
// Auth challenges (short-lived, single-use, stored hashed)
// ---------------------------------------------------------------------------
export interface ChallengeRow {
  id: string;
  admin_id: string;
  purpose: 'totp' | 'webauthn';
  payload: Record<string, any>;
  expires_at: string;
  expired?: boolean;
}

export async function createChallenge(adminId: string, purpose: 'totp' | 'webauthn', payload: Record<string, unknown>, ttlMinutes = 5): Promise<string> {
  const token = randomToken(32);
  await query(
    `INSERT INTO admin_auth_challenges (token_hash, admin_id, purpose, payload, expires_at)
     VALUES ($1, $2, $3, $4::jsonb, now() + ($5 || ' minutes')::interval)`,
    [sha256(token), adminId, purpose, JSON.stringify(payload), String(ttlMinutes)],
  );
  return token;
}

export async function getChallenge(token: string | undefined): Promise<ChallengeRow | null> {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const row = await one<ChallengeRow & { expired: boolean }>(
    `SELECT id, admin_id, purpose, payload, expires_at, (expires_at < now()) AS expired
     FROM admin_auth_challenges WHERE token_hash = $1`,
    [sha256(token)],
  );
  if (!row || row.expired) return null;
  return row;
}

export async function updateChallengePayload(id: string, payload: Record<string, unknown>): Promise<void> {
  await query(`UPDATE admin_auth_challenges SET payload = $1::jsonb WHERE id = $2`, [JSON.stringify(payload), id]);
}

export async function deleteChallenge(id: string): Promise<void> {
  await query(`DELETE FROM admin_auth_challenges WHERE id = $1`, [id]);
}

// ---------------------------------------------------------------------------
// Login throttling
// ---------------------------------------------------------------------------
export async function assertLoginNotThrottled(req: FastifyRequest): Promise<void> {
  const ipHash = clientIpHash(req);
  if (!ipHash) return;
  const row = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM admin_login_attempts
     WHERE ip_hash = $1 AND success = false AND created_at > now() - interval '15 minutes'`,
    [ipHash],
  );
  if ((row?.n ?? 0) >= 12) {
    throw new HttpError(429, 'Too many failed sign-in attempts from this network. Please wait 15 minutes and try again.', 'rate_limited');
  }
}

export async function recordLoginAttempt(req: FastifyRequest, success: boolean): Promise<void> {
  const ipHash = clientIpHash(req);
  if (!ipHash) return;
  await query(`INSERT INTO admin_login_attempts (ip_hash, success) VALUES ($1, $2)`, [ipHash, success]);
  if (success) {
    // Clear failure history for this network after a successful sign-in
    void query(`DELETE FROM admin_login_attempts WHERE ip_hash = $1 AND success = false`, [ipHash]).catch(() => {});
  }
}

export async function getOwner(): Promise<AdminRow | null> {
  return one<AdminRow>(`SELECT * FROM admin_users ORDER BY created_at ASC LIMIT 1`);
}

/** Disallow sign-in for locked accounts; returns remaining lock seconds if locked. */
export function lockRemainingSeconds(admin: AdminRow): number {
  if (!admin.locked_until) return 0;
  const ms = new Date(admin.locked_until).getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}
