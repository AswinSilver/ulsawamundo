import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import clsx from 'clsx';
import { ApiError, publicGet } from '@/lib/api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { countdownLabel, fmtRange, monthShortLabel, parseDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { DistrictDetail, InstitutionListItem, UpcomingItem } from '@/lib/types';
import { Crumbs, EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui';
import { ClusteredPlacesMap } from '@/components/PlacesMap';
import { InstitutionCard } from '@/components/cards';

export default function DistrictPage() {
  const { t, lang } = useI18n();
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const debouncedQ = useDebounced(query, 350);
  const type = params.get('type') ?? '';

  const detail = useAsync(() => publicGet<DistrictDetail>(`/geo/districts/${slug}`), [slug]);
  const upcoming = useAsync(() => publicGet<{ items: UpcomingItem[]; total: number }>('/discovery/upcoming', { district: slug, limit: 50 }), [slug]);
  const institutions = useAsync(
    () => publicGet<{ items: InstitutionListItem[]; total: number }>('/institutions', { district: slug, limit: 24, q: debouncedQ || undefined, type: type || undefined, sort: 'festivals' }),
    [slug, debouncedQ, type],
  );

  const d = detail.data?.district.properties;
  const districtName = d ? (lang === 'ml' && d.name_ml ? d.name_ml : d.name) : null;
  const districtDescription = d
    ? d.counts.festivals > 0
      ? t(
          `${d.name} district, Kerala: ${d.counts.festivals} ulsavam${d.counts.festivals === 1 ? '' : 's'} and perunnal${d.counts.festivals === 1 ? '' : 's'} at ${d.counts.institutions.toLocaleString('en-IN')} temples and churches. Upcoming dates, taluks and a map.`,
          `${d.name_ml ?? d.name} ജില്ല, കേരളം: ${d.counts.institutions.toLocaleString('en-IN')} ക്ഷേത്രങ്ങളിലും പള്ളികളിലും ${d.counts.festivals} ഉത്സവങ്ങളും പെരുന്നാളുകളും. വരാനിരിക്കുന്ന തീയതികൾ, താലൂക്കുകൾ, മാപ്പ്.`,
        )
      : t(
          `${d.name} district, Kerala: ${d.counts.institutions.toLocaleString('en-IN')} temples and churches mapped by taluk, with upcoming ulsavam and perunnal dates as they are published.`,
          `${d.name_ml ?? d.name} ജില്ല, കേരളം: താലൂക്ക് തിരിച്ചുള്ള ${d.counts.institutions.toLocaleString('en-IN')} ക്ഷേത്രങ്ങളും പള്ളികളും; പ്രസിദ്ധീകരിക്കുന്ന ഉത്സവ-പെരുന്നാൾ തീയതികൾ.`,
        )
    : undefined;
  const origin = window.location.origin;
  usePageMeta(
    detail.error instanceof ApiError && detail.error.status === 404
      ? { title: t('District not found', 'ജില്ല കണ്ടെത്തിയില്ല'), path: `/districts/${slug}`, noindex: true }
      : {
          title: d ? (lang === 'ml' ? `${d.name_ml ?? d.name} ജില്ല` : `${d.name} district`) : null,
          description: districtDescription,
          path: `/districts/${slug}`,
          jsonLd: d
            ? {
                '@graph': [
                  {
                    '@type': 'AdministrativeArea',
                    name: d.name,
                    ...(d.name_ml ? { alternateName: d.name_ml } : {}),
                    url: `${origin}/districts/${d.slug}`,
                    containedInPlace: { '@type': 'State', name: 'Kerala' },
                    ...(d.description ? { description: d.description } : {}),
                  },
                  breadcrumbJsonLd(origin, [
                    { name: 'ULSAVAM KERALA', path: '/' },
                    { name: districtName ?? d.name, path: `/districts/${d.slug}` },
                  ]),
                ],
              }
            : null,
        },
  );

  const mapPoints = useMemo(
    () => (detail.data?.points ?? []).map((p) => ({ ...p, href: `/institutions/${p.slug}` })),
    [detail.data],
  );

  const setType = (nextType: string) => {
    const next = new URLSearchParams(params);
    if (nextType) next.set('type', nextType);
    else next.delete('type');
    setParams(next, { replace: true });
  };

  if (detail.error) {
    return (
      <div className="container-x py-10">
        <ErrorBlock error={detail.error} onRetry={detail.reload} />
      </div>
    );
  }
  if (detail.loading && !detail.data) {
    return (
      <div className="container-x py-16">
        <LoadingBlock label={t('Opening district…', 'ജില്ല തുറക്കുന്നു…')} />
      </div>
    );
  }
  if (!d || !detail.data) return null;
  const taluks = [...detail.data.taluks.features].sort((a, b) => a.properties.name.localeCompare(b.properties.name));
  const items = upcoming.data?.items ?? [];
  const locale = lang === 'ml' ? 'ml-IN' : 'en-IN';

  return (
    <div>
      <section className="border-b border-rule">
        <div className="container-x pb-7 pt-5 sm:pb-9 sm:pt-7">
          <Crumbs items={[{ label: t('Map', 'മാപ്പ്'), to: '/' }, { label: lang === 'ml' && d.name_ml ? d.name_ml : d.name }]} />
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
                <span>{d.name}</span>
                {d.name_ml && <span className="font-ml text-[28px] font-semibold leading-tight text-ink-900 sm:text-[32px]">{d.name_ml}</span>}
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
                <span className="tnum font-medium text-ink-900">{d.counts.institutions.toLocaleString(locale)}</span> {t('places of worship', 'ആരാധനാലയങ്ങൾ')},{' '}
                <span className="tnum font-medium text-ink-900">{d.counts.temples.toLocaleString(locale)}</span> {t('temples', 'ക്ഷേത്രങ്ങൾ')},{' '}
                <span className="tnum font-medium text-ink-900">{d.counts.churches.toLocaleString(locale)}</span> {t('churches', 'പള്ളികൾ')}
                {d.headquarters ? <>, {t('headquarters', 'ആസ്ഥാനം')} {d.headquarters}</> : null}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
              <Link to="/contribute" className="btn-primary btn-sm no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
              <Link to="/contribute" className="text-sm font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {t('Suggest a correction', 'തിരുത്തൽ നിർദ്ദേശിക്കുക')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container-x py-8 sm:py-10">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-12">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
                {t('Places of worship on the map', 'മാപ്പിലെ ആരാധനാലയങ്ങൾ')}
              </h2>
              <div className="seg" role="group" aria-label={t('Filter map by place type', 'തരം അനുസരിച്ച് മാപ്പ് ഫിൽട്ടർ ചെയ്യുക')}>
                {(['all', 'temple', 'church'] as const).map((opt) => {
                  const active = opt === 'all' ? !type : type === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setType(opt === 'all' ? '' : opt)}
                      className={clsx('seg-btn', active && 'seg-btn-on')}
                      aria-pressed={active}
                    >
                      {opt === 'all' ? t('All', 'എല്ലാം') : opt === 'temple' ? t('Temples', 'ക്ഷേത്രങ്ങൾ') : t('Churches', 'പള്ളികൾ')}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-4 overflow-hidden bg-sunk">
              <ClusteredPlacesMap
                places={type ? mapPoints.filter((p) => p.type === type) : mapPoints}
                height="clamp(380px, 58vh, 560px)"
                fit={false}
                zoom={9}
                center={d.centroid ? [d.centroid[1], d.centroid[0]] : undefined}
              />
            </div>
          </section>

          <aside className="flex flex-col gap-9">
            <section>
              <div className="flex items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
                  {t('Upcoming', 'വരാനിരിക്കുന്നവ')}
                </h2>
                <span className="tnum text-[13px] text-ink-500">
                  {lang === 'ml' ? `${items.length} തീയതികൾ` : `${items.length} date${items.length === 1 ? '' : 's'}`}
                </span>
              </div>
              {upcoming.loading && !upcoming.data ? (
                <div className="py-4"><LoadingBlock /></div>
              ) : items.length === 0 ? (
                <div className="py-4">
                  <p className="text-[15px] leading-relaxed text-ink-600">{t('No upcoming dates published here yet.', 'ഇവിടെ വരാനിരിക്കുന്ന തീയതികളൊന്നും ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.')}</p>
                  <Link to="/contribute" className="mt-2 inline-block text-sm font-semibold text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">
                    {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
                  </Link>
                </div>
              ) : (
                <ul className="max-h-[400px] overflow-y-auto">
                  {items.map((item) => {
                    const dt = parseDate(item.start_date);
                    const month = monthShortLabel(dt, lang);
                    return (
                      <li key={item.edition_id} className="border-b border-rule">
                        <Link
                          to={`/festivals/${item.festival_slug}`}
                          className="group grid grid-cols-[46px_minmax(0,1fr)] gap-3 py-3 no-underline"
                        >
                          <span className="flex flex-col">
                            <span className="tnum font-display text-[24px] font-semibold leading-none text-ink-900">{dt ? dt.getDate() : '–'}</span>
                            <span className="mt-1 text-[13px] font-medium leading-tight text-ink-600">
                              {month} {dt?.getFullYear()}
                            </span>
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[15px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                              {item.festival_name}
                            </span>
                            <span className="mt-0.5 block truncate text-sm text-ink-600">
                              {item.institution_name}{item.taluk_name ? `, ${item.taluk_name}` : ''}
                            </span>
                            <span className="tnum mt-0.5 block text-[13px] text-ink-500">
                              {fmtRange(item.start_date, item.end_date, lang)}, {countdownLabel(item.start_date, undefined, lang)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section>
              <div className="flex items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
                  {t('Taluks', 'താലൂക്കുകൾ')}
                </h2>
                <span className="tnum text-[13px] text-ink-500">{taluks.length}</span>
              </div>
              <ul>
                {taluks.map((tk) => (
                  <li key={tk.properties.id} className="border-b border-rule">
                    <Link
                      to={`/taluks/${tk.properties.id}`}
                      className="group flex items-baseline justify-between gap-3 py-2.5 no-underline"
                    >
                      <span className="text-[15px] font-medium leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                        {tk.properties.name}
                      </span>
                      <span className="tnum shrink-0 text-[13px] text-ink-500">
                        {tk.properties.counts.institutions} {t('places', 'സ്ഥലങ്ങൾ')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>

        <section className="mt-12 sm:mt-16">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">
                {t(`Places in ${d.name}`, `${d.name} ജില്ലയിലെ സ്ഥലങ്ങൾ`)}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t('Temples and churches, with the ones that have festivals listed first.', 'ക്ഷേത്രങ്ങളും പള്ളികളും; ഉത്സവങ്ങൾ രേഖപ്പെടുത്തിയവ ആദ്യം.')}
              </p>
            </div>
            <label className="relative block w-full sm:w-80">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Search this district by name', 'ഈ ജില്ലയിൽ പേര് അനുസരിച്ച് തിരയുക')}
                className="input py-2 pl-9 text-[15px]"
                aria-label={t('Search institutions in this district', 'ഈ ജില്ലയിലെ സ്ഥാപനങ്ങൾ തിരയുക')}
              />
            </label>
          </div>
          {institutions.error ? (
            <ErrorBlock error={institutions.error} onRetry={institutions.reload} />
          ) : institutions.loading && !institutions.data ? (
            <LoadingBlock />
          ) : institutions.data && institutions.data.items.length > 0 ? (
            <>
              <div className="mt-5 grid gap-x-10 border-t border-rule sm:grid-cols-2">
                {institutions.data.items.map((i) => <InstitutionCard key={i.id} item={i} />)}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-500">
                <span>
                  {lang === 'ml'
                    ? `${institutions.data.total.toLocaleString('en-IN')} സ്ഥലങ്ങളിൽ ${institutions.data.items.length} എണ്ണം കാണിക്കുന്നു${query ? `, “${query}” എന്നതിന് യോജിക്കുന്നവ` : ''}.`
                    : `Showing ${institutions.data.items.length} of ${institutions.data.total.toLocaleString('en-IN')} places${query ? ` matching “${query}”` : ''}.`}
                </span>
                <Link to="/explore" className="font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                  {t('All districts', 'എല്ലാ ജില്ലകളും')}
                </Link>
              </div>
            </>
          ) : (
            <div className="mt-5 border-t border-rule">
              <EmptyState
                title={t('No places match that search', 'ആ തിരയലിന് യോജിക്കുന്ന സ്ഥലങ്ങളില്ല')}
                body={t('Try a different spelling or clear the search. If an ulsavam is missing from this district, you can add it.', 'മറ്റൊരു അക്ഷരവിന്യാസം പരീക്ഷിക്കുക അല്ലെങ്കിൽ തിരയൽ മായ്ക്കുക. ഈ ജില്ലയിൽ നിന്ന് ഒരു ഉത്സവം വിട്ടുപോയിട്ടുണ്ടെങ്കിൽ നിങ്ങൾക്കത് ചേർക്കാം.')}
                action={<Link to="/contribute" className="btn-primary btn-sm no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
