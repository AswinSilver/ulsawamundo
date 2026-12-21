import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { usePageMeta } from '@/lib/meta';
import {
  CATEGORY_META,
  buildMonthGrid,
  categoryLabel,
  daysBetween,
  fmtDateShort,
  fmtRange,
  monthLabel,
  parseDate,
  toISO,
  todayISO,
  weekdayLabels,
} from '@/lib/format';
import { malayalamDateLabel, malayalamMonthsInGregorianMonth, toMalayalamDate } from '@/lib/malayalamCalendar';
import { useI18n } from '@/lib/i18n';
import type { CalendarItem, Category, Division } from '@/lib/types';
import { Crumbs, ErrorBlock, LoadingBlock, Select } from '@/components/ui';

const CATS = Object.keys(CATEGORY_META) as Category[];

export default function CalendarPage() {
  const { t, lang } = useI18n();
  usePageMeta({
    title: t('Festival calendar', 'ഉത്സവ കലണ്ടർ'),
    description: t(
      'Month-by-month festival calendar for Kerala: ulsavams, poorams, velas and perunnals at temples and churches, each edition with its own verified dates.',
      'കേരളത്തിലെ മാസം തോറുമുള്ള ഉത്സവ കലണ്ടർ: ക്ഷേത്രങ്ങളിലും പള്ളികളിലും നടക്കുന്ന ഉത്സവങ്ങൾ, പൂരങ്ങൾ, വേലകൾ, പെരുന്നാളുകൾ; ഓരോ പതിപ്പിനും സ്ഥിരീകരിച്ച തീയതികൾ.',
    ),
    path: '/calendar',
  });
  const WEEKDAYS = weekdayLabels(lang);
  const today = todayISO();
  const now = parseDate(today)!;
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState<string | null>(today);
  const [category, setCategory] = useState<string>('');
  const [district, setDistrict] = useState<string>('');
  const [type, setType] = useState<string>('');

  const divisions = useAsync(() => publicGet<{ districts: Division[] }>('/geo/divisions'), []);

  // 6-week grid covering the month
  const grid = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const cal = useAsync(
    () =>
      publicGet<{ from: string; to: string; items: CalendarItem[] }>('/festivals/calendar', {
        from: grid.start,
        to: grid.end,
        category: category || undefined,
        district: district || undefined,
        type: type || undefined,
      }),
    [grid.start, grid.end, category, district, type],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of cal.data?.items ?? []) {
      for (const day of daysBetween(item.start_date, item.end_date)) {
        const arr = map.get(day) ?? [];
        arr.push(item);
        map.set(day, arr);
      }
    }
    return map;
  }, [cal.data]);

  const monthItems = useMemo(() => {
    const from = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const to = toISO(new Date(year, month + 1, 0));
    return (cal.data?.items ?? []).filter((i) => i.end_date >= from && i.start_date <= to).sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [cal.data, year, month]);

  const move = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setSelectedDay(null);
  };
  const goToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDay(today);
  };

  const selItems = selectedDay ? byDay.get(selectedDay) ?? [] : [];
  const hasFilters = Boolean(category || district || type);

  return (
    <div className="container-x py-8 sm:py-12">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: t('Festival calendar', 'ഉത്സവ കലണ്ടർ') }]} />
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[65ch]">
          <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
            {t('Festival calendar', 'ഉത്സവ കലണ്ടർ')}
          </h1>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-600">
            {t(
              'Every verified edition overlapping each day of the month. Festivals that run for several days appear on each day they are celebrated.',
              'മാസത്തിലെ ഓരോ ദിവസത്തിലും വരുന്ന സ്ഥിരീകരിച്ച പതിപ്പുകൾ. പല ദിവസം നീണ്ടുനിൽക്കുന്ന ഉത്സവങ്ങൾ ആഘോഷിക്കുന്ന ഓരോ ദിവസത്തിലും പ്രത്യക്ഷപ്പെടും.',
            )}
          </p>
        </div>
        <Link to="/upcoming" className="shrink-0 text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
          {t('List view', 'ലിസ്റ്റ് രൂപം')}
        </Link>
      </div>

      <div className="mt-8 flex flex-col gap-4 border-y border-rule py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => move(-1)}
            className="grid h-9 w-9 place-items-center rounded-[4px] border border-rule text-ink-800 transition-colors hover:border-ink-900 hover:text-ink-900"
            aria-label={t('Previous month', 'മുൻ മാസം')}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="flex min-w-0 flex-col items-center">
            <h2 className="text-center font-display text-[24px] font-semibold leading-tight text-ink-900 sm:min-w-[210px]">
              {monthLabel(year, month, lang)}
            </h2>
            <p className="mt-0.5 text-center text-[13px] leading-snug text-ink-600">
              <span className="hidden sm:inline">{t('Malayalam calendar', 'മലയാളം കലണ്ടർ')}: </span>
              {malayalamMonthsInGregorianMonth(year, month, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => move(1)}
            className="grid h-9 w-9 place-items-center rounded-[4px] border border-rule text-ink-800 transition-colors hover:border-ink-900 hover:text-ink-900"
            aria-label={t('Next month', 'അടുത്ത മാസം')}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
          <button type="button" onClick={goToday} className="btn-ghost btn-sm ml-1">
            {t('Today', 'ഇന്ന്')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-[calc(50%-0.25rem)] min-w-[150px] sm:w-[180px]"
            aria-label={t('Filter calendar by tradition', 'പാരമ്പര്യം അനുസരിച്ച് കലണ്ടർ ഫിൽട്ടർ ചെയ്യുക')}
          >
            <option value="">{t('All traditions', 'എല്ലാ പാരമ്പര്യങ്ങളും')}</option>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c, lang)}
              </option>
            ))}
          </Select>
          <Select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-[calc(50%-0.25rem)] min-w-[150px] sm:w-[160px]"
            aria-label={t('Filter calendar by institution type', 'സ്ഥാപന തരം അനുസരിച്ച് കലണ്ടർ ഫിൽട്ടർ ചെയ്യുക')}
          >
            <option value="">{t('All places', 'എല്ലാ സ്ഥലങ്ങളും')}</option>
            <option value="temple">{t('Temples', 'ക്ഷേത്രങ്ങൾ')}</option>
            <option value="church">{t('Churches', 'പള്ളികൾ')}</option>
          </Select>
          <Select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full sm:w-[216px]"
            aria-label={t('Filter calendar by district', 'ജില്ല അനുസരിച്ച് കലണ്ടർ ഫിൽട്ടർ ചെയ്യുക')}
          >
            <option value="">{t('All districts', 'എല്ലാ ജില്ലകളും')}</option>
            {(divisions.data?.districts ?? []).map((d) => (
              <option key={d.id} value={d.slug}>
                {lang === 'ml' && d.name_ml ? d.name_ml : d.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {hasFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {category && (
            <button type="button" onClick={() => setCategory('')} className="font-medium text-flame underline decoration-flame/50 underline-offset-4 hover:decoration-flame">
              {categoryLabel(category as Category, lang)} (×)
            </button>
          )}
          {district && (
            <button type="button" onClick={() => setDistrict('')} className="font-medium text-flame underline decoration-flame/50 underline-offset-4 hover:decoration-flame">
              {(divisions.data?.districts ?? []).find((d) => d.slug === district)?.name ?? district} (×)
            </button>
          )}
          {type && (
            <button type="button" onClick={() => setType('')} className="font-medium text-flame underline decoration-flame/50 underline-offset-4 hover:decoration-flame">
              {type === 'temple' ? t('Temples', 'ക്ഷേത്രങ്ങൾ') : t('Churches', 'പള്ളികൾ')} (×)
            </button>
          )}
          <button type="button" onClick={() => { setCategory(''); setDistrict(''); setType(''); }} className="text-ink-600 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
            {t('Clear all filters', 'എല്ലാ ഫിൽട്ടറുകളും മാറ്റുക')}
          </button>
        </div>
      )}

      {cal.error ? (
        <div className="mt-8">
          <ErrorBlock error={cal.error} onRetry={cal.reload} />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
          {/* grid */}
          <div className="relative min-w-0">
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-l border-t border-rule">
              {WEEKDAYS.map((w) => (
                <div key={w} className="th border-b border-r border-rule px-2 py-2">
                  {w}
                </div>
              ))}
              {grid.cells.map((cell) => {
                const items = byDay.get(cell.iso) ?? [];
                const isToday = cell.iso === today;
                const isSel = cell.iso === selectedDay;
                const ml = toMalayalamDate(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(cell.iso)}
                    className={clsx('cal-day', !cell.inMonth && 'cal-day-out', isSel && 'cal-day-sel')}
                    aria-label={`${fmtDateShort(cell.iso, lang)}, ${malayalamDateLabel(cell.iso, lang)}${items.length ? `, ${items.length} ${t(items.length === 1 ? 'festival' : 'festivals', 'ഉത്സവങ്ങൾ')}` : ''}`}
                    aria-pressed={isSel}
                  >
                    <span className="flex items-start justify-between gap-1">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span
                          className={clsx(
                            'tnum text-sm leading-none',
                            isToday
                              ? 'font-semibold text-ink-900 underline decoration-ink-900 decoration-2 underline-offset-[3px]'
                              : cell.inMonth
                                ? 'font-medium text-ink-800'
                                : 'text-ink-400',
                          )}
                        >
                          {cell.date.getDate()}
                        </span>
                        <span
                          className={clsx(
                            'tnum text-[13px] leading-none',
                            ml.day === 1
                              ? 'font-semibold text-ink-700'
                              : cell.inMonth
                                ? 'text-ink-500'
                                : 'text-ink-400',
                          )}
                        >
                          {ml.day}
                        </span>
                      </span>
                      {items.length > 1 && cell.inMonth && <span className="tnum text-[13px] font-medium leading-none text-ink-500">{items.length}</span>}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
                      {items.length > 0 && cell.inMonth && (
                        <span className="flex items-center gap-0.5 sm:hidden" aria-hidden>
                          {items.slice(0, 3).map((it) => (
                            <span key={it.edition_id} className={clsx('h-[5px] w-[5px] rounded-[1px]', it.start_date === cell.iso ? 'bg-ink-900' : 'bg-ink-400')} />
                          ))}
                        </span>
                      )}
                      {items.slice(0, 2).map((it) => {
                        const isStart = it.start_date === cell.iso;
                        return (
                          <span key={it.edition_id} className={clsx('cal-event hidden items-start gap-1 sm:flex', !isStart && 'font-normal opacity-70')}>
                            {isStart && <span className="mt-[5px] h-[5px] w-[5px] shrink-0 rounded-[1px] bg-ink-900" aria-hidden />}
                            <span className="line-clamp-3 min-w-0 break-words">{it.festival_name}</span>
                          </span>
                        );
                      })}
                      {items.length > 2 && (
                        <span className="tnum hidden text-[13px] font-medium text-ink-500 sm:block">
                          +{items.length - 2} {t('more', 'കൂടുതൽ')}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            {cal.loading && !cal.data && (
              <div className="absolute inset-0 grid place-items-center bg-paper/75">
                <LoadingBlock label={t('Loading calendar…', 'കലണ്ടർ ലോഡ് ചെയ്യുന്നു…')} className="!py-0" />
              </div>
            )}
          </div>

          {/* day panel and month list */}
          <aside className="flex min-w-0 flex-col gap-10">
            <section>
              <div className="flex items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
                  {selectedDay ? fmtDateShort(selectedDay, lang) : t('Pick a day', 'ഒരു ദിവസം തിരഞ്ഞെടുക്കുക')}
                </h2>
                {selectedDay && <span className="tnum text-[13px] text-ink-500">{selItems.length}</span>}
              </div>
              {selectedDay && (
                <p className="mt-1 text-sm font-medium text-ink-700">{malayalamDateLabel(selectedDay, lang)}</p>
              )}
              {selectedDay && (
                <p className="mt-1 text-sm text-ink-500">
                  {selItems.length
                    ? lang === 'ml'
                      ? `ഈ ദിവസം ${selItems.length} ഉത്സവ പതിപ്പ്`
                      : `${selItems.length} festival edition${selItems.length === 1 ? '' : 's'} on this day`
                    : t('No festival edition on this day', 'ഈ ദിവസം ഉത്സവ പതിപ്പുകളൊന്നുമില്ല')}
                </p>
              )}
              {selItems.length > 0 && (
                <ul>
                  {selItems.map((it) => (
                    <li key={it.edition_id} className="border-b border-rule">
                      <Link to={`/festivals/${it.festival_slug}`} className="group block py-3 no-underline">
                        <span className="block text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                          {it.festival_name}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-600">
                          {categoryLabel(it.category, lang)}, {it.institution_name}
                          {it.taluk_name ? `, ${it.taluk_name}` : ''}, {it.district_name}
                        </span>
                        <span className="tnum mt-0.5 block text-sm text-ink-500">
                          {fmtRange(it.start_date, it.end_date, lang)}
                          {it.main_day ? `, ${t('main day', 'പ്രധാന ദിവസം')} ${fmtDateShort(it.main_day, lang)}` : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {selectedDay && selItems.length === 0 && (
                <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
                  {t(
                    'Nothing in the calendar for this day yet. Not every festival has announced its next dates. We only publish what has been verified.',
                    'ഈ ദിവസത്തേക്ക് കലണ്ടറിൽ ഇതുവരെ ഒന്നുമില്ല. എല്ലാ ഉത്സവങ്ങളും അടുത്ത തീയതികൾ പ്രഖ്യാപിച്ചിട്ടില്ല. സ്ഥിരീകരിച്ചവ മാത്രമേ ഞങ്ങൾ പ്രസിദ്ധീകരിക്കൂ.',
                  )}
                </p>
              )}
            </section>

            <section>
              <div className="flex items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{monthLabel(year, month, lang)}</h2>
                <span className="tnum text-[13px] text-ink-500">{monthItems.length}</span>
              </div>
              {cal.loading && !cal.data ? (
                <div className="py-5">
                  <LoadingBlock className="!py-0" />
                </div>
              ) : monthItems.length ? (
                <ul>
                  {monthItems.map((it) => (
                    <li key={it.edition_id} className="border-b border-rule">
                      <button type="button" onClick={() => setSelectedDay(it.start_date)} className="flex w-full items-baseline gap-3 py-2.5 text-left">
                        <span className="tnum w-[58px] shrink-0 text-sm font-medium leading-snug text-ink-600">
                          {fmtDateShort(it.start_date, lang).replace(/ \d{4}$/, '')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-snug text-ink-900">{it.festival_name}</span>
                          <span className="block text-sm leading-snug text-ink-500">
                            {it.institution_name}, {it.district_name}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
                  {lang === 'ml'
                    ? `${monthLabel(year, month, 'ml')} മാസത്തിൽ പ്രസിദ്ധീകരിച്ച പതിപ്പുകളൊന്നുമില്ല${hasFilters ? ' (നിലവിലുള്ള ഫിൽട്ടറുകൾ പ്രകാരം)' : ''}. `
                    : `No published editions fall in ${monthLabel(year, month)}${hasFilters ? ' with the current filters' : ''}. `}
                  <Link to="/upcoming" className="link-quiet">
                    {t('See all upcoming dates', 'എല്ലാ വരാനിരിക്കുന്ന തീയതികളും കാണുക')}
                  </Link>
                </p>
              )}
            </section>

            <section className="border-t border-rule pt-5">
              <h2 className="text-[15px] font-semibold text-ink-900">{t('Why dates move each year', 'എന്തുകൊണ്ട് തീയതികൾ എല്ലാ വർഷവും മാറുന്നു')}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-600">
                {t(
                  'Most temple festivals are fixed to the Malayalam calendar or to temple-specific rules, so their Gregorian dates change annually. Each year is stored as its own edition. Nothing is copied forward automatically.',
                  'മിക്ക ക്ഷേത്രോത്സവങ്ങളും മലയാള മാസമോ ക്ഷേത്രത്തിന്റെ പ്രത്യേക നിയമങ്ങളോ അനുസരിച്ചാണ് നിശ്ചയിക്കുന്നത്, അതിനാൽ ഇംഗ്ലീഷ് കലണ്ടർ തീയതികൾ എല്ലാ വർഷവും മാറും. ഓരോ വർഷവും പ്രത്യേക പതിപ്പായി സൂക്ഷിക്കുന്നു. ഒന്നും സ്വയം പകർത്തില്ല.',
                )}
              </p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
