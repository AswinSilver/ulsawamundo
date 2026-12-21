import fs from 'node:fs/promises';
import path from 'node:path';
import { S3Client, PutObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand, DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { config } from '../config.js';
import { HttpError } from './core.js';

export type StorageDriver = 'local' | 's3' | 'supabase';

// ---------------------------------------------------------------------------
// Supabase Storage driver: uses the Storage REST API with the server-only
// secret key, so no S3 access key pair has to be generated.
// ---------------------------------------------------------------------------
function supabaseUrl(pathname: string): string {
  return `${config.storage.supabase.url}/storage/v1${pathname}`;
}
function supabaseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = config.storage.supabase.secretKey;
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
function encodeKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}
function supabaseBucket(): string {
  return encodeURIComponent(config.storage.supabase.bucket);
}
function supabaseObjectUrl(key: string): string {
  return supabaseUrl(`/object/${supabaseBucket()}/${encodeKey(key)}`);
}
async function supabaseFailure(res: Response, action: string): Promise<Error> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    /* ignore */
  }
  return new Error(`Supabase storage ${action} failed (${res.status}): ${detail}`);
}
async function supabaseList(prefix: string, out: string[] = []): Promise<string[]> {
  const res = await fetch(supabaseUrl(`/object/list/${supabaseBucket()}`), {
    method: 'POST',
    headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix, limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } }),
  });
  if (!res.ok) throw await supabaseFailure(res, `list ${prefix}`);
  const rows = (await res.json()) as Array<{ name: string; id: string | null }>;
  for (const row of rows) {
    const key = prefix ? `${prefix}/${row.name}` : row.name;
    if (row.id === null) await supabaseList(key, out);
    else out.push(key);
  }
  return out;
}

let s3: S3Client | null = null;
function s3Client(): S3Client {
  if (!s3) {
    if (config.storage.driver !== 's3') throw new Error('S3 storage not enabled');
    s3 = new S3Client({
      region: config.storage.s3.region,
      endpoint: config.storage.s3.endpoint || undefined,
      forcePathStyle: config.storage.s3.forcePathStyle,
      credentials: {
        accessKeyId: config.storage.s3.accessKeyId,
        secretAccessKey: config.storage.s3.secretAccessKey,
      },
    });
  }
  return s3;
}

function localPath(key: string): string {
  const safe = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (safe.includes('..')) throw new Error('Invalid storage key');
  // Published objects live under storage/media, staged uploads under storage/staging.
  const root = safe.startsWith('staging/') ? config.storage.dir : path.join(config.storage.dir, 'media');
  const target = path.join(root, safe);
  const resolvedRoot = path.resolve(root);
  if (!path.resolve(target).startsWith(resolvedRoot)) throw new Error('Invalid storage key');
  return target;
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  if (config.storage.driver === 'supabase') {
    const res = await fetch(supabaseObjectUrl(key), {
      method: 'POST',
      headers: supabaseHeaders({
        'Content-Type': contentType,
        'x-upsert': 'true',
        'cache-control': key.startsWith('staging/') ? 'no-store' : 'public, max-age=31536000, immutable',
      }),
      body: new Uint8Array(body),
    });
    if (!res.ok) throw await supabaseFailure(res, `upload ${key}`);
    return;
  }
  if (config.storage.driver === 's3') {
    await s3Client().send(new PutObjectCommand({
      Bucket: config.storage.s3.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: key.startsWith('staging/') ? 'no-store' : 'public, max-age=31536000, immutable',
    }));
    return;
  }
  const target = localPath(key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, body);
}

/** Read an object's bytes (used for admin-only previews of staged uploads or serving S3 media). */
export async function getObjectBuffer(key: string): Promise<{ body: Buffer; contentType: string } | null> {
  try {
    if (config.storage.driver === 'supabase') {
      const res = await fetch(supabaseObjectUrl(key), { headers: supabaseHeaders() });
      if (!res.ok) return null;
      return {
        body: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') ?? 'application/octet-stream',
      };
    }
    if (config.storage.driver === 's3') {
      const res = await s3Client().send(new GetObjectCommand({ Bucket: config.storage.s3.bucket, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return null;
      return { body: Buffer.from(bytes), contentType: res.ContentType ?? 'application/octet-stream' };
    }
    const target = localPath(key);
    const body = await fs.readFile(target);
    return { body, contentType: target.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' };
  } catch {
    return null;
  }
}

export async function copyObject(fromKey: string, toKey: string): Promise<void> {
  if (config.storage.driver === 'supabase') {
    const bucket = config.storage.supabase.bucket;
    const res = await fetch(supabaseUrl('/object/copy'), {
      method: 'POST',
      headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ bucketId: bucket, sourceKey: fromKey, destinationBucket: bucket, destinationKey: toKey }),
    });
    if (!res.ok) throw await supabaseFailure(res, `copy ${fromKey}`);
    return;
  }
  if (config.storage.driver === 's3') {
    const bucket = config.storage.s3.bucket;
    await s3Client().send(new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${encodeURIComponent(fromKey).replace(/%2F/g, '/')}`,
      Key: toKey,
      ContentType: 'image/webp',
      MetadataDirective: 'REPLACE',
      CacheControl: 'public, max-age=31536000, immutable',
    }));
    return;
  }
  const from = localPath(fromKey);
  const to = localPath(toKey);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
}

export async function deleteObject(key: string): Promise<void> {
  try {
    if (config.storage.driver === 'supabase') {
      const res = await fetch(supabaseObjectUrl(key), { method: 'DELETE', headers: supabaseHeaders() });
      if (!res.ok && res.status !== 404) throw await supabaseFailure(res, `delete ${key}`);
      return;
    }
    if (config.storage.driver === 's3') {
      await s3Client().send(new DeleteObjectCommand({ Bucket: config.storage.s3.bucket, Key: key }));
      return;
    }
    await fs.rm(localPath(key), { force: true });
  } catch {
    // best-effort cleanup
  }
}

export async function deleteKeys(keys: string[]): Promise<void> {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length) return;
  if (config.storage.driver === 'supabase') {
    for (let i = 0; i < unique.length; i += 500) {
      const batch = unique.slice(i, i + 500);
      const res = await fetch(supabaseUrl(`/object/${supabaseBucket()}`), {
        method: 'DELETE',
        headers: supabaseHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: batch }),
      });
      if (!res.ok) {
        for (const k of batch) await deleteObject(k);
      }
    }
    return;
  }
  if (config.storage.driver === 's3') {
    for (let i = 0; i < unique.length; i += 900) {
      const batch = unique.slice(i, i + 900);
      await s3Client().send(new DeleteObjectsCommand({
        Bucket: config.storage.s3.bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }));
    }
    return;
  }
  await Promise.all(unique.map((k) => deleteObject(k)));
}

export async function deletePrefix(prefix: string): Promise<void> {
  try {
    if (config.storage.driver === 'supabase') {
      const keys = await supabaseList(prefix.replace(/\/+$/, ''));
      await deleteKeys(keys);
      return;
    }
    if (config.storage.driver === 's3') {
      const listed = await s3Client().send(new ListObjectsV2Command({ Bucket: config.storage.s3.bucket, Prefix: prefix }));
      const keys = (listed.Contents || []).map((c) => c.Key!).filter(Boolean);
      await deleteKeys(keys);
      return;
    }
    await fs.rm(localPath(prefix), { recursive: true, force: true });
  } catch {
    // best-effort cleanup
  }
}

export function publicMediaUrl(key: string): string {
  const base = config.storage.mediaBaseUrl;
  return `${base}/${key}`;
}

// ---------------------------------------------------------------------------
// Image pipeline: validate, strip metadata, compress & produce variants
// ---------------------------------------------------------------------------
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB per image
export const MAX_FILES_PER_SUBMISSION = 1;
export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export interface ProcessedImage {
  full: Buffer;
  medium: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default;
  let meta: { format?: string; width?: number; height?: number };
  try {
    meta = await sharp(input, { failOn: 'error', limitInputPixels: 40_000_000 }).metadata();
  } catch {
    throw new HttpError(400, 'One of the uploaded files is not a readable image.', 'invalid_image');
  }
  if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) {
    throw new HttpError(400, 'Only JPEG, PNG or WebP images are accepted.', 'invalid_image_type');
  }
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (w < 400 || h < 300) {
    throw new HttpError(400, `Images must be at least 400×300 pixels (got ${w}×${h}).`, 'image_too_small');
  }
  if (w > 12_000 || h > 12_000) {
    throw new HttpError(400, 'Image dimensions are too large.', 'image_too_large');
  }
  const make = (width: number, quality: number) =>
    sharp(input, { failOn: 'error' })
      .rotate() // honour EXIF orientation, then EXIF is dropped by re-encoding
      .resize({ width, height: Math.round(width * 0.75), fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer();
  const [full, medium, thumb] = await Promise.all([make(1600, 82), make(900, 80), make(420, 74)]);
  let outW = w;
  let outH = h;
  try {
    const outMeta = await sharp(full).metadata();
    outW = outMeta.width ?? w;
    outH = outMeta.height ?? h;
  } catch { /* keep original dimensions */ }
  return { full, medium, thumb, width: outW, height: outH };
}

/** Public photos attach to festivals only. */
export type PhotoScope = { kind: 'festival'; id: string };

export interface StoredImageKeys {
  storageKey: string;
  mediumKey: string;
  thumbKey: string;
  width: number;
  height: number;
}

function variantKeys(base: string): { storageKey: string; mediumKey: string; thumbKey: string } {
  return { storageKey: `${base}/full.webp`, mediumKey: `${base}/medium.webp`, thumbKey: `${base}/thumb.webp` };
}

/** Store an uploaded image in the private staging area; returns keys to keep on the submission photo row. */
export async function storeStagedImage(submissionId: string, photoId: string, img: ProcessedImage): Promise<StoredImageKeys> {
  const base = `staging/${submissionId}/${photoId}`;
  const keys = variantKeys(base);
  await Promise.all([
    putObject(keys.storageKey, img.full, 'image/webp'),
    putObject(keys.mediumKey, img.medium, 'image/webp'),
    putObject(keys.thumbKey, img.thumb, 'image/webp'),
  ]);
  return { ...keys, width: img.width, height: img.height };
}

/** Copy a staged image into the public media namespace, deleting the staged copy afterwards. */
export async function promoteStagedImage(staged: { stagingKey: string; mediumKey: string; thumbKey: string }, scope: PhotoScope): Promise<{ storageKey: string; mediumKey: string; thumbKey: string }> {
  const prefix = `festivals/${scope.id}`;
  const unique = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const target = variantKeys(`${prefix}/${unique}`);
  // staging keys are ".../full.webp", ".../medium.webp", ".../thumb.webp"
  await copyObject(staged.stagingKey, target.storageKey);
  await copyObject(staged.mediumKey, target.mediumKey);
  await copyObject(staged.thumbKey, target.thumbKey);
  await deleteKeys([staged.stagingKey, staged.mediumKey, staged.thumbKey]);
  return target;
}

/** Store an admin-uploaded image directly into public media. */
export async function storePublicImage(img: ProcessedImage, scope: PhotoScope): Promise<StoredImageKeys> {
  const prefix = `festivals/${scope.id}`;
  const unique = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const target = variantKeys(`${prefix}/${unique}`);
  await Promise.all([
    putObject(target.storageKey, img.full, 'image/webp'),
    putObject(target.mediumKey, img.medium, 'image/webp'),
    putObject(target.thumbKey, img.thumb, 'image/webp'),
  ]);
  return { ...target, width: img.width, height: img.height };
}
