import type { Category } from './types';

export type Lang = 'en' | 'ml';

export const CATEGORY_ML: Record<string, string> = {
  ulsavam: 'ഉത്സവം',
  pooram: 'പൂരം',
  perunnal: 'പെരുന്നാൾ',
  vela: 'വേല',
  thalappoli: 'താലപ്പൊലി',
  ratholsavam: 'രഥോത്സവം',
  church_feast: 'പള്ളി പെരുന്നാൾ',
  annual_celebration: 'വാർഷികാഘോഷം',
  cultural_festival: 'നാടൻ കലോത്സവം',
};

export const CATEGORY_META: Record<Category, { label: string; short: string }> = {
  ulsavam: { label: 'Ulsavam', short: 'Ulsavam' },
  pooram: { label: 'Pooram', short: 'Pooram' },
  perunnal: { label: 'Perunnal', short: 'Perunnal' },
  vela: { label: 'Vela', short: 'Vela' },
  thalappoli: { label: 'Thalappoli', short: 'Thalappoli' },
  ratholsavam: { label: 'Ratholsavam', short: 'Ratholsavam' },
  church_feast: { label: 'Church Feast', short: 'Church feast' },
  annual_celebration: { label: 'Annual Celebration', short: 'Annual' },
  cultural_festival: { label: 'Local Cultural Festival', short: 'Cultural' },
};

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_META) as Category[]).map((value) => ({ value, label: CATEGORY_META[value].label }));

export function categoryMeta(c: string): { label: string; short: string } {
  return CATEGORY_META[c as Category] ?? { label: c, short: c };
}

export function categoryLabel(c: string, lang: Lang = 'en'): string {
  if (lang === 'ml') return CATEGORY_ML[c] ?? categoryMeta(c).label;
  return categoryMeta(c).label;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_ML = ['ജനുവരി', 'ഫെബ്രുവരി', 'മാർച്ച്', 'ഏപ്രിൽ', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗസ്റ്റ്', 'സെപ്റ്റംബർ', 'ഒക്ടോബർ', 'നവംബർ', 'ഡിസംബർ'];
const MONTHS_SHORT_ML = ['ജന', 'ഫെബ്ര', 'മാർ', 'ഏപ്രി', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗ', 'സെപ്റ്റ', 'ഒക്ടോ', 'നവം', 'ഡിസ'];
const WEEKDAYS_ML = ['ഞായറാഴ്ച', 'തിങ്കളാഴ്ച', 'ചൊവ്വാഴ്ച', 'ബുധനാഴ്ച', 'വ്യാഴാഴ്ച', 'വെള്ളിയാഴ്ച', 'ശനിയാഴ്ച'];
const WEEKDAYS_SHORT_ML = ['ഞായർ', 'തിങ്കൾ', 'ചൊവ്വ', 'ബുധൻ', 'വ്യാഴം', 'വെള്ളി', 'ശനി'];

/** Parse YYYY-MM-DD as a local calendar date (no timezone shifting). */
export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayISO(): string {
  // Kerala Standard Time (Asia/Kolkata, UTC+05:30), matching the API's date logic
  // regardless of the visitor's own timezone.
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso)!;
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Every calendar day from `start` to `end`, inclusive (capped for safety). */
export function daysBetween(start: string, end: string, cap = 70): string[] {
  const out: string[] = [];
  const d = parseDate(start);
  const last = parseDate(end);
  if (!d || !last) return out;
  let guard = 0;
  while (d <= last && guard < cap) {
    out.push(toISO(d));
    d.setDate(d.getDate() + 1);
    guard++;
  }
  return out;
}

/** Six-week Sunday-first grid covering a Gregorian month. */
export function buildMonthGrid(
  year: number,
  month: number,
): { start: string; end: string; cells: { iso: string; date: Date; inMonth: boolean }[] } {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const end = new Date(year, month + 1, 0);
  const last = new Date(end);
  last.setDate(end.getDate() + (6 - end.getDay()));
  const cells: { iso: string; date: Date; inMonth: boolean }[] = [];
  const cur = new Date(start);
  while (cur <= last) {
    cells.push({ iso: toISO(cur), date: new Date(cur), inMonth: cur.getMonth() === month });
    cur.setDate(cur.getDate() + 1);
  }
  return { start: toISO(start), end: toISO(last), cells };
}

export function fmtDate(
  iso: string | null | undefined,
  opts: { weekday?: boolean; year?: boolean; short?: boolean; lang?: Lang } = {},
): string {
  const d = parseDate(iso);
  if (!d) return '–';
  const { weekday = false, year = true, short = false, lang = 'en' } = opts;
  const ml = lang === 'ml';
  const day = d.getDate();
  const mon = ml
    ? (short ? MONTHS_SHORT_ML : MONTHS_ML)[d.getMonth()]
    : (short ? MONTHS_SHORT : MONTHS)[d.getMonth()];
  const wd = weekday
    ? `${ml ? (short ? WEEKDAYS_SHORT_ML : WEEKDAYS_ML)[d.getDay()] : (short ? WEEKDAYS_SHORT : WEEKDAYS)[d.getDay()]}, `
    : '';
  return `${wd}${day} ${mon}${year ? ` ${d.getFullYear()}` : ''}`;
}

export function fmtDateShort(iso: string | null | undefined, lang: Lang = 'en'): string {
  return fmtDate(iso, { short: true, lang });
}

export function fmtRange(start: string | null | undefined, end: string | null | undefined, lang: Lang = 'en'): string {
  const ml = lang === 'ml';
  const months = ml ? MONTHS_ML : MONTHS;
  const monthsShort = ml ? MONTHS_SHORT_ML : MONTHS_SHORT;
  const a = parseDate(start);
  const b = parseDate(end);
  if (!a) return ml ? 'തീയതികൾ കാത്തിരിക്കുന്നു' : 'Dates awaited';
  if (!b || (a.getTime() === b.getTime())) return fmtDate(start, { weekday: true, lang });
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()}–${b.getDate()} ${months[a.getMonth()]} ${a.getFullYear()}`;
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()} ${monthsShort[a.getMonth()]} – ${b.getDate()} ${monthsShort[b.getMonth()]} ${a.getFullYear()}`;
  }
  return `${fmtDateShort(start, lang)} – ${fmtDateShort(end, lang)}`;
}

export function monthLabel(year: number, monthIndex: number, lang: Lang = 'en'): string {
  const months = lang === 'ml' ? MONTHS_ML : MONTHS;
  return `${months[monthIndex]} ${year}`;
}

/** Three-letter (or short Malayalam) month for compact date columns. */
export function monthShortLabel(date: Date | null | undefined, lang: Lang = 'en'): string {
  if (!date) return '';
  return (lang === 'ml' ? MONTHS_SHORT_ML : MONTHS_SHORT)[date.getMonth()] ?? '';
}

/** Weekday header labels for the calendar grid (English is short, Malayalam full). */
export function weekdayLabels(lang: Lang = 'en'): string[] {
  return lang === 'ml' ? WEEKDAYS_SHORT_ML : WEEKDAYS_SHORT;
}

export function weekdayShort(iso: string, lang: Lang = 'en'): string {
  const d = parseDate(iso);
  if (!d) return '';
  return (lang === 'ml' ? WEEKDAYS_SHORT_ML : WEEKDAYS_SHORT)[d.getDay()];
}

export function daysUntil(iso: string | null | undefined, fromISO = todayISO()): number | null {
  const d = parseDate(iso);
  const from = parseDate(fromISO);
  if (!d || !from) return null;
  return Math.round((d.getTime() - from.getTime()) / 86400000);
}

export function countdownLabel(iso: string | null | undefined, fromISO = todayISO(), lang: Lang = 'en'): string {
  const n = daysUntil(iso, fromISO);
  if (n === null) return '';
  const ml = lang === 'ml';
  if (n < 0) {
    const d = Math.abs(n);
    return ml ? `${d} ദിവസം മുൻപ്` : `${d} day${d === 1 ? '' : 's'} ago`;
  }
  if (n === 0) return ml ? 'ഇന്ന്' : 'Today';
  if (n === 1) return ml ? 'നാളെ' : 'Tomorrow';
  if (n < 14) return ml ? `${n} ദിവസത്തിൽ` : `In ${n} days`;
  if (n < 60) return ml ? `${Math.round(n / 7)} ആഴ്ചയിൽ` : `In ${Math.round(n / 7)} weeks`;
  return ml ? `${Math.round(n / 30)} മാസത്തിൽ` : `In ${Math.round(n / 30)} months`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  const diff = Date.now() - d.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(toISO(d), { short: true });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return `${fmtDate(toISO(d), { short: true })}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
}

/** The festival edition label relative to the requested window. */
export function editionLabel(
  ed: { start_date: string; end_date: string; main_day: string | null; year: number } | null | undefined,
  lang: Lang = 'en',
): string {
  if (!ed) return lang === 'ml' ? 'തീയതികൾ കാത്തിരിക്കുന്നു' : 'Dates awaited';
  return fmtRange(ed.start_date, ed.end_date, lang);
}

export function statusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'pending':
      return { label: 'Pending review', className: 'border-forest-500/35 bg-forest-100 text-forest-700' };
    case 'approved':
      return { label: 'Approved & published', className: 'border-ink-500/30 bg-ink-900 text-ivory-50' };
    case 'rejected':
      return { label: 'Not accepted', className: 'border-terracotta-500/35 bg-terracotta-100 text-terracotta-700' };
    case 'needs_info':
      return { label: 'More information needed', className: 'border-ink-500/35 bg-ivory-100 text-ink-700' };
    default:
      return { label: status, className: 'border-line/15 bg-ivory-100 text-ink-600' };
  }
}

export const KIND_LABELS: Record<string, string> = {
  institution: 'New temple or church',
  festival: 'New festival',
  festival_update: 'Festival date update',
  correction: 'Correction',
};

export const KIND_LABELS_ML: Record<string, string> = {
  institution: 'പുതിയ ക്ഷേത്രം അല്ലെങ്കിൽ പള്ളി',
  festival: 'പുതിയ ഉത്സവം',
  festival_update: 'ഉത്സവ തീയതി പുതുക്കൽ',
  correction: 'തിരുത്തൽ',
};

export function kindLabel(kind: string, lang: Lang = 'en'): string {
  return lang === 'ml' ? KIND_LABELS_ML[kind] ?? KIND_LABELS[kind] ?? kind : KIND_LABELS[kind] ?? kind;
}

export function googleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function googleMapsPlaceUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function mapsCopyText(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function slugLabel(s: string): string {
  return s.replace(/-/g, ' ');
}

export function isUpcoming(start: string | null | undefined, end: string | null | undefined, today = todayISO()): boolean {
  return Boolean(end && end >= today);
}

export function inRange(start: string | null | undefined, end: string | null | undefined, from: string, to: string): boolean {
  if (!start || !end) return false;
  return end >= from && start <= to;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
}
