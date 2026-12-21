import { publicMediaUrl } from './storage.js';

/** Serialises a published festival photo row for the public API and admin lists. */
export function photoJson(row: any, prefix = '') {
  return {
    id: row.id,
    caption: row.caption,
    attribution: row.attribution,
    license: row.license,
    source_url: row.source_url,
    width: row.width,
    height: row.height,
    thumb: publicMediaUrl(row[`${prefix}thumb_key`]),
    medium: publicMediaUrl(row[`${prefix}medium_key`]),
    full: publicMediaUrl(row[`${prefix}storage_key`]),
  };
}
