import { Church, Landmark } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { countdownLabel, fmtDateShort, fmtRange, monthShortLabel, parseDate, todayISO } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { FestivalCardItem, InstitutionListItem, OverviewUpcomingItem } from '@/lib/types';

export function FestivalCard({ item }: { item: FestivalCardItem; compact?: boolean }) {
  const { t, lang } = useI18n();
  const ed = item.edition;
  const photo = item.photo?.medium ?? item.institution.thumb ?? null;
  return (
    <Link to={`/festivals/${item.slug}`} className="group flex flex-col no-underline">
      <div className="aspect-[16/10] overflow-hidden bg-sunk">
        {photo ? (
          <img src={photo} alt={item.name} loading="lazy" className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-90" />
        ) : (
          <div className="grid h-full w-full place-items-center">
            <Landmark size={28} className="text-ink-400" aria-hidden />
          </div>
        )}
      </div>
      <p className="mt-3 text-[13px] text-ink-500">
        {ed.year}, {fmtRange(ed.start_date, ed.end_date, lang)}
      </p>
      <h3 className="mt-1 font-display text-[20px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
        {item.name}
      </h3>
      {item.name_local && <p className="ml font-ml text-[15px] text-ink-600">{item.name_local}</p>}
      <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
        {item.institution.name}, {item.institution.taluk ? `${item.institution.taluk.name}, ` : ''}
        {item.institution.district.name}
      </p>
      <p className="mt-2 text-sm font-medium text-ink-700">
        {ed.main_day
          ? `${t('Main day', 'പ്രധാന ദിവസം')} ${fmtDateShort(ed.main_day, lang)}, ${countdownLabel(ed.start_date, undefined, lang)}`
          : countdownLabel(ed.start_date, undefined, lang)}
      </p>
    </Link>
  );
}

/** Plain hairline row: big date numeral left, name and place, countdown right. */
export function UpcomingRow({ item, last }: { item: OverviewUpcomingItem; last?: boolean }) {
  const { t, lang } = useI18n();
  const d = parseDate(item.start_date);
  const month = monthShortLabel(d, lang);
  const photo = item.photo?.medium ?? null;
  const today = todayISO();
  const liveToday = item.start_date <= today && item.end_date >= today;
  return (
    <Link
      to={`/festivals/${item.festival_slug}`}
      className={clsx(
        'group grid grid-cols-[56px_minmax(0,1fr)] gap-x-4 gap-y-2 py-5 no-underline sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:items-start sm:gap-x-7 sm:py-6',
        !last && 'border-b border-rule',
      )}
    >
      <div className="flex flex-col">
        <span className="tnum font-display text-[28px] font-semibold leading-none text-ink-900">
          {d ? d.getDate() : '–'}
        </span>
        <span className="mt-1.5 text-[13px] font-medium leading-tight text-ink-600">
          {month} {d?.getFullYear()}
        </span>
      </div>
      <div className="min-w-0">
        <h3 className="font-display text-[20px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
          {item.festival_name}
        </h3>
        <p className="mt-1 text-[15px] leading-snug text-ink-600">
          {item.institution_name}, {item.taluk_name ? `${item.taluk_name}, ` : ''}
          {item.district_name}
        </p>
        <p className="mt-1 text-sm leading-snug text-ink-500">
          {fmtRange(item.start_date, item.end_date, lang)}
          {item.main_day && item.main_day !== item.start_date
            ? `, ${t('main day', 'പ്രധാന ദിവസം')} ${fmtDateShort(item.main_day, lang)}`
            : ''}
          {liveToday ? `, ${t('on today', 'ഇന്ന്')}` : ''}
        </p>
      </div>
      <div className="col-start-2 flex items-center justify-between gap-4 sm:col-start-3 sm:flex-col sm:items-end sm:justify-start">
        <span className="tnum whitespace-nowrap text-sm font-medium text-ink-700">
          {countdownLabel(item.start_date, undefined, lang)}
        </span>
        {photo && (
          <span className="hidden h-16 w-24 shrink-0 overflow-hidden bg-sunk sm:block">
            <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
          </span>
        )}
      </div>
    </Link>
  );
}

/** Plain hairline list item for a temple or church. */
export function InstitutionCard({ item }: { item: InstitutionListItem }) {
  const { t, lang } = useI18n();
  const thumb = item.primary_photo?.medium ?? null;
  return (
    <Link to={`/institutions/${item.slug}`} className="group flex gap-4 border-b border-rule py-4 no-underline">
      {thumb && (
        <span className="hidden h-[68px] w-[96px] shrink-0 overflow-hidden bg-sunk sm:block">
          <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
            {item.name}
          </span>
          {item.name_local && <span className="font-ml text-[15px] leading-snug text-ink-600">{item.name_local}</span>}
        </span>
        <span className="mt-1 block text-sm leading-snug text-ink-500">
          {item.type === 'church' ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}
          {item.denomination ? `, ${item.denomination}` : ''}
          {`, ${item.taluk ? `${item.taluk.name}, ` : ''}${item.district.name}`}
        </span>
        {(item.festival_count > 0 || item.next_edition) && (
          <span className="mt-1 block text-sm leading-snug text-ink-700">
            {item.festival_count > 0
              ? lang === 'ml'
                ? `${item.festival_count} ഉത്സവം`
                : `${item.festival_count} festival${item.festival_count === 1 ? '' : 's'}`
              : ''}
            {item.next_edition
              ? `${item.festival_count > 0 ? ', ' : ''}${item.next_edition.festival_name}, ${fmtDateShort(item.next_edition.start_date, lang)}`
              : ''}
          </span>
        )}
      </span>
    </Link>
  );
}

export function TypeIcon({ type, size = 15 }: { type: string; size?: number }) {
  return type === 'church' ? <Church size={size} /> : <Landmark size={size} />;
}
