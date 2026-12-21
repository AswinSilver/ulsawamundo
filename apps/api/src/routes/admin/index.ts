import type { FastifyPluginAsync } from 'fastify';
import { config } from '../../config.js';
import { HttpError, ipInCidr } from '../../lib/core.js';
import { assertSameOrigin, requireAdmin } from '../../lib/admin-auth.js';
import { adminAuthRoutes } from './auth.js';
import { dashboardRoutes } from './dashboard.js';
import { adminSubmissionRoutes } from './submissions.js';
import { adminInstitutionRoutes } from './institutions.js';
import { adminFestivalRoutes } from './festivals.js';
import { auditRoutes } from './audit.js';

export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  // The admin area is never public. Every response is uncacheable.
  fastify.addHook('onRequest', async (req) => {
    if (config.admin.allowedCidrs.length) {
      const ip = req.ip || req.socket?.remoteAddress || '';
      if (!config.admin.allowedCidrs.some((cidr) => ipInCidr(ip, cidr))) {
        throw new HttpError(404, 'Not found.', 'not_found');
      }
    }
    assertSameOrigin(req);
  });
  fastify.addHook('onSend', async (_req, reply, payload) => {
    reply.header('Cache-Control', 'no-store, max-age=0');
    reply.header('Pragma', 'no-cache');
    reply.header('X-Robots-Tag', 'noindex, nofollow, noarchive');
    reply.header('Referrer-Policy', 'no-referrer');
    return payload;
  });

  // Unauthenticated sign-in endpoints
  await fastify.register(adminAuthRoutes);

  // Authenticated management endpoints — every route requires a valid session (+ CSRF for writes)
  await fastify.register(async (admin) => {
    admin.addHook('preHandler', requireAdmin);
    await admin.register(dashboardRoutes);
    await admin.register(adminSubmissionRoutes);
    await admin.register(adminInstitutionRoutes);
    await admin.register(adminFestivalRoutes);
    await admin.register(auditRoutes);
  });
};
