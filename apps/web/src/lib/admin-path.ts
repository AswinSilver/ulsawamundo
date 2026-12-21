// The owner panel lives at a configurable path segment (server env ADMIN_PATH).
// The server injects a meta tag only into the HTML served at that path, so public
// pages do not reveal the admin URL or load the admin routes.
const ADMIN_PATH_RE = /^[a-z0-9][a-z0-9_-]{2,47}$/;

export function getAdminPath(): string | null {
  if (typeof document === 'undefined') return null;
  const raw = document.querySelector('meta[name="ulsavam-admin"]')?.getAttribute('content')?.trim() ?? '';
  return ADMIN_PATH_RE.test(raw) ? raw : null;
}

export function getAdminBase(): string {
  return `/api/${getAdminPath() ?? 'admin'}`;
}
