import type { FastifyPluginAsync } from 'fastify';
import { one, query } from '../../db.js';
import { clampInt } from '../../lib/core.js';
import { config } from '../../config.js';
import { ADMIN_COOKIE_PATH, writeAudit } from '../../lib/admin-auth.js';

export const auditRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/audit', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const limit = clampInt(q.limit, 50, 1, 200);
    const offset = clampInt(q.offset, 0, 0, 100000);
    const params: unknown[] = [];
    const where: string[] = [];
    if (q.action) {
      params.push(`${q.action}%`);
      where.push(`a.action LIKE $${params.length}`);
    }
    if (q.entity_type) {
      params.push(q.entity_type);
      where.push(`a.entity_type = $${params.length}`);
    }
    const sql = `
      SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
             u.username AS admin_username, a.user_agent
      FROM audit_logs a LEFT JOIN admin_users u ON u.id = a.admin_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY a.id DESC LIMIT ${limit} OFFSET ${offset}`;
    const items = await query<any>(sql, params);
    const total = await one<any>(`SELECT count(*)::int AS n FROM audit_logs a ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`, params);
    return { total: total?.n ?? 0, limit, offset, items };
  });

  fastify.get('/security/overview', async (req) => {
    const ctx = req.adminCtx!;
    const [sessions, passkeys, attempts, totp] = await Promise.all([
      query<any>(
        `SELECT id, created_at, last_seen_at, expires_at, user_agent, (id = $2) AS current
         FROM admin_sessions WHERE admin_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC`,
        [ctx.admin.id, ctx.session.id],
      ),
      one<any>(`SELECT count(*)::int AS n FROM admin_webauthn_credentials WHERE admin_id = $1`, [ctx.admin.id]),
      query<any>(
        `SELECT date_trunc('hour', created_at) AS hour, count(*)::int AS failed
         FROM admin_login_attempts WHERE success = false AND created_at > now() - interval '48 hours'
         GROUP BY 1 ORDER BY 1 DESC LIMIT 24`,
      ),
      one<any>(`SELECT totp_enabled, totp_last_used_step IS NOT NULL AS totp_used FROM admin_users WHERE id = $1`, [ctx.admin.id]),
    ]);
    return {
      session: {
        ttl_hours: config.admin.sessionTtlHours,
        idle_minutes: config.admin.sessionIdleMinutes,
        cookie_secure: config.admin.cookieSecure,
        cookie_path: ADMIN_COOKIE_PATH,
      },
      hardening: {
        allowed_cidrs: config.admin.allowedCidrs,
        network_gate_enabled: config.admin.allowedCidrs.length > 0,
        same_origin_check: true,
        max_failed_logins: config.admin.maxFailedLogins,
        lockout_minutes: config.admin.lockoutMinutes,
        webauthn_rp_id: config.webauthn.rpID,
        webauthn_origins: config.webauthn.origins,
      },
      totp_enabled: Boolean(totp?.totp_enabled),
      passkeys: passkeys?.n ?? 0,
      active_sessions: sessions.map((s: any) => ({ ...s, current: Boolean(s.current) })),
      recent_failed_logins: attempts,
    };
  });

  fastify.delete('/security/sessions/:id', async (req) => {
    const ctx = req.adminCtx!;
    const { id } = req.params as { id: string };
    const row = await one<any>(`UPDATE admin_sessions SET revoked_at = now() WHERE id = $1 AND admin_id = $2 AND revoked_at IS NULL RETURNING id`, [id, ctx.admin.id]);
    await writeAudit(req, ctx.admin.id, 'admin.session_revoked', 'admin_session', id, { self: id === ctx.session.id });
    return { ok: Boolean(row) };
  });
};
