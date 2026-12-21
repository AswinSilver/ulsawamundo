import { query, type Queryable, pool } from '../db.js';
import { normalizeName } from './core.js';

export interface DuplicateMatch {
  kind: 'institution' | 'festival';
  id: string;
  slug: string;
  name: string;
  type?: string;
  district_name?: string | null;
  institution_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_m?: number | null;
  name_similarity: number;
  score: number;
}

export interface DuplicateResult {
  score: number;
  flagged: boolean;
  matches: DuplicateMatch[];
}

function proximityScore(distanceMeters: number): number {
  if (distanceMeters <= 150) return 1;
  if (distanceMeters <= 400) return 0.88;
  if (distanceMeters <= 1000) return 0.7;
  if (distanceMeters <= 3000) return 0.45;
  return 0;
}

export async function findInstitutionDuplicates(
  name: string,
  latitude: number,
  longitude: number,
  db: Queryable = pool,
): Promise<DuplicateResult> {
  const norm = normalizeName(name) || name.toLowerCase();
  const rows = await query(
    `SELECT i.id, i.slug, i.name, i.type, d.name AS district_name, t.name AS taluk_name,
            ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
            similarity(lower(i.name), $1) AS name_similarity,
            ST_Distance(i.location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) AS distance_m
     FROM institutions i
     JOIN districts d ON d.id = i.district_id
     LEFT JOIN taluks t ON t.id = i.taluk_id
     WHERE i.status IN ('published', 'hidden')
     ORDER BY i.location <-> ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography
     LIMIT 25`,
    [norm, latitude, longitude],
    db,
  );
  const matches: DuplicateMatch[] = rows.map((r: any) => {
    const nameSim = Number(r.name_similarity) || 0;
    const dist = Number(r.distance_m);
    const score = Math.max(nameSim, proximityScore(dist) * 0.95);
    return {
      kind: 'institution' as const,
      id: r.id,
      slug: r.slug,
      name: r.name,
      type: r.type,
      district_name: r.district_name,
      institution_name: r.taluk_name,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      distance_m: Math.round(dist),
      name_similarity: Number(nameSim.toFixed(3)),
      score: Number(score.toFixed(3)),
    };
  }).filter((m) => m.score >= 0.45).sort((a, b) => b.score - a.score).slice(0, 5);

  // Also catch the same name elsewhere (e.g. pinned in the wrong place)
  if (matches.length < 3) {
    const nameOnly = await query(
      `SELECT i.id, i.slug, i.name, i.type, d.name AS district_name,
              ST_Y(i.location::geometry) AS latitude, ST_X(i.location::geometry) AS longitude,
              similarity(lower(i.name), $1) AS name_similarity,
              ST_Distance(i.location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) AS distance_m
       FROM institutions i JOIN districts d ON d.id = i.district_id
       WHERE i.status IN ('published', 'hidden') AND similarity(lower(i.name), $1) > 0.55 AND i.id <> ALL($4::uuid[])
       ORDER BY name_similarity DESC LIMIT 3`,
      [norm, latitude, longitude, matches.map((m) => m.id)],
      db,
    );
    for (const r of nameOnly as any[]) {
      const nameSim = Number(r.name_similarity);
      const score = nameSim * 0.7;
      if (score >= 0.45) {
        matches.push({
          kind: 'institution', id: r.id, slug: r.slug, name: r.name, type: r.type, district_name: r.district_name,
          latitude: Number(r.latitude), longitude: Number(r.longitude), distance_m: Math.round(Number(r.distance_m)),
          name_similarity: Number(nameSim.toFixed(3)), score: Number(score.toFixed(3)),
        });
      }
    }
    matches.sort((a, b) => b.score - a.score);
  }
  const top = matches.slice(0, 5);
  const score = top.length ? top[0].score : 0;
  return { score, flagged: score >= 0.62, matches: top };
}

export async function findFestivalDuplicates(
  name: string,
  institutionId: string | null,
  institutionName: string,
  db: Queryable = pool,
): Promise<DuplicateResult> {
  const norm = normalizeName(name) || name.toLowerCase();
  const rows = await query(
    `SELECT f.id, f.slug, f.name, f.category, i.name AS institution_name, d.name AS district_name,
            similarity(lower(f.name), $1) AS name_similarity,
            (f.institution_id = $2::uuid) AS same_institution
     FROM festivals f
     JOIN institutions i ON i.id = f.institution_id
     JOIN districts d ON d.id = i.district_id
     WHERE f.status IN ('published', 'hidden')
       AND (f.institution_id = $2::uuid OR similarity(lower(f.name), $1) > 0.5 OR lower(i.name) = lower($3))
     ORDER BY (f.institution_id = $2::uuid) DESC, name_similarity DESC LIMIT 10`,
    [norm, institutionId, institutionName],
    db,
  );
  const matches: DuplicateMatch[] = (rows as any[]).map((r) => {
    const nameSim = Number(r.name_similarity) || 0;
    const score = r.same_institution ? Math.max(nameSim, 0.55 + nameSim * 0.45) : nameSim * 0.85;
    return {
      kind: 'festival' as const,
      id: r.id, slug: r.slug, name: r.name, type: r.category,
      institution_name: r.institution_name, district_name: r.district_name,
      name_similarity: Number(nameSim.toFixed(3)), score: Number(Math.min(score, 1).toFixed(3)),
    };
  }).sort((a, b) => b.score - a.score).slice(0, 5);
  const score = matches.length ? matches[0].score : 0;
  return { score, flagged: score >= 0.62, matches };
}
