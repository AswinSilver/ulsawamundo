import type { FastifyRequest } from 'fastify';
import { HttpError } from '../../lib/core.js';

export interface MultipartFile {
  buffer: Buffer;
  filename: string;
  mimetype: string;
}

export async function readMultipart(req: FastifyRequest, maxFiles = 6): Promise<{ fields: Record<string, string>; files: MultipartFile[] }> {
  if (!req.isMultipart()) throw new HttpError(415, 'Send this request as multipart/form-data.', 'unsupported_media_type');
  const fields: Record<string, string> = {};
  const files: MultipartFile[] = [];
  try {
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'photos' && part.fieldname !== 'photo') {
          part.file.resume();
          continue;
        }
        if (files.length >= maxFiles) {
          part.file.resume();
          continue;
        }
        const buffer = await part.toBuffer();
        if (part.file.truncated) throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
        files.push({ buffer, filename: part.filename || 'photo.jpg', mimetype: part.mimetype });
      } else if (typeof part.value === 'string' && part.fieldname.length <= 40) {
        fields[part.fieldname] = part.value;
      }
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const anyErr = err as { code?: string; statusCode?: number };
    if (anyErr?.code === 'FST_REQ_FILE_TOO_LARGE' || anyErr?.statusCode === 413) {
      throw new HttpError(413, 'An image exceeds the 8 MB limit.', 'file_too_large');
    }
    throw new HttpError(400, 'The upload could not be read. Please try again.', 'bad_multipart');
  }
  return { fields, files };
}
