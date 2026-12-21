import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import { config, assertProductionSafety, ensureStorageDirs } from './config.js';
import { one, query } from './db.js';
import { HttpError, ipInCidr } from './lib/core.js';
import { MAX_UPLOAD_BYTES } from './lib/storage.js';
import { geoRoutes } from './routes/public/geo.js';
import { institutionRoutes } from './routes/public/institutions.js';
import { festivalRoutes } from './routes/public/festivals.js';
import { discoveryRoutes } from './routes/public/discovery.js';
import { submissionRoutes } from './routes/public/submissions.js';
import { adminRoutes } from './routes/admin/index.js';

// Client-side routes rendered by the SPA. Anything else that reaches the HTML fallback
// still renders the app's not-found page, but is served with HTTP status 404.
const SPA_ROUTE_PATTERNS: RegExp[] = [
  /^\/(?:map|map3d|explore|upcoming|calendar|search|contribute|about|privacy|terms)?$/,
  /^\/(?:districts|taluks|institutions|festivals)\/[^/]+$/,
];

function isSpaRoute(pathname: string): boolean {
  return SPA_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname));
}

// ---------------------------------------------------------------------------
// SEO endpoints. The sitemap is built from published rows on demand, cached in
// memory for an hour, and uses canonical URLs on PUBLIC_ORIGIN.
// ---------------------------------------------------------------------------
const SITEMAP_TTL_MS = 60 * 60 * 1000;
let sitemapCache: { xml: string; etag: string; expiresAt: number } | null = null;

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sitemapEntry(loc: string, lastmod?: unknown): string {
  const d = lastmod ? (lastmod instanceof Date ? lastmod : new Date(String(lastmod))) : null;
  const mod = d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
  return `  <url>\n    <loc>${xmlEscape(loc)}</loc>${mod ? `\n    <lastmod>${mod}</lastmod>` : ''}\n  </url>`;
}

async function buildSitemapXml(): Promise<string> {
  const origin = config.publicOrigin;
  const seg = (value: string) => encodeURIComponent(value);
  const staticPaths = ['/', '/explore', '/upcoming', '/calendar', '/contribute', '/about', '/privacy', '/terms'];
  const [districts, taluks, festivals, institutions] = await Promise.all([
    query<{ slug: string; created_at: Date }>('SELECT slug, created_at FROM districts ORDER BY id'),
    query<{ id: number; created_at: Date }>('SELECT id, created_at FROM taluks ORDER BY id'),
    query<{ slug: string; lastmod: Date }>(
      `SELECT f.slug,
              GREATEST(
                f.updated_at,
                COALESCE(f.last_verified_at, f.updated_at),
                COALESCE((SELECT max(fe.updated_at) FROM festival_editions fe WHERE fe.festival_id = f.id), f.updated_at)
              ) AS lastmod
       FROM festivals f
       JOIN institutions i ON i.id = f.institution_id
       WHERE f.status = 'published' AND i.status = 'published'
       ORDER BY f.slug`,
    ),
    query<{ slug: string; lastmod: Date }>(
      `SELECT i.slug,
              GREATEST(
                i.updated_at,
                COALESCE(i.verified_at, i.updated_at),
                COALESCE((SELECT max(f.updated_at) FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published'), i.updated_at)
              ) AS lastmod
       FROM institutions i
       WHERE i.status = 'published'
         AND EXISTS (SELECT 1 FROM festivals f WHERE f.institution_id = i.id AND f.status = 'published')
       ORDER BY i.slug`,
    ),
  ]);
  const entries: string[] = [
    ...staticPaths.map((p) => sitemapEntry(`${origin}${p}`)),
    ...districts.map((d) => sitemapEntry(`${origin}/districts/${seg(d.slug)}`, d.created_at)),
    ...taluks.map((t) => sitemapEntry(`${origin}/taluks/${t.id}`, t.created_at)),
    ...festivals.map((f) => sitemapEntry(`${origin}/festivals/${seg(f.slug)}`, f.lastmod)),
    ...institutions.map((i) => sitemapEntry(`${origin}/institutions/${seg(i.slug)}`, i.lastmod)),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

export async function buildApp(): Promise<FastifyInstance> {
  assertProductionSafety();
  ensureStorageDirs();

  const app = Fastify({
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024, // JSON bodies are small; photos use multipart
    logger: config.isProd
      ? { level: 'info', redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]'] }
      : { level: process.env.LOG_LEVEL ?? 'warn' },
    disableRequestLogging: config.isProd,
  });

  // Treat an empty JSON body (e.g. a POST with `Content-Type: application/json` and no payload)
  // as `{}` instead of rejecting it, while keeping malformed JSON a clean 400.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = typeof body === 'string' ? body.trim() : '';
    if (!raw) return done(null, {});
    try {
      done(null, JSON.parse(raw));
    } catch {
      done(new HttpError(400, 'Request body is not valid JSON.', 'invalid_json'));
    }
  });

  // -------------------------------------------------------------------------
  // Security & platform plugins
  // -------------------------------------------------------------------------
  await app.register(helmet, {
    global: true,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    // Basemap tiles are requested from OpenStreetMap, whose usage policy requires a Referer.
    // Admin responses override this with `no-referrer` (see routes/admin/index.ts).
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        mediaSrc: ["'self'"],
        manifestSrc: ["'self'"],
        frameSrc: ["'none'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
      },
    },
  });

  // The app never needs camera, microphone, location or payment APIs.
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()');
    return payload;
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      // Same-origin / server-to-server requests have no Origin header.
      if (!origin) return cb(null, true);
      const allowed = new Set([config.publicOrigin, ...config.webauthn.origins]);
      cb(null, allowed.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });

  await app.register(cookie, {});
  await app.register(multipart, {
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 8, fields: 40, fieldSize: 256 * 1024 },
  });
  await app.register(rateLimit, {
    global: true,
    max: 400,
    timeWindow: '1 minute',
    allowList: () => false,
    errorResponseBuilder: (_req, ctx) =>
      new HttpError(429, `Too many requests. Please try again in ${Math.ceil(ctx.ttl / 1000)} seconds.`, 'rate_limited'),
  });

  // Published media (local driver). With STORAGE_DRIVER=s3 set MEDIA_BASE_URL to the bucket/CDN URL.
  app.register(fastifyStatic, {
    root: path.join(config.storage.dir, 'media'),
    prefix: '/media/',
    decorateReply: false,
    cacheControl: true,
    maxAge: '30d',
    immutable: true,
    index: false,
    dotfiles: 'deny',
  });

  // -------------------------------------------------------------------------
  // Error handling. Consistent JSON envelope: { error: { code, message, details? } }
  // -------------------------------------------------------------------------
  app.setErrorHandler((err: FastifyError | HttpError | ZodError | Error, req, reply) => {
    if (err instanceof HttpError) {
      const payload: { code: string; message: string; details?: unknown } = { code: err.code, message: err.message };
      if (err.details !== undefined) payload.details = err.details;
      return reply.code(err.statusCode).send({ error: payload });
    }
    if (err instanceof ZodError) {
      const details: Record<string, string> = {};
      for (const issue of err.issues) {
        const key = issue.path.join('.') || '_form';
        if (!details[key]) details[key] = issue.message;
      }
      return reply.code(422).send({
        error: { code: 'validation_error', message: 'Please check the highlighted fields.', details },
      });
    }
    const anyErr = err as FastifyError & { validation?: unknown };
    const status = typeof anyErr.statusCode === 'number' && anyErr.statusCode >= 400 && anyErr.statusCode < 600 ? anyErr.statusCode : 500;
    if (status === 413) {
      return reply.code(413).send({ error: { code: 'payload_too_large', message: 'The uploaded data is too large.' } });
    }
    if (status >= 400 && status < 500) {
      return reply.code(status).send({ error: { code: anyErr.code?.toLowerCase?.() ?? 'bad_request', message: status === 404 ? 'Not found' : 'The request could not be processed.' } });
    }
    req.log.error({ err }, 'Unhandled error');
    return reply.code(500).send({ error: { code: 'internal_error', message: 'Something went wrong on our side. Please try again shortly.' } });
  });

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) {
      return reply.code(404).send({ error: { code: 'not_found', message: 'API endpoint not found.' } });
    }
    // SPA fallback when the built frontend is present (production / `npm start`).
    const indexPath = path.join(config.webDist, 'index.html');
    if (fs.existsSync(indexPath) && req.method === 'GET') {
      // Inline PUBLIC_ORIGIN so default canonical, Open Graph and Twitter tags are absolute
      // even for crawlers that do not run the client-side metadata hook.
      const renderIndexHtml = (admin = false) => {
        try {
          const placeholder = '<!--__ADMIN_META__-->';
          const html = fs.readFileSync(indexPath, 'utf8').replace(/__PUBLIC_ORIGIN__/g, config.publicOrigin);
          if (admin) {
            return html.replace(placeholder, `<meta name="ulsavam-admin" content="${config.admin.path}" />`);
          }
          return html.replace(placeholder, '');
        } catch {
          return '';
        }
      };
      const adminUiPath = `/${config.admin.path}`;
      const pathname = (req.url.split('?')[0] ?? '/').replace(/\/+$/, '') || '/';
      if (pathname === adminUiPath || pathname.startsWith(adminUiPath + '/')) {
        // Private owner area: honour the optional network gate and never let it be cached or indexed.
        if (config.admin.allowedCidrs.length) {
          const ip = req.ip || req.socket?.remoteAddress || '';
          if (!config.admin.allowedCidrs.some((cidr) => ipInCidr(ip, cidr))) {
            return reply.code(404).type('text/plain').send('Not found');
          }
        }
        reply.header('Cache-Control', 'no-store, max-age=0');
        reply.header('X-Robots-Tag', 'noindex, nofollow, noarchive');
        reply.header('Referrer-Policy', 'no-referrer');
        return reply.type('text/html; charset=utf-8').send(renderIndexHtml(true));
      }
      // Unknown public paths still render the app's "not found" page, but with a real
      // 404 status so crawlers and link checkers are not told the page exists.
      const known = isSpaRoute(pathname);
      return reply
        .code(known ? 200 : 404)
        .header('Cache-Control', 'no-cache')
        .type('text/html; charset=utf-8')
        .send(renderIndexHtml());
    }
    return reply.code(404).type('text/plain').send('Not found');
  });

  // -------------------------------------------------------------------------
  // Routes
  // -------------------------------------------------------------------------
  app.get('/api/health', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    try {
      await one('SELECT 1 AS ok');
      return { status: 'ok', db: 'ok', time: new Date().toISOString() };
    } catch {
      return reply.code(503).send({
        status: 'error',
        db: 'unreachable',
        time: new Date().toISOString(),
        error: { code: 'db_unavailable', message: 'The database is not reachable.' },
      });
    }
  });

  await app.register(
    async (api) => {
      await api.register(discoveryRoutes);
      await api.register(geoRoutes);
      await api.register(institutionRoutes);
      await api.register(festivalRoutes);
      await api.register(submissionRoutes);
    },
    { prefix: '/api/v1' },
  );

  await app.register(adminRoutes, { prefix: `/api/${config.admin.path}` });

  app.get('/sitemap.xml', async (req, reply) => {
    try {
      const now = Date.now();
      if (!sitemapCache || sitemapCache.expiresAt <= now) {
        const xml = await buildSitemapXml();
        const etag = `"${crypto.createHash('sha1').update(xml).digest('hex')}"`;
        sitemapCache = { xml, etag, expiresAt: now + SITEMAP_TTL_MS };
      }
      reply.header('Cache-Control', 'public, max-age=3600');
      reply.header('ETag', sitemapCache.etag);
      reply.type('application/xml; charset=utf-8');
      if (req.headers['if-none-match'] === sitemapCache.etag) return reply.code(304).send();
      return reply.send(sitemapCache.xml);
    } catch (err) {
      req.log.error({ err }, 'Sitemap generation failed');
      return reply
        .code(503)
        .header('Cache-Control', 'no-store')
        .type('text/plain; charset=utf-8')
        .send('Sitemap temporarily unavailable');
    }
  });

  app.get('/robots.txt', async (_req, reply) => {
    // Never list a custom admin path here: robots.txt is public and would reveal the secret slug.
    const adminLines = config.admin.path === 'admin' ? ['Disallow: /admin', 'Disallow: /admin/'] : [];
    const body = [
      'User-agent: *',
      'Allow: /',
      ...adminLines,
      'Disallow: /api/',
      '',
      `Sitemap: ${config.publicOrigin}/sitemap.xml`,
      '',
    ].join('\n');
    return reply.header('Cache-Control', 'public, max-age=3600').type('text/plain; charset=utf-8').send(body);
  });

  return app;
}

// Serve built frontend assets (JS/CSS/fonts) in production.
export function registerWebAssets(app: FastifyInstance): void {
  const indexHtml = path.join(config.webDist, 'index.html');
  if (!fs.existsSync(indexHtml)) return;
  app.register(fastifyStatic, {
    root: path.join(config.webDist, 'assets'),
    prefix: '/assets/',
    decorateReply: false,
    maxAge: '30d',
    immutable: true,
    wildcard: true,
  });

  // Root-level public files (theme bootstrap, favicon, manifest, icons). robots.txt and
  // sitemap.xml are served dynamically above, so the static copy is skipped. Everything
  // else that is not under /assets/ or /media/ falls through to the SPA index.html handler.
  const rootTypes: Record<string, string> = {
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
  };
  let rootFiles: string[] = [];
  try {
    rootFiles = fs.readdirSync(config.webDist, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    rootFiles = [];
  }
  for (const name of rootFiles) {
    if (name === 'index.html' || name === 'robots.txt' || name.startsWith('.')) continue;
    const ext = path.extname(name).toLowerCase();
    if (!rootTypes[ext]) continue;
    const filePath = path.join(config.webDist, name);
    app.get(`/${name}`, (_req, reply) => reply.header('Cache-Control', 'no-cache').type(rootTypes[ext]).send(fs.createReadStream(filePath)));
  }
}
