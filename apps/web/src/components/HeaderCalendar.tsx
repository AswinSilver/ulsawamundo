import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { publicGet } from '@/lib/api';
import {
  buildMonthGrid,
  categoryLabel,
  daysBetween,
  fmtDate,
  fmtDateShort,
  fmtRange,
  monthLabel,
  parseDate,
  toISO,
  todayISO,
  weekdayLabels,
} from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { useI18n } from '@/lib/i18n';
import {
  malayalamDateLabel,
  malayalamDateShort,
  malayalamMonthsInGregorianMonth,
  toMalayalamDate,
} from '@/lib/malayalamCalendar';
import type { CalendarItem } from '@/lib/types';

function CalendarPanel({ onClose, panelRef }: { onClose: () => void; panelRef: RefObject<HTMLDivElement> }) {
  const { t, lang } = useI18n();
  const today = todayISO();
  const todayDate = parseDate(today)!;
  const [view, setView] = useState(() => ({ year: todayDate.getFullYear(), month: todayDate.getMonth() }));
  const [selected, setSelected] = useState(today);

  const WEEKDAYS = weekdayLabels(lang);
  const grid = useMemo(() => buildMonthGrid(view.year, view.month), [view]);
  const cal = useAsync(
    () => publicGet<{ from: string; to: string; items: CalendarItem[] }>('/festivals/calendar', { from: grid.start, to: grid.end }),
    [grid.start, grid.end],
  );

  // Ignore data from the previous month while the next month is loading.
  const items = useMemo(() => {
    if (!cal.data || cal.data.from !== grid.start || cal.data.to !== grid.end) return [];
    return cal.data.items;
  }, [cal.data, grid.start, grid.end]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      for (const day of daysBetween(item.start_date, item.end_date)) {
        const arr = map.get(day) ?? [];
        arr.push(item);
        map.set(day, arr);
      }
    }
    return map;
  }, [items]);

  const loading = cal.loading;
  const selItems = useMemo(() => {
    const list = [...(byDay.get(selected) ?? [])];
    list.sort((a, b) => {
      const aStarts = a.start_date === selected ? 0 : 1;
      const bStarts = b.start_date === selected ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.festival_name.localeCompare(b.festival_name);
    });
    return list;
  }, [byDay, selected]);

  const mlMonths = malayalamMonthsInGregorianMonth(view.year, view.month, lang);
  const selMl = selected ? malayalamDateLabel(selected, lang) : '';

  const move = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1);
    const isCurrentMonth = d.getFullYear() === todayDate.getFullYear() && d.getMonth() === todayDate.getMonth();
    setView({ year: d.getFullYear(), month: d.getMonth() });
    setSelected(isCurrentMonth ? today : toISO(d));
  };

  const goToday = () => {
    setView({ year: todayDate.getFullYear(), month: todayDate.getMonth() });
    setSelected(today);
  };

  const pickDay = (iso: string, inMonth: boolean) => {
    setSelected(iso);
    if (!inMonth) {
      const d = parseDate(iso)!;
      setView({ year: d.getFullYear(), month: d.getMonth() });
    }
  };

  return (
    <div
      id="header-calendar-panel"
      ref={panelRef}
      role="dialog"
      aria-label={t('Malayalam calendar', 'മലയാളം കലണ്ടർ')}
      tabIndex={-1}
      className="fixed inset-x-2 top-[74px] z-[70] max-h-[calc(100svh-136px)] overflow-y-auto overscroll-contain rounded-[4px] border border-rule bg-surface text-left shadow-pop outline-none sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+18px)] sm:w-[420px] sm:max-h-[min(760px,calc(100svh-96px))] lg:w-[440px]"
    >
      {/* Month bar */}
      <div className="flex items-center justify-between gap-2 border-b border-rule px-3 py-3 sm:px-4">
        <button
          type="button"
          onClick={() => move(-1)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[4px] border border-rule text-ink-800 transition-colors hover:border-ink-900 hover:text-ink-900"
          aria-label={t('Previous month', 'മുൻ മാസം')}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <div className="min-w-0 text-center">
          <p className="font-display text-[20px] font-semibold leading-tight text-ink-900">{monthLabel(view.year, view.month, lang)}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-600">
            {t('Malayalam calendar', 'മലയാളം കലണ്ടർ')}: {mlMonths}
          </p>
        </div>
        <button
          type="button"
          onClick={() => move(1)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[4px] border border-rule text-ink-800 transition-colors hover:border-ink-900 hover:text-ink-900"
          aria-label={t('Next month', 'അടുത്ത മാസം')}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      {/* Grid */}
      <div className="px-3 pt-3 sm:px-4">
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-l border-t border-rule">
          {WEEKDAYS.map((w) => (
            <div key={w} className="th border-b border-r border-rule px-1 py-1.5 text-center">
              {w}
            </div>
          ))}
          {grid.cells.map((cell) => {
            const dayItems = byDay.get(cell.iso) ?? [];
            const isToday = cell.iso === today;
            const isSel = cell.iso === selected;
            const ml = toMalayalamDate(cell.iso);
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => pickDay(cell.iso, cell.inMonth)}
                aria-label={`${fmtDateShort(cell.iso, lang)}, ${malayalamDateLabel(cell.iso, lang)}${
                  dayItems.length ? `, ${dayItems.length} ${t(dayItems.length === 1 ? 'festival' : 'festivals', 'ഉത്സവങ്ങൾ')}` : ''
                }`}
                aria-pressed={isSel}
                aria-current={isToday ? 'date' : undefined}
                className={clsx(
                  'flex min-h-[52px] min-w-0 flex-col items-stretch gap-0.5 border-b border-r border-rule px-1 py-1 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink-900 sm:min-h-[56px] sm:px-1.5',
                  isSel ? 'bg-sunk shadow-[inset_0_0_0_1px_rgb(var(--c-ink-900))]' : cell.inMonth ? 'bg-paper hover:bg-sunk/60' : 'bg-sunk/40 hover:bg-sunk/70',
                )}
              >
                <span className="flex w-full items-center justify-between gap-1">
                  <span
                    className={clsx(
                      'tnum text-[15px] leading-none',
                      isToday
                        ? 'font-semibold text-ink-900 underline decoration-ink-900 decoration-2 underline-offset-[3px]'
                        : cell.inMonth
                          ? 'font-medium text-ink-800'
                          : 'text-ink-400',
                    )}
                  >
                    {cell.date.getDate()}
                  </span>
                  {dayItems.length > 0 && (
                    <span
                      className={clsx('h-[5px] w-[5px] shrink-0 rounded-[1px]', cell.inMonth ? 'bg-ink-900' : 'bg-ink-400')}
                      aria-hidden
                    />
                  )}
                </span>
                <span
                  className={clsx(
                    'tnum text-[13px] leading-[1.25]',
                    ml.day === 1 ? 'font-semibold text-ink-700' : cell.inMonth ? 'text-ink-500' : 'text-ink-400',
                  )}
                >
                  {ml.day}
                </span>
              </button>
            );
          })}
        </div>
        {loading && (
          <p className="mt-2 text-[13px] text-ink-500" role="status">
            {t('Loading festivals…', 'ഉത്സവങ്ങൾ ലോഡ് ചെയ്യുന്നു…')}
          </p>
        )}
      </div>

      {/* Selected day */}
      <div className="mt-3 border-t border-rule px-3 pb-3 pt-3 sm:px-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
              {fmtDate(selected, { weekday: true, lang })}
            </h2>
            <p className="mt-0.5 text-sm text-ink-600">{selMl}</p>
          </div>
          <span className="tnum shrink-0 text-[13px] text-ink-500" aria-live="polite">
            {selItems.length}
          </span>
        </div>

        {cal.error ? (
          <div className="mt-3 border-t border-rule pt-3">
            <p className="text-sm text-ink-600">{t('Could not load festivals for this month.', 'ഈ മാസത്തെ ഉത്സവങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.')}</p>
            <button
              type="button"
              onClick={cal.reload}
              className="mt-2 text-sm font-semibold text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900"
            >
              {t('Try again', 'വീണ്ടും ശ്രമിക്കുക')}
            </button>
          </div>
        ) : selItems.length > 0 ? (
          <ul className="mt-2 border-t border-rule">
            {selItems.map((it) => (
              <li key={it.edition_id} className="border-b border-rule last:border-b-0">
                <Link to={`/festivals/${it.festival_slug}`} onClick={onClose} className="group block py-2.5 no-underline">
                  <span className="block text-[15px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                    {it.festival_name}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">
                    {categoryLabel(it.category, lang)}, {it.institution_name}, {it.district_name}
                  </span>
                  {it.start_date !== it.end_date && (
                    <span className="tnum mt-0.5 block text-[13px] leading-snug text-ink-500">
                      {fmtRange(it.start_date, it.end_date, lang)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 border-t border-rule pt-2.5 text-sm leading-relaxed text-ink-600">
            {loading
              ? t('Loading festivals…', 'ഉത്സവങ്ങൾ ലോഡ് ചെയ്യുന്നു…')
              : t('No festival listed on this date.', 'ഈ ദിവസം ഉത്സവങ്ങളൊന്നുമില്ല.')}
          </p>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-rule bg-paper px-3 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={goToday}
          className="text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900"
        >
          {t('Today', 'ഇന്ന്')}
        </button>
        <Link
          to="/calendar"
          onClick={onClose}
          className="text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900"
        >
          {t('Full calendar', 'പൂർണ്ണ കലണ്ടർ')}
        </Link>
      </div>
    </div>
  );
}

export function HeaderCalendar() {
  const { t, lang } = useI18n();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const today = todayISO();
  const todayMl = malayalamDateShort(today, lang);
  const todayMlLong = malayalamDateLabel(today, lang);

  // Close when navigation happens from elsewhere (footer links, browser back, and so on).
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="header-calendar-panel"
        aria-label={`${t('Open Malayalam calendar', 'മലയാളം കലണ്ടർ തുറക്കുക')}: ${todayMlLong}`}
        title={`${t('Malayalam calendar', 'മലയാളം കലണ്ടർ')}: ${todayMlLong}`}
        className={clsx(
          'inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-[4px] px-0 text-ink-700 transition-colors hover:bg-sunk hover:text-ink-900 sm:w-auto sm:justify-start sm:px-2.5',
          open && 'bg-sunk text-ink-900',
        )}
      >
        <CalendarDays size={18} aria-hidden />
        <span className="hidden text-sm font-medium sm:inline">{todayMl}</span>
      </button>
      {open && <CalendarPanel onClose={() => setOpen(false)} panelRef={panelRef} />}
    </div>
  );
}
