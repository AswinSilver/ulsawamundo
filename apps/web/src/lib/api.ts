export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfToken: string | null = null;
export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

type Query = Record<string, string | number | boolean | null | undefined>;

function buildUrl(base: string, path: string, query?: Query): string {
  const url = base + path;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  const err = body?.error;
  if (err && typeof err === 'object') {
    return new ApiError(res.status, err.code ?? 'error', err.message ?? 'Request failed', err.details);
  }
  return new ApiError(res.status, 'error', res.status === 429 ? 'Too many requests. Please slow down and try again shortly.' : 'The request could not be completed.');
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

import { getAdminBase } from './admin-path';

const PUBLIC_BASE = '/api/v1';
const ADMIN_BASE = getAdminBase();

export function publicGet<T>(path: string, query?: Query): Promise<T> {
  return fetch(buildUrl(PUBLIC_BASE, path, query), { headers: { Accept: 'application/json' } }).then(handle<T>);
}

export function publicPost<T>(path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(PUBLIC_BASE + path, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(handle<T>);
}

export function publicPostForm<T>(path: string, form: FormData): Promise<T> {
  return fetch(PUBLIC_BASE + path, { method: 'POST', body: form, headers: { Accept: 'application/json' } }).then(handle<T>);
}

// ---- Admin (cookie session + CSRF header for mutating calls) ----
export const ADMIN_SESSION_EVENT = 'ulsavam:admin-unauthorized';

function notifyAdminUnauthorized(path: string, err: unknown): never {
  // Login failures (wrong password / code) are not session expiries.
  if (err instanceof ApiError && err.status === 401 && !path.startsWith('/auth/login')) {
    try {
      window.dispatchEvent(new Event(ADMIN_SESSION_EVENT));
    } catch {
      /* non-browser environment */
    }
  }
  throw err;
}

export function adminGet<T>(path: string, query?: Query): Promise<T> {
  return fetch(buildUrl(ADMIN_BASE, path, query), { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then(handle<T>)
    .catch((err) => notifyAdminUnauthorized(path, err));
}

export function adminSend<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  return fetch(ADMIN_BASE + path, {
    method,
    credentials: 'same-origin',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
    .then(handle<T>)
    .catch((err) => notifyAdminUnauthorized(path, err));
}

export function adminPostForm<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  return fetch(ADMIN_BASE + path, { method: 'POST', credentials: 'same-origin', headers, body: form })
    .then(handle<T>)
    .catch((err) => notifyAdminUnauthorized(path, err));
}

export function adminMedia(path: string): string {
  return `${ADMIN_BASE}${path}`;
}
