import { ApiError, adminGet, adminSend, adminPostForm, setCsrfToken } from '@/lib/api';
import { useAdminStore } from '@/lib/store';

type Query = Record<string, string | number | boolean | null | undefined>;

/** If the session has expired or was revoked, drop the local admin session and rethrow so the login screen takes over. */
function rethrow(err: unknown): never {
  if (err instanceof ApiError && err.status === 401 && useAdminStore.getState().admin) {
    useAdminStore.getState().clear();
    setCsrfToken(null);
  }
  throw err;
}

export async function aGet<T>(path: string, query?: Query): Promise<T> {
  try {
    return await adminGet<T>(path, query);
  } catch (err) {
    return rethrow(err);
  }
}

export async function aSend<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  try {
    return await adminSend<T>(method, path, body);
  } catch (err) {
    return rethrow(err);
  }
}

export async function aPostForm<T>(path: string, form: FormData): Promise<T> {
  try {
    return await adminPostForm<T>(path, form);
  } catch (err) {
    return rethrow(err);
  }
}

/** Flatten ApiError.details (field → message) for inline form errors. */
export function errorDetails(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(err.details as Record<string, unknown>)) {
    out[k] = typeof v === 'string' ? v : Array.isArray(v) ? String(v[0]) : JSON.stringify(v);
  }
  return out;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}
