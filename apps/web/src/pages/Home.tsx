import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, Search, X } from 'lucide-react';
import { publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { DEFAULT_DESCRIPTION, usePageMeta } from '@/lib/meta';
import { countdownLabel, fmtDateShort, fmtRange, monthShortLabel, parseDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { DistrictFeature, FeatureCollection, UpcomingItem } from '@/lib/types';
import { ErrorBlock } from '@/components/ui';
import { KeralaMap3D } from '@/components/KeralaMap3D';

const REGION_DISTRICTS = {
  south: ['thiruvananthapuram', 'kollam', 'alappuzha', 'pathanamthitta', 'kottayam', 'idukki', 'ernakulam'],
  north: ['thrissur', 'palakkad', 'malappuram', 'kozhikode', 'wayanad', 'kannur', 'kasaragod'],
} as const;
type Region = keyof typeof REGION_DISTRICTS;

export default function HomePage() {
  const { t, lang } = useI18n();
  const description = t(
    DEFAULT_DESCRIPTION,
    'കേരളത്തിലെ ക്ഷേത്രങ്ങളിലും പള്ളികളിലും നടക്കുന്ന ഉത്സവങ്ങൾ, പൂരങ്ങൾ, വേലകൾ, പെരുന്നാളുകൾ: തീയതികൾ, സ്ഥലങ്ങൾ, ജില്ലാ മാപ്പ്. പ്രസിദ്ധീകരിക്കുന്നതിന് മുൻപ് ഓരോ എൻട്രിയും കൈകൊണ്ട് പരിശോധിക്കുന്നു.',
  );
  const origin = window.location.origin;
  usePageMeta({
    title: t('Kerala ulsavam and perunnal map', 'കേരളത്തിലെ ഉത്സവ-പെരുന്നാൾ മാപ്പ്'),
    description,
    path: '/',
    jsonLd: {
      '@type': 'WebSite',
      name: 'ULSAVAM KERALA',
      alternateName: 'ഉത്സവം കേരളം',
      url: `${origin}/`,
      inLanguage: ['en', 'ml'],
      description,
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${origin}/search?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
  });
  const navigate = useNavigate();
  const districts = useAsync(() => publicGet<FeatureCollection<DistrictFeature>>('/geo/districts'), []);
  const feed = useAsync(() => publicGet<{ items: UpcomingItem[]; total: number }>('/discovery/upcoming', { limit: 100 }), []);
  const [region, setRegion] = useState<Region>('south');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const features = districts.data?.features ?? [];
  const items = feed.data?.items ?? [];
  const regionFeatures = useMemo(
    () => features.filter((f) => (REGION_DISTRICTS[region] as readonly string[]).includes(f.properties.slug)),
    [features, region],
  );
  const regionItems = useMemo(
    () => items.filter((i) => (REGION_DISTRICTS[region] as readonly string[]).includes(i.district_slug)),
    [items, region],
  );
  const festivalTotal = features.reduce((n, f) => n + (f.properties.counts.festivals ?? 0), 0);
  const institutionTotal = features.reduce((n, f) => n + (f.properties.counts.institutions ?? 0), 0);

  const selected = useMemo(
    () => (selectedSlug ? features.find((f) => f.properties.slug === selectedSlug)?.properties ?? null : null),
    [features, selectedSlug],
  );

  const scoped = useMemo(
    () => (selectedSlug ? items.filter((i) => i.district_slug === selectedSlug) : items),
    [items, selectedSlug],
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return scoped;
    return scoped.filter((i) =>
      [i.festival_name, i.institution_name, i.district_name, i.taluk_name ?? ''].some((v) =>
        v.toLowerCase().includes(needle),
      ),
    );
  }, [scoped, q]);

  const shown = visible.slice(0, q.trim() ? 20 : 8);
  const nextThree = regionItems.slice(0, 3);
  const showNext = !selected && nextThree.length > 0;

  const handleSelectDistrict = (slug: string | null) => {
    setSelectedSlug(slug);
    setQ('');
  };

  const switchRegion = (next: Region) => {
    if (next === region) return;
    setRegion(next);
    setSelectedSlug(null);
  };

  const districtName = (p: { name: string; name_ml?: string | null }) => (lang === 'ml' && p.name_ml ? p.name_ml : p.name);
  const locale = lang === 'ml' ? 'ml-IN' : 'en-IN';

  return (
    <div>
      {/* 3D map hero: fills the first viewport under the header, edge to edge */}
      <section className="relative flex h-[calc(100svh-119px)] min-h-[460px] w-full flex-col overflow-hidden bg-paper lg:block lg:h-[calc(100svh-70px)]">
        <div className={clsx('relative min-h-0 flex-1 lg:absolute lg:inset-y-0 lg:left-0', showNext ? 'lg:right-[300px]' : 'lg:right-0')}>
          {districts.error && !districts.data ? (
            <div className="grid h-full place-items-center px-6">
              <ErrorBlock error={districts.error} onRetry={districts.reload} />
            </div>
          ) : (
            <KeralaMap3D
              className="h-full w-full"
              districts={regionFeatures}
              upcoming={regionItems}
              selectedSlug={selectedSlug}
              onSelectDistrict={handleSelectDistrict}
              onOpenTaluk={(id) => navigate(`/taluks/${id}`)}
              onOpenFestival={(slug) => navigate(`/festivals/${slug}`)}
            />
          )}

          {/* Region switch, legend and drag hint stacked at the top-left */}
          <div className="pointer-events-none absolute left-5 top-4 z-20 flex flex-col items-start gap-2.5">
            <div className="seg pointer-events-auto" role="group" aria-label={t('Kerala region', 'കേരള മേഖല')}>
              <button
                type="button"
                aria-pressed={region === 'south'}
                onClick={() => switchRegion('south')}
                className={clsx('seg-btn', region === 'south' && 'seg-btn-on')}
              >
                {t('South Kerala', 'തെക്കൻ കേരളം')}
              </button>
              <button
                type="button"
                aria-pressed={region === 'north'}
                onClick={() => switchRegion('north')}
                className={clsx('seg-btn', region === 'north' && 'seg-btn-on')}
              >
                {t('North Kerala', 'വടക്കൻ കേരളം')}
              </button>
            </div>
            <div className="flex flex-col gap-1.5 text-[13px] leading-tight text-ink-700">
              <span className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 bg-scene-fest" aria-hidden />
                {t('Has listings', 'ഉത്സവമുണ്ട്')}
              </span>
              <span className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-flame" aria-hidden />
                {t('Festival coming up', 'വരുന്ന ഉത്സവം')}
              </span>
            </div>
            <div className="group pointer-events-auto relative hidden lg:block">
              <button
                type="button"
                className="grid h-8 w-8 place-items-center rounded-[4px] border border-rule bg-surface text-ink-600 transition-colors hover:text-ink-900"
                aria-label={t('How to move the map', 'മാപ്പ് എങ്ങനെ നീക്കാം')}
                aria-describedby="map-hint"
              >
                <Info size={16} aria-hidden />
              </button>
              <span
                id="map-hint"
                role="tooltip"
                className="pointer-events-none absolute left-0 top-full z-30 mt-2 hidden w-60 rounded-[4px] border border-rule bg-surface p-2.5 text-sm leading-snug text-ink-700 shadow-pop group-hover:block group-focus-within:block"
              >
                {t('Drag to rotate, scroll to zoom, select a district.', 'വലിച്ച് കറക്കുക, സ്ക്രോൾ ചെയ്ത് സൂം ചെയ്യുക, ജില്ല തിരഞ്ഞെടുക്കുക.')}
              </span>
            </div>
          </div>
        </div>

        {/* Next three festivals: slim overlay, right on desktop, bottom strip on mobile */}
        {showNext && (
          <>
            <aside className="absolute inset-y-0 right-0 z-20 hidden w-[300px] flex-col justify-center gap-5 border-l border-rule bg-paper px-6 lg:flex">
              <p className="text-sm font-semibold text-ink-900">{t('Next festivals', 'അടുത്ത ഉത്സവങ്ങൾ')}</p>
              <ul className="grid gap-4">
                {nextThree.map((item) => (
                  <li key={item.edition_id}>
                    <Link to={`/festivals/${item.festival_slug}`} className="group block no-underline">
                      <span className="tnum block text-[13px] text-ink-500">{fmtRange(item.start_date, item.end_date, lang)}</span>
                      <span className="mt-0.5 block font-display text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                        {item.festival_name}
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">
                        {item.institution_name}, {item.district_name}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/upcoming" className="text-sm font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {t('All upcoming', 'എല്ലാ വരുന്നവയും')}
              </Link>
            </aside>

            <div className="relative z-20 border-t border-rule bg-paper px-4 py-3 lg:hidden">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold text-ink-900">{t('Next festivals', 'അടുത്ത ഉത്സവങ്ങൾ')}</p>
                <Link to="/upcoming" className="text-[13px] font-medium text-ink-600 underline underline-offset-2">
                  {t('All upcoming', 'എല്ലാം')}
                </Link>
              </div>
              <ul className="mt-1.5 grid gap-1">
                {nextThree.map((item) => (
                  <li key={item.edition_id}>
                    <Link to={`/festivals/${item.festival_slug}`} className="flex items-baseline justify-between gap-3 no-underline">
                      <span className="truncate text-sm font-medium text-ink-900">{item.festival_name}</span>
                      <span className="tnum shrink-0 text-[13px] text-ink-600">{fmtDateShort(item.start_date, lang)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {/* Opened district: flat drawer across the foot of the map */}
        <AnimatePresence initial={false}>
          {selected && (
            <motion.div
              key={selected.slug}
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="absolute inset-x-0 bottom-[49px] z-30 border-t border-rule bg-paper lg:bottom-0"
            >
              <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-5">
                <div className="min-w-0">
                  <h2 className="font-display text-[24px] font-semibold leading-tight text-ink-900 sm:text-[28px]">
                    {selected.name}
                    {selected.name_ml && (
                      <span className="ml font-ml ml-3 text-[22px] font-semibold sm:text-[26px]">{selected.name_ml}</span>
                    )}
                  </h2>
                  <p className="mt-1.5 text-sm leading-snug text-ink-600">
                    <span className="tnum">{selected.counts.institutions.toLocaleString(locale)}</span> {t('places of worship', 'ആരാധനാലയങ്ങൾ')}
                    {', '}
                    <span className="tnum">{selected.counts.festivals}</span> {t(selected.counts.festivals === 1 ? 'festival listed' : 'festivals listed', 'ഉത്സവങ്ങൾ രേഖപ്പെടുത്തിയിട്ടുണ്ട്')}
                    {selected.headquarters ? `, ${t('headquarters', 'ആസ്ഥാനം')} ${selected.headquarters}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  {selected.next_edition && (
                    <Link
                      to={`/festivals/${selected.next_edition.festival_slug ?? ''}`}
                      className="max-w-[260px] truncate text-sm font-medium text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900"
                    >
                      {t('Next', 'അടുത്തത്')}: {selected.next_edition.festival_name},{' '}
                      {fmtRange(selected.next_edition.start_date, selected.next_edition.end_date, lang).replace(/ \d{4}$/, '')}
                    </Link>
                  )}
                  <Link to={`/districts/${selected.slug}`} className="btn-primary btn-sm no-underline">
                    {t('District page', 'ജില്ലാ പേജ്')}
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleSelectDistrict(null)}
                    className="inline-flex items-center gap-1 rounded-[4px] px-2 py-2 text-sm font-medium text-ink-600 hover:text-ink-900"
                  >
                    <X size={15} aria-hidden /> {t('Close', 'അടയ്ക്കുക')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Title, tagline and actions below the map */}
      <section className="border-b border-rule">
        <div className="container-x pb-10 pt-10 sm:pb-14 sm:pt-14">
          <div className="grid gap-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:items-end lg:gap-12">
            <h1
              className={
                lang === 'ml'
                  ? 'max-w-[18ch] font-display text-[36px] font-semibold leading-[1.2] tracking-[-0.01em] text-ink-900 sm:text-[48px] lg:text-[60px] lg:leading-[1.12]'
                  : 'max-w-[16ch] font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.02em] text-ink-900 sm:text-[56px] lg:text-[68px]'
              }
            >
              {t('Kerala’s festival year, district by district.', 'ജില്ല തോറും കേരളത്തിന്റെ ഉത്സവങ്ങൾ.')}
            </h1>
            <div className="lg:pb-1.5">
              <p className="max-w-[58ch] text-[17px] leading-relaxed text-ink-600">
                {t(
                  'Temple ulsavams, poorams, velas and church perunnals across Kerala. Open a district on the map, or read the dates people have confirmed so far.',
                  'കേരളത്തിലെ ക്ഷേത്രോത്സവങ്ങൾ, പൂരങ്ങൾ, വേലകൾ, പള്ളിപ്പെരുന്നാളുകൾ. മാപ്പിൽ ഒരു ജില്ല തുറക്കുക, അല്ലെങ്കിൽ ഇതുവരെ സ്ഥിരീകരിച്ച തീയതികൾ വായിക്കുക.',
                )}
              </p>
              {features.length > 0 && (
                <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[15px] leading-relaxed text-ink-600">
                  <span>
                    <strong className="tnum font-semibold text-ink-900">{festivalTotal.toLocaleString(locale)}</strong>{' '}
                    {t('festivals listed', 'ഉത്സവങ്ങൾ രേഖപ്പെടുത്തിയിട്ടുണ്ട്')}
                  </span>
                  <span>
                    <strong className="tnum font-semibold text-ink-900">{feed.data?.total ?? '–'}</strong>{' '}
                    {t('upcoming dates', 'വരാനിരിക്കുന്ന തീയതികൾ')}
                  </span>
                  <span>
                    <strong className="tnum font-semibold text-ink-900">{institutionTotal.toLocaleString(locale)}</strong>{' '}
                    {t('places of worship', 'ആരാധനാലയങ്ങൾ')}
                  </span>
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link to="/contribute" className="btn-primary no-underline">
                  {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
                </Link>
                <Link to="/upcoming" className="text-[15px] font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                  {t('See what is coming up', 'വരാനിരിക്കുന്നവ കാണുക')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming dates: full-width hairline rows */}
      <section className="container-x py-10 sm:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Upcoming', 'വരാനിരിക്കുന്നവ')}</h2>
            <p className="mt-1 text-sm text-ink-500">
              {visible.length === 0
                ? t('No dates here yet', 'ഇവിടെ ഇതുവരെ തീയതികളില്ല')
                : lang === 'ml'
                  ? `${visible.length} തീയതികൾ സ്ഥിരീകരിച്ചു${selected ? `, ${districtName(selected)}` : ''}`
                  : `${visible.length} date${visible.length === 1 ? '' : 's'} confirmed${selected ? ` in ${selected.name}` : ''}`}
            </p>
          </div>
          <label className="relative block w-full sm:w-80">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('Search ulsavam, place or district', 'ഉത്സവം, സ്ഥലം അല്ലെങ്കിൽ ജില്ല തിരയുക')}
              aria-label={t('Search upcoming ulsavams', 'വരാനിരിക്കുന്ന ഉത്സവങ്ങൾ തിരയുക')}
              className="input py-2 pl-9 text-[15px]"
            />
          </label>
        </div>
        {selected && (
          <p className="mt-3 text-sm text-ink-600">
            {t('Showing', 'കാണിക്കുന്നത്')} {districtName(selected)}.{' '}
            <button
              type="button"
              onClick={() => handleSelectDistrict(null)}
              className="font-semibold text-flame underline decoration-flame/40 underline-offset-4 hover:decoration-flame"
            >
              {t('Show all Kerala', 'എല്ലാ കേരളവും കാണിക്കുക')}
            </button>
          </p>
        )}

        <div className="mt-4 border-t border-rule">
          {feed.error && !feed.data ? (
            <ErrorBlock error={feed.error} onRetry={feed.reload} />
          ) : feed.loading && !feed.data ? (
            <div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="border-b border-rule py-6">
                  <div className="skeleton h-5 w-2/3" />
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-start gap-3 py-8">
              <div>
                <p className="font-display text-[20px] font-semibold text-ink-900">
                  {q
                    ? t('Nothing matches that search.', 'ആ തിരയലിന് യോജിക്കുന്നതൊന്നുമില്ല.')
                    : selected
                      ? lang === 'ml'
                        ? `${districtName(selected)} ജില്ലയിൽ വരാനിരിക്കുന്ന തീയതികൾ ഇതുവരെയില്ല.`
                        : `No upcoming dates in ${selected.name} yet.`
                      : t('No upcoming dates yet.', 'വരാനിരിക്കുന്ന തീയതികൾ ഇതുവരെയില്ല.')}
                </p>
                <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-ink-600">
                  {q
                    ? t('Try a temple, ulsavam or another district.', 'ഒരു ക്ഷേത്രം, ഉത്സവം അല്ലെങ്കിൽ മറ്റൊരു ജില്ല പരീക്ഷിക്കുക.')
                    : t('Dates appear only when someone confirms them. Know one? Add it with a source.', 'ആരെങ്കിലും സ്ഥിരീകരിച്ചാൽ മാത്രമേ തീയതികൾ പ്രത്യക്ഷപ്പെടൂ. നിങ്ങൾക്ക് അറിയാമോ? സ്രോതസ്സുസഹിതം ചേർക്കുക.')}
                </p>
              </div>
              <Link to="/contribute" className="btn-primary btn-sm no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
            </div>
          ) : (
            <ul>
              {shown.map((item, i) => {
                const d = parseDate(item.start_date);
                const month = monthShortLabel(d, lang);
                return (
                  <li key={item.edition_id} className="border-b border-rule">
                    <Link
                      to={`/festivals/${item.festival_slug}`}
                      className="group grid grid-cols-[56px_minmax(0,1fr)] gap-x-4 gap-y-1.5 py-5 no-underline sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:items-start sm:gap-x-7 sm:py-6"
                    >
                      <span className="flex flex-col">
                        <span className="tnum font-display text-[32px] font-semibold leading-none text-ink-900 sm:text-[36px]">
                          {d ? d.getDate() : '–'}
                        </span>
                        <span className="mt-1.5 text-[13px] font-medium leading-tight text-ink-600">
                          {month} {d?.getFullYear()}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="block font-display text-[20px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                          {item.festival_name}
                        </span>
                        <span className="mt-1 block text-[15px] leading-snug text-ink-600">
                          {item.institution_name}, {item.taluk_name ? `${item.taluk_name}, ` : ''}
                          {item.district_name}
                        </span>
                      </span>
                      <span className="tnum col-start-2 whitespace-nowrap text-sm font-medium text-ink-700 sm:col-start-3 sm:row-start-1 sm:pt-1.5 sm:text-right">
                        {countdownLabel(item.start_date, undefined, lang)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {visible.length > shown.length && (
          <p className="mt-5">
            <Link to="/upcoming" className="text-[15px] font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
              {t('See all upcoming dates', 'എല്ലാ വരുന്ന തീയതികളും കാണുക')}
            </Link>
          </p>
        )}
        <p className="mt-5 max-w-[70ch] text-sm leading-relaxed text-ink-500">
          {t(
            'Only confirmed dates are shown. Each year is recorded separately, never copied from the last.',
            'സ്ഥിരീകരിച്ച തീയതികൾ മാത്രമേ കാണിക്കുന്നുള്ളൂ. ഓരോ വർഷവും വെവ്വേറെ രേഖപ്പെടുത്തുന്നു, കഴിഞ്ഞ വർഷത്തിൽ നിന്ന് ഒരിക്കലും പകർത്തുന്നില്ല.',
          )}
        </p>
      </section>

      {/* One sentence and one link instead of a step-by-step block */}
      <section className="container-x py-10 sm:py-12">
        <p className="max-w-[64ch] border-t border-rule pt-6 text-[17px] leading-relaxed text-ink-700">
          {t('Know an ulsavam or perunnal that is missing? ', 'നഷ്ടപ്പെട്ട ഒരു ഉത്സവമോ പെരുന്നാളോ അറിയാമോ? ')}
          <Link to="/contribute" className="font-semibold text-ink-900 underline decoration-ink-900 underline-offset-4">
            {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
          </Link>
          {t(' with a source and a moderator will check it before it appears.', ' ഒരു സ്രോതസ്സ് സഹിതം; മാപ്പിൽ വരുന്നതിന് മുൻപ് മോഡറേറ്റർ പരിശോധിക്കും.')}
        </p>
      </section>
    </div>
  );
}
