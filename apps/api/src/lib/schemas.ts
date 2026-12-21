import { z } from 'zod';

export const CATEGORIES = [
  'ulsavam',
  'pooram',
  'perunnal',
  'vela',
  'thalappoli',
  'ratholsavam',
  'church_feast',
  'annual_celebration',
  'cultural_festival',
] as const;

export const CATEGORY_LABELS: Record<(typeof CATEGORIES)[number], string> = {
  ulsavam: 'Ulsavam',
  pooram: 'Pooram',
  perunnal: 'Perunnal',
  vela: 'Vela',
  thalappoli: 'Thalappoli',
  ratholsavam: 'Ratholsavam',
  church_feast: 'Church Feast',
  annual_celebration: 'Annual Celebration',
  cultural_festival: 'Local Cultural Festival',
};

export const INSTITUTION_TYPES = ['temple', 'church'] as const;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => {
    const d = new Date(v + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Invalid calendar date');

const uuid = z.string().uuid('Invalid identifier');

export const programmeSchema = z.object({
  date: isoDate.optional().or(z.literal('')),
  time: z.string().max(40).optional().or(z.literal('')),
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional().or(z.literal('')),
});

const contactFields = {
  submitter_name: z.string().max(80).optional().or(z.literal('')),
  submitter_contact: z.string().max(120).optional().or(z.literal('')),
};

export const institutionSubmissionSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(120),
  name_local: z.string().max(160).optional().or(z.literal('')),
  type: z.enum(INSTITUTION_TYPES),
  denomination: z.string().max(80).optional().or(z.literal('')),
  district_id: z.coerce.number().int().positive(),
  taluk_id: z.coerce.number().int().positive().nullable().optional(),
  address: z.string().trim().min(5, 'Please give a recognisable address').max(300),
  latitude: z.coerce.number().min(8.0, 'Latitude is outside Kerala').max(13.0, 'Latitude is outside Kerala'),
  longitude: z.coerce.number().min(74.5, 'Longitude is outside Kerala').max(77.8, 'Longitude is outside Kerala'),
  description: z.string().trim().max(3000).optional().or(z.literal('')),
  history: z.string().max(3000).optional().or(z.literal('')),
  website: z.string().max(300).optional().or(z.literal('')),
  phone: z.string().max(30).optional().or(z.literal('')),
  source_note: z.string().max(400).optional().or(z.literal('')),
  ...contactFields,
});

export const placeSubmissionSchema = z.object({
  name: z.string().trim().min(2, 'Place name is too short').max(120),
  type: z.enum(INSTITUTION_TYPES),
  district_id: z.coerce.number().int().positive(),
  taluk_id: z.coerce.number().int().positive().nullable().optional(),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  latitude: z.coerce.number().min(8.0, 'Latitude is outside Kerala').max(13.0, 'Latitude is outside Kerala'),
  longitude: z.coerce.number().min(74.5, 'Longitude is outside Kerala').max(77.8, 'Longitude is outside Kerala'),
});

export const festivalSubmissionSchema = z.object({
  institution_id: uuid.optional().or(z.literal('')),
  place: placeSubmissionSchema.optional(),
  name: z.string().trim().min(2, 'Name is too short').max(120),
  name_local: z.string().max(160).optional().or(z.literal('')),
  category: z.enum(CATEGORIES),
  start_date: isoDate,
  end_date: isoDate,
  main_day: isoDate.optional().or(z.literal('')),
  description: z.string().trim().max(3000).optional().or(z.literal('')),
  main_day_rule: z.string().max(200).optional().or(z.literal('')),
  programmes: z.array(programmeSchema).max(12).optional().default([]),
  source_note: z.string().max(400).optional().or(z.literal('')),
  ...contactFields,
}).superRefine((val, ctx) => {
  if (!val.institution_id && !val.place) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['place'], message: 'Choose where the ulsavam is held.' });
  }
  if (val.end_date < val.start_date) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'End date cannot be before the start date' });
  }
  const start = new Date(val.start_date + 'T00:00:00Z').getTime();
  const end = new Date(val.end_date + 'T00:00:00Z').getTime();
  if ((end - start) / 86400000 > 60) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'A festival edition cannot run longer than 60 days' });
  }
  const year = Number(val.start_date.slice(0, 4));
  if (year < 2000 || year > 2100) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['start_date'], message: 'Year looks incorrect' });
  }
  if (val.main_day && (val.main_day < val.start_date || val.main_day > val.end_date)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['main_day'], message: 'Main celebration day must fall within the festival dates' });
  }
});

export const festivalUpdateSchema = z.object({
  festival_id: uuid,
  year: z.coerce.number().int().min(2000).max(2100),
  start_date: isoDate,
  end_date: isoDate,
  main_day: isoDate.optional().or(z.literal('')),
  notes: z.string().trim().min(10, 'Explain what is being corrected').max(1000),
  source_note: z.string().trim().min(5, 'Please tell us where this date comes from').max(400),
  ...contactFields,
}).superRefine((val, ctx) => {
  if (val.end_date < val.start_date) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end_date'], message: 'End date cannot be before the start date' });
  }
  if (val.main_day && (val.main_day < val.start_date || val.main_day > val.end_date)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['main_day'], message: 'Main day must fall within the festival dates' });
  }
  if (Number(val.start_date.slice(0, 4)) !== val.year) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['year'], message: 'The year must match the start date' });
  }
});

export const CORRECTION_FIELDS = {
  institution: ['name', 'name_local', 'denomination', 'address', 'description', 'history', 'website', 'phone', 'latitude', 'longitude'] as const,
  festival: ['name', 'name_local', 'category', 'description', 'main_day_rule'] as const,
  edition: ['start_date', 'end_date', 'main_day', 'notes'] as const,
};

const correctionValue = z.union([z.string().max(3000), z.number()]);

export const correctionSubmissionSchema = z.object({
  target_type: z.enum(['institution', 'festival', 'edition']),
  target_id: uuid,
  changes: z.record(z.string(), correctionValue),
  reason: z.string().trim().min(10, 'Please describe the correction').max(1000),
  source_note: z.string().max(400).optional().or(z.literal('')),
  ...contactFields,
}).superRefine((val, ctx) => {
  const allowed: readonly string[] = CORRECTION_FIELDS[val.target_type];
  const keys = Object.keys(val.changes);
  if (!keys.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes'], message: 'No changes were supplied' });
  }
  for (const k of keys) {
    if (!allowed.includes(k)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes', k], message: `Field "${k}" cannot be changed here` });
    }
  }
  if (val.target_type === 'festival' && val.changes.category !== undefined && !CATEGORIES.includes(val.changes.category as never)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['changes', 'category'], message: 'Unknown festival category' });
  }
});

export type InstitutionSubmission = z.infer<typeof institutionSubmissionSchema>;
export type FestivalSubmission = z.infer<typeof festivalSubmissionSchema>;
export type FestivalUpdateSubmission = z.infer<typeof festivalUpdateSchema>;
export type CorrectionSubmission = z.infer<typeof correctionSubmissionSchema>;
