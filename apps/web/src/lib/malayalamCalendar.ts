import type { Lang } from './format';

/**
 * Malayalam calendar (Kollavarsham) conversion.
 *
 * Months are solar: a month begins on the day of the Sun's sidereal
 * Sankranti into the corresponding zodiac sign. Following the Kerala
 * panchangam convention used by Malayalam calendar publishers, if the
 * Sankranti falls before 1:00 PM IST the same day is the first of the month;
 * otherwise the next day is.
 *
 * The Sankranti instant is computed from the Sun's apparent geocentric
 * longitude (Meeus low precision series) minus the Lahiri ayanamsa, which is
 * accurate to a few minutes for the years shown in the calendar.
 */

export interface MalayalamDate {
  /** Kollavarsham year, e.g. 1202. */
  year: number;
  /** 0 = Chingam ... 11 = Karkidakam. */
  month: number;
  /** Day of the Malayalam month, starting at 1. */
  day: number;
  monthEn: string;
  monthMl: string;
}

export const MALAYALAM_MONTHS: { en: string; ml: string; sign: number }[] = [
  { en: 'Chingam', ml: 'ചിങ്ങം', sign: 4 }, // Simha
  { en: 'Kanni', ml: 'കന്നി', sign: 5 }, // Kanya
  { en: 'Thulam', ml: 'തുലാം', sign: 6 }, // Tula
  { en: 'Vrischikam', ml: 'വൃശ്ചികം', sign: 7 }, // Vrischika
  { en: 'Dhanu', ml: 'ധനു', sign: 8 }, // Dhanu
  { en: 'Makaram', ml: 'മകരം', sign: 9 }, // Makara
  { en: 'Kumbham', ml: 'കുംഭം', sign: 10 }, // Kumbha
  { en: 'Meenam', ml: 'മീനം', sign: 11 }, // Meena
  { en: 'Medam', ml: 'മേടം', sign: 0 }, // Mesha
  { en: 'Edavam', ml: 'ഇടവം', sign: 1 }, // Vrishabha
  { en: 'Mithunam', ml: 'മിഥുനം', sign: 2 }, // Mithuna
  { en: 'Karkidakam', ml: 'കർക്കിടകം', sign: 3 }, // Karka
];

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
/** Cutoff in IST hours: Sankranti before 1:00 PM keeps the same civil day. */
const SANKRANTI_CUTOFF_HOURS = 13;

function sunLongitude(jd: number): number {
  const t = (jd - 2451545.0) / 36525;
  const l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
  const m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
  const c =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m * RAD) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * m * RAD) +
    0.000289 * Math.sin(3 * m * RAD);
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  return ((lambda % 360) + 360) % 360;
}

function lahiriAyanamsa(jd: number): number {
  // Lahiri ayanamsa at J2000.0 is 23°51'11.3"; general precession is about 50.29"/year.
  const years = (jd - 2451545.0) / 365.25;
  return 23.85314 + 0.0139694 * years;
}

function siderealLongitude(jd: number): number {
  return (((sunLongitude(jd) - lahiriAyanamsa(jd)) % 360) + 360) % 360;
}

/** Julian day for 00:00 IST on a Gregorian date, plus hours in IST. */
function istJD(year: number, month: number, day: number, hoursIST: number): number {
  return Date.UTC(year, month - 1, day) / DAY_MS + 2440587.5 + (hoursIST - 5.5) / 24;
}

/** Instant (JD) when the sidereal Sun enters zodiac sign `sign` during `year`. */
function sankrantiJD(year: number, sign: number): number {
  let lo = istJD(year, 1, 1, 0);
  let hi = istJD(year + 1, 1, 1, 0);
  const target = sign * 30;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const s = siderealLongitude(mid);
    const diff = ((s - target + 540) % 360) - 180;
    if (diff < 0) lo = mid;
    else hi = mid;
  }
  return hi;
}

interface MonthStart {
  /** UTC day number of the Gregorian date on which this Malayalam month begins. */
  utcDay: number;
  year: number;
  month: number;
  /** Gregorian year in which the month begins. */
  gregorianYear: number;
  gregorianMonth: number;
  gregorianDay: number;
}

function utcDayNumber(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

function isoToUtcDay(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return NaN;
  return utcDayNumber(Number(m[1]), Number(m[2]), Number(m[3]));
}

function utcDayToISO(day: number): string {
  const d = new Date(day * DAY_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

const yearCache = new Map<number, MonthStart[]>();

/** All Malayalam month starts that fall inside Gregorian year `gy`, in order. */
function startsForGregorianYear(gy: number): MonthStart[] {
  const cached = yearCache.get(gy);
  if (cached) return cached;
  const out: MonthStart[] = [];
  for (let month = 0; month < MALAYALAM_MONTHS.length; month++) {
    const def = MALAYALAM_MONTHS[month]!;
    const jd = sankrantiJD(gy, def.sign);
    // Convert the instant to IST civil date and time of day.
    const istMs = (jd - 2440587.5) * DAY_MS + 5.5 * 3600 * 1000;
    const ist = new Date(istMs);
    const hours = ist.getUTCHours() + ist.getUTCMinutes() / 60 + ist.getUTCSeconds() / 3600;
    let dayNumber = utcDayNumber(ist.getUTCFullYear(), ist.getUTCMonth() + 1, ist.getUTCDate());
    if (hours >= SANKRANTI_CUTOFF_HOURS) dayNumber += 1;
    const start = new Date(dayNumber * DAY_MS);
    const gregorianYear = start.getUTCFullYear();
    // Chingam to Dhanu begin in the Gregorian year that names the Kollavarsham year + 824;
    // Makaram to Karkidakam begin in the following Gregorian year.
    const kollavarshamYear = month <= 4 ? gregorianYear - 824 : gregorianYear - 825;
    out.push({
      utcDay: dayNumber,
      year: kollavarshamYear,
      month,
      gregorianYear,
      gregorianMonth: start.getUTCMonth() + 1,
      gregorianDay: start.getUTCDate(),
    });
  }
  out.sort((a, b) => a.utcDay - b.utcDay);
  yearCache.set(gy, out);
  return out;
}

/** First day of a Malayalam month as YYYY-MM-DD. */
export function malayalamMonthStart(kollavarshamYear: number, month: number): string {
  const gy = month <= 4 ? kollavarshamYear + 824 : kollavarshamYear + 825;
  const starts = startsForGregorianYear(gy);
  const found = starts.find((s) => s.month === month && s.year === kollavarshamYear);
  if (found) return utcDayToISO(found.utcDay);
  // Defensive fallback if a computed start slipped into a neighbouring Gregorian year.
  const nearby = [...startsForGregorianYear(gy - 1), ...startsForGregorianYear(gy + 1)].find(
    (s) => s.month === month && s.year === kollavarshamYear,
  );
  return nearby ? utcDayToISO(nearby.utcDay) : '';
}

/** Convert a Gregorian YYYY-MM-DD date to its Malayalam (Kollavarsham) date. */
export function toMalayalamDate(iso: string): MalayalamDate {
  const dayNumber = isoToUtcDay(iso);
  const d = new Date(dayNumber * DAY_MS);
  const gy = d.getUTCFullYear();
  const candidates = [...startsForGregorianYear(gy - 1), ...startsForGregorianYear(gy)];
  let current: MonthStart | undefined;
  for (const s of candidates) {
    if (s.utcDay <= dayNumber) current = s;
    else break;
  }
  if (!current) {
    // Should not happen for valid modern dates; fall back to the earliest computed start.
    current = startsForGregorianYear(gy)[0]!;
  }
  const def = MALAYALAM_MONTHS[current.month]!;
  return {
    year: current.year,
    month: current.month,
    day: dayNumber - current.utcDay + 1,
    monthEn: def.en,
    monthMl: def.ml,
  };
}

/** "Dhanu 5, 1202" / "ധനു 5, 1202". */
export function malayalamDateLabel(iso: string, lang: Lang = 'en'): string {
  const m = toMalayalamDate(iso);
  return `${lang === 'ml' ? m.monthMl : m.monthEn} ${m.day}, ${m.year}`;
}

/** Short "Dhanu 5" / "ധനു 5" for compact controls. */
export function malayalamDateShort(iso: string, lang: Lang = 'en'): string {
  const m = toMalayalamDate(iso);
  return `${lang === 'ml' ? m.monthMl : m.monthEn} ${m.day}`;
}

/** "Dhanu 1202" / "ധനു 1202" for a Malayalam month. */
export function malayalamMonthLabel(kollavarshamYear: number, month: number, lang: Lang = 'en'): string {
  const def = MALAYALAM_MONTHS[month] ?? MALAYALAM_MONTHS[0]!;
  return `${lang === 'ml' ? def.ml : def.en} ${kollavarshamYear}`;
}

/**
 * Malayalam month or months overlapping a Gregorian month, e.g.
 * "Vrischikam – Dhanu 1202" / "വൃശ്ചികം – ധനു 1202".
 */
export function malayalamMonthsInGregorianMonth(year: number, monthIndex: number, lang: Lang = 'en'): string {
  const first = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
  const lastDate = new Date(Date.UTC(year, monthIndex + 1, 0));
  const last = utcDayToISO(lastDate.getTime() / DAY_MS);
  const a = toMalayalamDate(first);
  const b = toMalayalamDate(last);
  const name = (m: MalayalamDate) => (lang === 'ml' ? m.monthMl : m.monthEn);
  if (a.month === b.month && a.year === b.year) return `${name(a)} ${a.year}`;
  if (a.year === b.year) return `${name(a)} – ${name(b)} ${b.year}`;
  return `${name(a)} ${a.year} – ${name(b)} ${b.year}`;
}
