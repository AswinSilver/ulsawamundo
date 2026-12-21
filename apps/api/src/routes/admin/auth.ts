import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import QRCode from 'qrcode';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { config } from '../../config.js';
import { one, query } from '../../db.js';
import { HttpError, cleanLine, encryptSecret, decryptSecret } from '../../lib/core.js';
import {
  type AdminRow,
  type AdminContext,
  assertLoginNotThrottled,
  assertStrongPassword,
  clearSessionCookie,
  createChallenge,
  createSession,
  currentTotpStep,
  deleteChallenge,
  getChallenge,
  getOwner,
  hashPassword,
  loadAdminContext,
  lockRemainingSeconds,
  recordLoginAttempt,
  requireAdmin,
  revokeOtherSessions,
  totp,
  totpUri,
  updateChallengePayload,
  verifyPassword,
  verifyTotpCode,
  writeAudit,
} from '../../lib/admin-auth.js';

const body = <T>(req: FastifyRequest): T => (req.body ?? {}) as T;

function zodMessage(err: z.ZodError): string {
  return err.issues[0]?.message ?? 'Invalid request';
}

function parseWith<T>(schema: z.ZodType<T>, raw: unknown): T {
  const res = schema.safeParse(raw);
  if (!res.success) throw new HttpError(422, zodMessage(res.error), 'validation_error', { _form: zodMessage(res.error) });
  return res.data;
}

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username').max(80),
  password: z.string().min(1, 'Enter your password').max(200),
});

function adminJson(admin: AdminRow) {
  return {
    id: admin.id,
    username: admin.username,
    display_name: admin.display_name,
    totp_enabled: admin.totp_enabled,
    last_login_at: admin.last_login_at,
    created_at: admin.created_at,
  };
}

async function passkeyRows(adminId: string) {
  return query<any>(
    `SELECT id, credential_id, label, device_type, backed_up, transports, created_at, last_used_at
     FROM admin_webauthn_credentials WHERE admin_id = $1 ORDER BY created_at ASC`,
    [adminId],
  );
}

async function finishLogin(req: FastifyRequest, reply: FastifyReply, admin: AdminRow, action: string, details: Record<string, unknown> = {}) {
  await query(`UPDATE admin_users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now(), updated_at = now() WHERE id = $1`, [admin.id]);
  const session = await createSession(admin.id, req, reply);
  await recordLoginAttempt(req, true);
  await query(`DELETE FROM admin_auth_challenges WHERE admin_id = $1`, [admin.id]);
  await writeAudit(req, admin.id, action, 'admin_session', session.id, details);
  const fresh = (await one<AdminRow>(`SELECT * FROM admin_users WHERE id = $1`, [admin.id]))!;
  reply.header('Cache-Control', 'no-store');
  return { next: 'done' as const, csrf_token: session.csrf_token, admin: adminJson(fresh) };
}

function sessionBlocked(ctx: AdminContext, reply: FastifyReply) {
  reply.header('Cache-Control', 'no-store');
  return { admin: adminJson(ctx.admin), csrf_token: ctx.session.csrf_token };
}

export const adminAuthRoutes: FastifyPluginAsync = async (fastify) => {
  // Whether an owner account exists + which sign-in methods are available. No secrets.
  fastify.get('/auth/status', async (_req, reply) => {
    const owner = await getOwner();
    reply.header('Cache-Control', 'no-store');
    if (!owner) return { configured: false, authenticated: false, factors: [] };
    const passkeys = await one<{ n: number }>(`SELECT count(*)::int AS n FROM admin_webauthn_credentials WHERE admin_id = $1`, [owner.id]);
    const factors: string[] = [];
    if (owner.totp_enabled) factors.push('totp');
    if ((passkeys?.n ?? 0) > 0) factors.push('webauthn');
    return { configured: true, authenticated: false, factors };
  });

  // Step 1 — username + password
  fastify.post('/auth/login/password', {
    config: { rateLimit: { max: 15, timeWindow: '5 minutes' } },
    handler: async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      await assertLoginNotThrottled(req);
      const input = parseWith(loginSchema, body(req));
      const admin = await getOwner();
      if (!admin) throw new HttpError(503, 'No admin account has been created yet. Run "npm run admin:create" on the server first.', 'not_configured');

      const locked = lockRemainingSeconds(admin);
      if (locked > 0) {
        await writeAudit(req, admin.id, 'admin.login_blocked_locked', 'admin_user', admin.id, { retry_after: locked });
        throw new HttpError(423, `This account is temporarily locked. Try again in ${Math.ceil(locked / 60)} minute(s).`, 'locked', { retry_after: locked });
      }

      const usernameOk = admin.username.toLowerCase() === input.username.toLowerCase();
      // Always run a hash verification so response timing does not reveal whether the username exists.
      const passOk = await verifyPassword(usernameOk ? admin.password_hash : null, input.password);
      if (!usernameOk || !passOk) {
        const failed = admin.failed_login_attempts + 1;
        const max = config.admin.maxFailedLogins;
        const lock = failed >= max;
        await query(
          `UPDATE admin_users SET failed_login_attempts = $2, locked_until = CASE WHEN $3 THEN now() + ($4 || ' minutes')::interval ELSE locked_until END, updated_at = now() WHERE id = $1`,
          [admin.id, lock ? 0 : failed, lock, String(config.admin.lockoutMinutes)],
        );
        await recordLoginAttempt(req, false);
        await writeAudit(req, admin.id, 'admin.login_failed', 'admin_user', admin.id, { locked: lock });
        if (lock) {
          throw new HttpError(423, `Too many failed attempts. This account is locked for ${config.admin.lockoutMinutes} minutes.`, 'locked', { retry_after: config.admin.lockoutMinutes * 60 });
        }
        throw new HttpError(401, 'Invalid username or password.', 'invalid_credentials');
      }

      const passkeyCount = await one<{ n: number }>(`SELECT count(*)::int AS n FROM admin_webauthn_credentials WHERE admin_id = $1`, [admin.id]);
      const factors: string[] = [];
      if (admin.totp_enabled) factors.push('totp');
      if ((passkeyCount?.n ?? 0) > 0) factors.push('webauthn');
      if (!factors.length) {
        // Password-only mode only when the owner has deliberately disabled every second factor.
        await writeAudit(req, admin.id, 'admin.login_password_only', 'admin_user', admin.id, {});
        return finishLogin(req, reply, admin, 'admin.login', { factors: [] });
      }
      const challengeToken = await createChallenge(admin.id, 'totp', { methods: factors, attempts: 0 }, 5);
      return { next: 'second_factor', challenge_token: challengeToken, methods: factors };
    },
  });

  // Step 2a — TOTP code
  fastify.post('/auth/login/totp', {
    config: { rateLimit: { max: 20, timeWindow: '5 minutes' } },
    handler: async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      await assertLoginNotThrottled(req);
      const input = parseWith(z.object({ challenge_token: z.string().min(20).max(200), code: z.string().trim().min(6).max(12) }), body(req));
      const challenge = await getChallenge(input.challenge_token);
      if (!challenge) throw new HttpError(400, 'Your sign-in session has expired. Please start again.', 'challenge_expired');
      const payload = challenge.payload ?? {};
      if (!Array.isArray(payload.methods) || !payload.methods.includes('totp')) {
        throw new HttpError(400, 'Two-factor code sign-in is not available for this session.', 'bad_challenge');
      }
      const admin = await one<AdminRow>(`SELECT * FROM admin_users WHERE id = $1`, [challenge.admin_id]);
      if (!admin || !admin.totp_enabled || !admin.totp_secret) {
        await deleteChallenge(challenge.id);
        throw new HttpError(400, 'Two-factor authentication is not active. Please start again.', 'bad_challenge');
      }
      const attempts = Number(payload.attempts ?? 0) + 1;
      let valid = false;
      let secret: string | null = null;
      try {
        secret = decryptSecret(admin.totp_secret);
        valid = verifyTotpCode(secret, input.code);
      } catch {
        valid = false;
      }
      const step = currentTotpStep();
      const lastUsed = admin.totp_last_used_step ? Number(admin.totp_last_used_step) : 0;
      if (!valid) {
        if (attempts >= 6) {
          await deleteChallenge(challenge.id);
          await recordLoginAttempt(req, false);
          throw new HttpError(429, 'Too many incorrect codes. Please sign in again.', 'rate_limited');
        }
        await updateChallengePayload(challenge.id, { ...payload, attempts });
        await writeAudit(req, admin.id, 'admin.login_totp_failed', 'admin_user', admin.id, { attempts });
        throw new HttpError(401, 'That authentication code is not correct. Check your authenticator app and try again.', 'invalid_totp', { attempts_left: 6 - attempts });
      }
      if (step <= lastUsed) {
        await writeAudit(req, admin.id, 'admin.login_totp_replay', 'admin_user', admin.id, {});
        throw new HttpError(401, 'This code has already been used. Wait for your authenticator to show the next code.', 'totp_replayed');
      }
      await query(`UPDATE admin_users SET totp_last_used_step = $2 WHERE id = $1`, [admin.id, step]);
      await deleteChallenge(challenge.id);
      return finishLogin(req, reply, admin, 'admin.login', { factors: ['password', 'totp'] });
    },
  });

  // Step 2b — passkey: get options
  fastify.post('/auth/login/webauthn/options', {
    config: { rateLimit: { max: 20, timeWindow: '5 minutes' } },
    handler: async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      const input = parseWith(z.object({ challenge_token: z.string().min(20).max(200) }), body(req));
      const challenge = await getChallenge(input.challenge_token);
      if (!challenge) throw new HttpError(400, 'Your sign-in session has expired. Please start again.', 'challenge_expired');
      const payload = challenge.payload ?? {};
      if (!Array.isArray(payload.methods) || !payload.methods.includes('webauthn')) {
        throw new HttpError(400, 'Passkey sign-in is not available for this session.', 'bad_challenge');
      }
      const creds = await passkeyRows(challenge.admin_id);
      if (!creds.length) throw new HttpError(400, 'No passkeys are registered on this account.', 'bad_challenge');
      const options = await generateAuthenticationOptions({
        rpID: config.webauthn.rpID,
        timeout: 60_000,
        userVerification: 'required',
        allowCredentials: creds.map((c) => ({
          id: c.credential_id as string,
          transports: (c.transports ?? []) as any,
        })),
      });
      await updateChallengePayload(challenge.id, { ...payload, webauthn_challenge: options.challenge });
      return { options };
    },
  });

  // Step 2c — passkey: verify assertion
  fastify.post('/auth/login/webauthn/verify', {
    config: { rateLimit: { max: 20, timeWindow: '5 minutes' } },
    handler: async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      await assertLoginNotThrottled(req);
      const input = parseWith(z.object({ challenge_token: z.string().min(20).max(200), response: z.any() }), body(req));
      const challenge = await getChallenge(input.challenge_token);
      if (!challenge) throw new HttpError(400, 'Your sign-in session has expired. Please start again.', 'challenge_expired');
      const payload = challenge.payload ?? {};
      if (!payload.webauthn_challenge) throw new HttpError(400, 'Request a passkey challenge first.', 'bad_challenge');
      const admin = await one<AdminRow>(`SELECT * FROM admin_users WHERE id = $1`, [challenge.admin_id]);
      if (!admin) throw new HttpError(401, 'Account not found', 'invalid_credentials');
      const response = input.response;
      const credId = typeof response?.id === 'string' ? response.id : '';
      const cred = await one<any>(
        `SELECT * FROM admin_webauthn_credentials WHERE admin_id = $1 AND credential_id = $2`,
        [admin.id, credId],
      );
      if (!cred) {
        await recordLoginAttempt(req, false);
        throw new HttpError(401, 'That passkey is not registered on this account.', 'invalid_passkey');
      }
      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: String(payload.webauthn_challenge),
          expectedOrigin: config.webauthn.origins,
          expectedRPID: config.webauthn.rpID,
          credential: {
            id: cred.credential_id,
            publicKey: new Uint8Array(cred.public_key),
            counter: Number(cred.counter),
            transports: cred.transports ?? [],
          },
          requireUserVerification: true,
        });
      } catch {
        verification = { verified: false } as any;
      }
      if (!verification.verified) {
        await recordLoginAttempt(req, false);
        await writeAudit(req, admin.id, 'admin.passkey_login_failed', 'admin_user', admin.id, {});
        throw new HttpError(401, 'The passkey could not be verified. Please try again.', 'invalid_passkey');
      }
      const info = (verification as any).authenticationInfo;
      const newCounter = Number(info.newCounter);
      const storedCounter = Number(cred.counter);
      // Signature counter must never go backwards once it has started incrementing (cloned authenticator guard).
      if (storedCounter > 0 && !(newCounter > storedCounter)) {
        await recordLoginAttempt(req, false);
        await writeAudit(req, admin.id, 'admin.passkey_login_failed', 'admin_user', admin.id, { reason: 'counter_regression' });
        throw new HttpError(401, 'The passkey could not be verified. Please try again.', 'invalid_passkey');
      }
      if (newCounter > storedCounter) {
        await query(`UPDATE admin_webauthn_credentials SET counter = $2, last_used_at = now() WHERE id = $1`, [cred.id, newCounter]);
      } else {
        await query(`UPDATE admin_webauthn_credentials SET last_used_at = now() WHERE id = $1`, [cred.id]);
      }
      await deleteChallenge(challenge.id);
      return finishLogin(req, reply, admin, 'admin.login', { factors: ['password', 'webauthn'], passkey: cred.label ?? cred.id });
    },
  });

  // -------------------------------------------------------------------------
  // Authenticated endpoints
  // -------------------------------------------------------------------------
  fastify.get('/auth/me', { preHandler: requireAdmin }, async (req, reply) => {
    const ctx = (req.adminCtx ?? (await loadAdminContext(req)))!;
    return sessionBlocked(ctx, reply);
  });

  fastify.post('/auth/logout', { preHandler: requireAdmin }, async (req, reply) => {
    const ctx = req.adminCtx!;
    await query(`UPDATE admin_sessions SET revoked_at = now() WHERE id = $1`, [ctx.session.id]);
    clearSessionCookie(reply);
    await writeAudit(req, ctx.admin.id, 'admin.logout', 'admin_session', ctx.session.id, {});
    return { ok: true };
  });

  fastify.post('/auth/password', { preHandler: requireAdmin, config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    const input = parseWith(z.object({ current_password: z.string().min(1).max(200), new_password: z.string().min(1).max(200) }), body(req));
    const ok = await verifyPassword(ctx.admin.password_hash, input.current_password);
    if (!ok) throw new HttpError(401, 'Your current password is not correct.', 'invalid_password');
    assertStrongPassword(input.new_password);
    if (input.current_password === input.new_password) throw new HttpError(422, 'Choose a password you have not used here before.', 'weak_password');
    const hash = await hashPassword(input.new_password);
    await query(`UPDATE admin_users SET password_hash = $2, updated_at = now() WHERE id = $1`, [ctx.admin.id, hash]);
    // Revoke every other session — the current one stays signed in.
    await revokeOtherSessions(ctx.admin.id, ctx.session.id);
    await writeAudit(req, ctx.admin.id, 'admin.password_changed', 'admin_user', ctx.admin.id, {});
    return { ok: true };
  });

  // ---- TOTP enrolment ----
  fastify.post('/auth/2fa/setup', { preHandler: requireAdmin, config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    if (ctx.admin.totp_enabled) {
      throw new HttpError(409, 'Two-factor authentication is already active. Disable it first to enrol a new device.', 'already_enabled');
    }
    const secret = totp.generateSecret(20);
    const uri = totpUri(ctx.admin.username, secret);
    const qr = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
    await query(`UPDATE admin_users SET totp_secret = $2, totp_enabled = false, updated_at = now() WHERE id = $1`, [ctx.admin.id, encryptSecret(secret)]);
    await writeAudit(req, ctx.admin.id, 'admin.2fa_setup_started', 'admin_user', ctx.admin.id, {});
    reply.header('Cache-Control', 'no-store');
    return { secret, otpauth_uri: uri, qr_data_url: qr };
  });

  fastify.post('/auth/2fa/enable', { preHandler: requireAdmin, config: { rateLimit: { max: 10, timeWindow: '5 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    const input = parseWith(z.object({ code: z.string().trim().min(6).max(12) }), body(req));
    const fresh = await one<AdminRow>(`SELECT * FROM admin_users WHERE id = $1`, [ctx.admin.id]);
    if (!fresh?.totp_secret) throw new HttpError(400, 'Start two-factor setup first.', 'setup_required');
    let secret: string;
    try {
      secret = decryptSecret(fresh.totp_secret);
    } catch {
      throw new HttpError(500, 'Stored two-factor secret could not be read. Start setup again.', 'decrypt_failed');
    }
    if (!verifyTotpCode(secret, input.code)) {
      throw new HttpError(422, 'That code is not valid. Check the time on your phone and try the current code.', 'invalid_totp', { code: 'Invalid code' });
    }
    await query(`UPDATE admin_users SET totp_enabled = true, totp_last_used_step = $2, updated_at = now() WHERE id = $1`, [ctx.admin.id, currentTotpStep()]);
    await revokeOtherSessions(ctx.admin.id, ctx.session.id);
    await writeAudit(req, ctx.admin.id, 'admin.2fa_enabled', 'admin_user', ctx.admin.id, {});
    return { ok: true, totp_enabled: true };
  });

  fastify.post('/auth/2fa/disable', { preHandler: requireAdmin, config: { rateLimit: { max: 10, timeWindow: '5 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    const input = parseWith(z.object({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(12) }), body(req));
    const fresh = await one<AdminRow>(`SELECT * FROM admin_users WHERE id = $1`, [ctx.admin.id]);
    if (!fresh?.totp_enabled || !fresh.totp_secret) throw new HttpError(400, 'Two-factor authentication is not active.', 'not_enabled');
    if (!(await verifyPassword(fresh.password_hash, input.password))) throw new HttpError(401, 'Your password is not correct.', 'invalid_password');
    let secret: string;
    try {
      secret = decryptSecret(fresh.totp_secret);
    } catch {
      throw new HttpError(500, 'Stored two-factor secret could not be read.', 'decrypt_failed');
    }
    if (!verifyTotpCode(secret, input.code)) throw new HttpError(422, 'That authentication code is not valid.', 'invalid_totp');
    await query(`UPDATE admin_users SET totp_enabled = false, totp_secret = NULL, totp_last_used_step = NULL, updated_at = now() WHERE id = $1`, [ctx.admin.id]);
    await revokeOtherSessions(ctx.admin.id, ctx.session.id);
    await writeAudit(req, ctx.admin.id, 'admin.2fa_disabled', 'admin_user', ctx.admin.id, {});
    return { ok: true, totp_enabled: false };
  });

  // ---- Passkeys ----
  fastify.get('/auth/passkeys', { preHandler: requireAdmin }, async (req) => {
    const ctx = req.adminCtx!;
    const rows = await passkeyRows(ctx.admin.id);
    return {
      items: rows.map((r) => ({
        id: r.id, label: r.label, device_type: r.device_type, backed_up: r.backed_up,
        created_at: r.created_at, last_used_at: r.last_used_at,
      })),
    };
  });

  fastify.post('/auth/passkeys/options', { preHandler: requireAdmin, config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    const existing = await passkeyRows(ctx.admin.id);
    const options = await generateRegistrationOptions({
      rpName: config.webauthn.rpName,
      rpID: config.webauthn.rpID,
      userName: ctx.admin.username,
      userDisplayName: ctx.admin.display_name || ctx.admin.username,
      userID: new TextEncoder().encode(ctx.admin.id),
      attestationType: 'none',
      excludeCredentials: existing.map((c) => ({ id: c.credential_id as string, transports: (c.transports ?? []) as any })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      timeout: 120_000,
      supportedAlgorithmIDs: [-7, -257],
    });
    const token = await createChallenge(ctx.admin.id, 'webauthn', { mode: 'register', challenge: options.challenge }, 5);
    reply.header('Cache-Control', 'no-store');
    return { options, token };
  });

  fastify.post('/auth/passkeys/verify', { preHandler: requireAdmin, config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const ctx = req.adminCtx!;
    const input = parseWith(z.object({ token: z.string().min(20).max(200), response: z.any(), label: z.string().max(60).optional().or(z.literal('')) }), body(req));
    const challenge = await getChallenge(input.token);
    if (!challenge || challenge.admin_id !== ctx.admin.id || challenge.payload?.mode !== 'register') {
      throw new HttpError(400, 'Passkey registration session expired. Please start again.', 'challenge_expired');
    }
    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: input.response,
        expectedChallenge: String(challenge.payload.challenge),
        expectedOrigin: config.webauthn.origins,
        expectedRPID: config.webauthn.rpID,
        expectedType: 'webauthn.create',
        requireUserVerification: true,
        supportedAlgorithmIDs: [-7, -257],
      });
    } catch {
      verification = { verified: false } as any;
    }
    await deleteChallenge(challenge.id);
    if (!verification.verified || !verification.registrationInfo) {
      throw new HttpError(400, 'The passkey could not be verified. Please try again.', 'invalid_passkey');
    }
    const info = verification.registrationInfo;
    const cred = info.credential;
    const label = cleanLine(input.label ?? '', 60) || 'Passkey';
    try {
      await query(
        `INSERT INTO admin_webauthn_credentials (admin_id, credential_id, public_key, counter, transports, label, device_type, backed_up)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [ctx.admin.id, cred.id, Buffer.from(cred.publicKey), Number(cred.counter ?? 0), (cred.transports ?? []) as string[], label, info.credentialDeviceType ?? null, Boolean(info.credentialBackedUp)],
      );
    } catch {
      throw new HttpError(409, 'This passkey is already registered.', 'duplicate_passkey');
    }
    await writeAudit(req, ctx.admin.id, 'admin.passkey_registered', 'admin_webauthn_credential', cred.id, { label, device_type: info.credentialDeviceType });
    reply.header('Cache-Control', 'no-store');
    return { ok: true, label };
  });

  fastify.delete('/auth/passkeys/:id', { preHandler: requireAdmin, config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Invalid passkey id', 'bad_request');
    const row = await one<{ id: string; label: string | null; credential_id: string }>(
      `DELETE FROM admin_webauthn_credentials WHERE id = $1 AND admin_id = $2 RETURNING id, label, credential_id`,
      [id, ctx.admin.id],
    );
    if (!row) throw new HttpError(404, 'Passkey not found.', 'not_found');
    await writeAudit(req, ctx.admin.id, 'admin.passkey_removed', 'admin_webauthn_credential', row.credential_id, { label: row.label });
    return { ok: true };
  });

  // Silence an unused-import warning: crypto is kept for future constant-time comparisons.
  void crypto;
};
