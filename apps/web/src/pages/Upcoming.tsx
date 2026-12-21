import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { usePageMeta } from '@/lib/meta';
import { categoryLabel, fmtRange, parseDate, CATEGORY_META } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { Category, Division, TalukDivision, UpcomingItem } from '@/lib/types';
import { Crumbs, DateField, EmptyState, ErrorBlock, LoadingBlock, Select } from '@/components/ui';
import { UpcomingRow } from '@/components/cards';

const CATS = Object.keys(CATEGORY_META) as Category[];

export default function UpcomingPage() {
  const { t, lang } = useI18n();
  usePageMeta({
    title: t('Upcoming festivals in Kerala', 'കേരളത്തിൽ വരാനിരിക്കുന്ന ഉത്സവങ്ങൾ'),
    description: t(
      'Ulsavams, poorams, velas and perunnals coming up across Kerala’s temples and churches, in date order. Filter by district, tradition or date window.',
      'കേരളത്തിലെ ക്ഷേത്രങ്ങളിലും പള്ളികളിലും വരാനിരിക്കുന്ന ഉത്സവങ്ങൾ, പൂരങ്ങൾ, വേലകൾ, പെരുന്നാളുകൾ തീയതിക്രമത്തിൽ. ജില്ല, പാരമ്പര്യം, തീയതി എന്നിവ അനുസരിച്ച് അരിച്ചെടുക്കാം.',
    ),
    path: '/upcoming',
  });
  const [params, setParams] = useSearchParams();
  const days = params.get('days') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const categories = (params.get('category') ?? '').split(',').filter((c): c is Category => CATS.includes(c as Category));
  const district = params.get('district') ?? '';
  const type = params.get('type') ?? '';
  const limit = 100;
  const locale = lang === 'ml' ? 'ml-IN' : 'en-IN';

  const WINDOWS = [
    { value: '', label: t('All', 'എല്ലാം') },
    { value: '7', label: t('Next 7 days', 'അടുത്ത 7 ദിവസം') },
    { value: '30', label: t('Next 30 days', 'അടുത്ത 30 ദിവസം') },
  ];

  const divisions = useAsync(() => publicGet<{ districts: Division[]; taluks: TalukDivision[] }>('/geo/divisions'), []);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const filterKey = [days, from, to, categories.join(','), district, type].join('|');
  useEffect(() => {
    // keep the hook dependency honest when filters change
  }, [filterKey]);

  const feed = useAsync(
    () =>
      publicGet<{ items: UpcomingItem[]; total: number; today: string }>('/discovery/upcoming', {
        limit,
        offset: 0,
        days: days || undefined,
        from: from || undefined,
        to: to || undefined,
        category: categories.length ? categories.join(',') : undefined,
        district: district || undefined,
        type: type || undefined,
      }),
    [filterKey, limit],
  );

  const activeFilters: { key: string; label: string; clear: () => void }[] = [];
  if (days) {
    const label = days === '7' ? t('Next 7 days', 'അടുത്ത 7 ദിവസം') : t('Next 30 days', 'അടുത്ത 30 ദിവസം');
    activeFilters.push({ key: 'days', label, clear: () => update({ days: null }) });
  }
  if (from) activeFilters.push({ key: 'from', label: `${t('From', 'മുതൽ')} ${from}`, clear: () => update({ from: null }) });
  if (to) activeFilters.push({ key: 'to', label: `${t('To', 'വരെ')} ${to}`, clear: () => update({ to: null }) });
  for (const c of categories) {
    activeFilters.push({ key: `cat-${c}`, label: categoryLabel(c, lang), clear: () => {
      const next = categories.filter((x) => x !== c);
      update({ category: next.join(',') || null });
    } });
  }
  if (district) {
    const d = divisions.data?.districts.find((x) => x.slug === district);
    activeFilters.push({
      key: 'district',
      label: d ? (lang === 'ml' && d.name_ml ? d.name_ml : d.name) : district,
      clear: () => update({ district: null }),
    });
  }
  if (type) {
    activeFilters.push({
      key: 'type',
      label: type === 'temple' ? t('Temples', 'ക്ഷേത്രങ്ങൾ') : t('Churches', 'പള്ളികൾ'),
      clear: () => update({ type: null }),
    });
  }
  const hasFilters = activeFilters.length > 0;

  // Group by month
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: UpcomingItem[] }[] = [];
    for (const item of feed.data?.items ?? []) {
      const d = parseDate(item.start_date);
      const key = item.start_date.slice(0, 7);
      let g = out.find((x) => x.key === key);
      if (!g) {
        g = { key, label: d ? d.toLocaleString(lang === 'ml' ? 'ml-IN' : 'en-IN', { month: 'long', year: 'numeric' }) : key, items: [] };
        out.push(g);
      }
      g.items.push(item);
    }
    return out;
  }, [feed.data, lang]);

  const dName = (d: Division) => (lang === 'ml' && d.name_ml ? d.name_ml : d.name);

  return (
    <div className="container-x py-8 sm:py-10">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: t('Upcoming festivals', 'വരാനിരിക്കുന്ന ഉത്സവങ്ങൾ') }]} />
      <div className="mt-4 max-w-[64ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.1] text-ink-900 sm:text-[40px]">
          {t('Upcoming in Kerala', 'കേരളത്തിൽ വരാനിരിക്കുന്നവ')}
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-600">
          {t('Every published date ahead, in order. Filter by when, tradition or district.', 'പ്രസിദ്ധീകരിച്ച എല്ലാ വരാനിരിക്കുന്ന തീയതികളും ക്രമത്തിൽ. എപ്പോൾ, പാരമ്പര്യം അല്ലെങ്കിൽ ജില്ല അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക.')}
        </p>
      </div>

      {/* Compact filter row: text segmented control and styled selects */}
      <div className="mt-7 border-y border-rule py-4 sm:mt-9">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('When', 'എപ്പോൾ')}</span>
              <div className="seg" role="group" aria-label={t('Date window', 'തീയതി പരിധി')}>
                {WINDOWS.map((w) => {
                  const on = days === w.value && !from && !to;
                  return (
                    <button
                      key={w.value}
                      type="button"
                      onClick={() => update({ days: w.value || null, from: null, to: null })}
                      className={clsx('seg-btn', on && 'seg-btn-on')}
                      aria-pressed={on}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('From', 'മുതൽ')}</span>
              <DateField
                value={from}
                onChange={(v) => update({ from: v || null, days: null })}
                aria-label={t('From date', 'ആരംഭ തീയതി')}
                className="w-[174px]"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('To', 'വരെ')}</span>
              <DateField
                value={to}
                onChange={(v) => update({ to: v || null, days: null })}
                aria-label={t('To date', 'അവസാന തീയതി')}
                className="w-[174px]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Tradition', 'പാരമ്പര്യം')}</span>
              <Select
                value={categories[0] ?? ''}
                onChange={(e) => update({ category: e.target.value || null })}
                aria-label={t('Filter by tradition', 'പാരമ്പര്യം അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക')}
                className="w-[190px]"
              >
                <option value="">{t('All traditions', 'എല്ലാ പാരമ്പര്യങ്ങളും')}</option>
                {CATS.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c, lang)}</option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('District', 'ജില്ല')}</span>
              <Select
                value={district}
                onChange={(e) => update({ district: e.target.value || null })}
                aria-label={t('Filter by district', 'ജില്ല അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക')}
                className="w-[190px]"
              >
                <option value="">{t('All Kerala', 'എല്ലാ കേരളവും')}</option>
                {(divisions.data?.districts ?? []).map((d) => (
                  <option key={d.id} value={d.slug}>{dName(d)}</option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">{t('Place', 'സ്ഥലം')}</span>
              <Select
                value={type}
                onChange={(e) => update({ type: e.target.value || null })}
                aria-label={t('Filter by institution type', 'സ്ഥാപന തരം അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക')}
                className="w-[236px]"
              >
                <option value="">{t('Temples and churches', 'ക്ഷേത്രങ്ങളും പള്ളികളും')}</option>
                <option value="temple">{t('Temples', 'ക്ഷേത്രങ്ങൾ')}</option>
                <option value="church">{t('Churches', 'പള്ളികൾ')}</option>
              </Select>
            </label>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-3">
            {activeFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={f.clear}
                className="text-sm font-semibold text-flame underline decoration-flame/40 underline-offset-4 hover:decoration-flame"
              >
                {f.label}, {t('remove', 'മാറ്റുക')}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setParams(new URLSearchParams(), { replace: true })}
              className="text-sm font-medium text-ink-600 underline decoration-rule underline-offset-4 hover:text-ink-900"
            >
              {t('Clear all filters', 'എല്ലാ ഫിൽട്ടറുകളും മാറ്റുക')}
            </button>
          </div>
        )}
      </div>

      {feed.error ? (
        <ErrorBlock error={feed.error} onRetry={feed.reload} />
      ) : feed.loading && !feed.data ? (
        <LoadingBlock label={t('Reading the calendar…', 'കലണ്ടർ വായിക്കുന്നു…')} />
      ) : feed.data && feed.data.items.length ? (
        <>
          <p className="mb-2 mt-5 text-sm text-ink-500">
            {lang === 'ml'
              ? `${feed.data.total} വരാനിരിക്കുന്ന പതിപ്പുകളിൽ ${feed.data.items.length} എണ്ണം കാണിക്കുന്നു${hasFilters ? ', നിങ്ങളുടെ ഫിൽട്ടറുകൾക്ക് യോജിക്കുന്നവ' : ''}.`
              : `Showing ${feed.data.items.length} of ${feed.data.total} upcoming edition${feed.data.total === 1 ? '' : 's'}${hasFilters ? ' matching your filters' : ''}.`}
          </p>
          <div>
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`month-${g.key}`}>
                <div className="sticky top-[70px] z-10 flex items-baseline justify-between gap-3 border-b border-ink-900/25 bg-paper py-3">
                  <h2 id={`month-${g.key}`} className="font-display text-[20px] font-semibold leading-tight text-ink-900">{g.label}</h2>
                  <span className="tnum text-[13px] text-ink-500">
                    {g.items.length} {t(g.items.length === 1 ? 'edition' : 'editions', 'പതിപ്പുകൾ')}
                  </span>
                </div>
                <div>
                  {g.items.map((item, i) => (
                    <UpcomingRow key={item.edition_id} item={item} last={i === g.items.length - 1} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="mt-8 flex flex-col items-start gap-2">
            {feed.data.total > 100 && (
              <p className="text-sm text-ink-500">
                {t('Showing the first 100 editions. Narrow the list with the filters above or browse the calendar.', 'ആദ്യത്തെ 100 പതിപ്പുകൾ കാണിക്കുന്നു. മുകളിലെ ഫിൽട്ടറുകൾ ഉപയോഗിച്ച് പട്ടിക ചുരുക്കുക അല്ലെങ്കിൽ കലണ്ടർ കാണുക.')}
              </p>
            )}
            <p className="text-[13px] leading-relaxed text-ink-500">
              {t('Dates are shown only for editions that have been verified from a published source.', 'പ്രസിദ്ധീകരിച്ച സ്രോതസ്സിൽ നിന്ന് സ്ഥിരീകരിച്ച പതിപ്പുകളുടെ തീയതികൾ മാത്രമേ കാണിക്കുന്നുള്ളൂ.')}{' '}
              {fmtRange(feed.data.items[0]?.start_date, feed.data.items[feed.data.items.length - 1]?.end_date, lang)}
            </p>
          </div>
        </>
      ) : (
        <EmptyState
          title={t('No upcoming festival editions match', 'വരാനിരിക്കുന്ന ഉത്സവ പതിപ്പുകളൊന്നും യോജിക്കുന്നില്ല')}
          body={hasFilters
            ? t('Try widening the date window or clearing a filter. You can also share dates for a festival that is missing from the calendar.', 'തീയതി പരിധി വിശാലമാക്കുക അല്ലെങ്കിൽ ഒരു ഫിൽട്ടർ മാറ്റുക. കലണ്ടറിൽ ഇല്ലാത്ത ഒരു ഉത്സവത്തിന്റെ തീയതികൾ പങ്കിടാനും സാധിക്കും.')
            : t('No upcoming editions have been published yet. If an announcement has been made, share it with a source and our moderators will verify it.', 'വരാനിരിക്കുന്ന പതിപ്പുകളൊന്നും ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല. പ്രഖ്യാപനം ഉണ്ടെങ്കിൽ സ്രോതസ്സുസഹിതം പങ്കിടുക; ഞങ്ങളുടെ മോഡറേറ്റർമാർ പരിശോധിക്കും.')}
          action={
            <div className="flex flex-wrap items-center gap-3">
              {hasFilters && (
                <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="btn-outline btn-sm">
                  {t('Clear filters', 'ഫിൽട്ടറുകൾ മാറ്റുക')}
                </button>
              )}
              <Link to="/contribute" className="btn-primary btn-sm no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
            </div>
          }
        />
      )}
    </div>
  );
}
