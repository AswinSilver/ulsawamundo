import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import clsx from 'clsx';
import { ApiError, publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import type { InstitutionListItem, TalukDetail } from '@/lib/types';
import { Crumbs, EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui';
import { ClusteredPlacesMap, type MapPlace } from '@/components/PlacesMap';
import { InstitutionCard } from '@/components/cards';

const NO_PLACES: MapPlace[] = [];

/** Leaflet-order box [[south, west], [north, east]] around a taluk geometry. */
function geometryBounds(geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon): [[number, number], [number, number]] | null {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  const visit = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [lng, lat] = coords as [number, number];
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const c of coords) visit(c);
  };
  visit(geometry.coordinates);
  if (!Number.isFinite(minLat)) return null;
  return [[minLat, minLng], [maxLat, maxLng]];
}

export default function TalukPage() {
  const { t: tr, lang } = useI18n();
  const { id = '' } = useParams();
  const taluk = useAsync(() => publicGet<TalukDetail>(`/geo/taluks/${id}`), [id]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | 'temple' | 'church'>('all');
  const [limit, setLimit] = useState(36);

  const td = taluk.data;
  const tp = td?.taluk.properties;
  const all = taluk.data?.institutions ?? [];
  const templeCount = all.filter((i) => i.type === 'temple').length;
  const churchCount = all.filter((i) => i.type === 'church').length;
  const origin = window.location.origin;
  const talukDescription = tp && td
    ? tp.counts.festivals > 0
      ? tr(
          `${tp.name} taluk, ${td.district.name} district, Kerala: ${all.length.toLocaleString('en-IN')} place${all.length === 1 ? '' : 's'} with ${tp.counts.festivals} ulsavam${tp.counts.festivals === 1 ? '' : 's'} and perunnal${tp.counts.festivals === 1 ? '' : 's'}, with dates and a map.`,
          `${td.district.name} ജില്ലയിലെ ${tp.name} താലൂക്ക്, കേരളം: ${all.length.toLocaleString('en-IN')} സ്ഥലങ്ങളിൽ ${tp.counts.festivals} ഉത്സവങ്ങളും പെരുന്നാളുകളും, വരാനിരിക്കുന്ന തീയതികളും മാപ്പും.`,
        )
      : tr(
          `${tp.name} taluk, ${td.district.name} district, Kerala: ulsavams and perunnals at temples and churches, with upcoming dates and a map as they are published.`,
          `${td.district.name} ജില്ലയിലെ ${tp.name} താലൂക്ക്, കേരളം: ക്ഷേത്രങ്ങളിലെയും പള്ളികളിലെയും ഉത്സവങ്ങളും പെരുന്നാളുകളും; പ്രസിദ്ധീകരിക്കുന്ന തീയതികളും മാപ്പും.`,
        )
    : undefined;
  usePageMeta(
    taluk.error instanceof ApiError && taluk.error.status === 404
      ? { title: tr('Taluk not found', 'താലൂക്ക് കണ്ടെത്തിയില്ല'), path: `/taluks/${id}`, noindex: true }
      : {
          title: tp ? (lang === 'ml' ? `${tp.name} താലൂക്ക്` : `${tp.name} taluk`) : null,
          description: talukDescription,
          path: `/taluks/${id}`,
          jsonLd:
            tp && td
              ? {
                  '@graph': [
                    {
                      '@type': 'AdministrativeArea',
                      name: `${tp.name} taluk`,
                      url: `${origin}/taluks/${tp.id}`,
                      containedInPlace: {
                        '@type': 'AdministrativeArea',
                        name: `${td.district.name} district`,
                        url: `${origin}/districts/${td.district.slug}`,
                      },
                    },
                    breadcrumbJsonLd(origin, [
                      { name: 'ULSAVAM KERALA', path: '/' },
                      { name: td.district.name, path: `/districts/${td.district.slug}` },
                      { name: tp.name, path: `/taluks/${tp.id}` },
                    ]),
                  ],
                }
              : null,
        },
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((i) => (type === 'all' || i.type === type) && (!q || i.name.toLowerCase().includes(q) || (i.name_local ?? '').toLowerCase().includes(q) || (i.address ?? '').toLowerCase().includes(q)));
  }, [all, query, type]);

  const mapPlaces = useMemo(
    () => filtered.map((i) => ({ id: i.id, slug: i.slug, name: i.name, type: i.type, latitude: i.latitude, longitude: i.longitude, href: `/institutions/${i.slug}` })),
    [filtered],
  );

  const cards: InstitutionListItem[] = useMemo(
    () =>
      filtered.slice(0, limit).map((i) => ({
        id: i.id, slug: i.slug, name: i.name, name_local: i.name_local, type: i.type, denomination: i.denomination, address: i.address,
        district: taluk.data ? { id: taluk.data.district.id, slug: taluk.data.district.slug, name: taluk.data.district.name } : { id: 0, slug: '', name: '' },
        taluk: taluk.data ? { id: taluk.data.taluk.properties.id, slug: taluk.data.taluk.properties.slug, name: taluk.data.taluk.properties.name } : null,
        latitude: i.latitude, longitude: i.longitude, festival_count: i.festival_count, photo_count: i.primary_photo ? 1 : 0, verified_at: null,
        primary_photo: i.primary_photo ? { caption: null, attribution: null, license: null, source_url: null, width: null, height: null, thumb: i.primary_photo.thumb, medium: i.primary_photo.medium, full: i.primary_photo.medium } : null,
        next_edition: i.next_edition ?? null,
      })),
    [filtered, limit, taluk.data],
  );

  const talukBounds = useMemo(() => (td ? geometryBounds(td.taluk.geometry) : null), [td]);

  if (taluk.error) {
    return (
      <div className="container-x py-10">
        <ErrorBlock error={taluk.error} onRetry={taluk.reload} />
      </div>
    );
  }
  if (taluk.loading && !taluk.data) {
    return (
      <div className="container-x py-16">
        <LoadingBlock label={tr('Opening taluk…', 'താലൂക്ക് തുറക്കുന്നു…')} />
      </div>
    );
  }
  if (!tp || !td) return null;

  const locale = lang === 'ml' ? 'ml-IN' : 'en-IN';

  return (
    <div>
      <section className="border-b border-rule">
        <div className="container-x pb-7 pt-5 sm:pb-9 sm:pt-7">
          <Crumbs items={[{ label: tr('Map', 'മാപ്പ്'), to: '/' }, { label: td.district.name, to: `/districts/${td.district.slug}` }, { label: tp.name }]} />
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
                {tp.name}
              </h1>
              <p className="mt-2 text-[17px] leading-snug text-ink-700">
                {tr('Taluk in', 'താലൂക്ക്,')}{' '}
                <Link to={`/districts/${td.district.slug}`} className="font-medium text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">
                  {td.district.name}
                </Link>{' '}
                {tr('district', 'ജില്ല')}
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-600">
                <span className="tnum font-medium text-ink-900">{all.length.toLocaleString(locale)}</span>{' '}
                {lang === 'ml'
                  ? 'ഉത്സവമുള്ള സ്ഥലങ്ങൾ'
                  : all.length === 1
                    ? 'place with an ulsavam or perunnal'
                    : 'places with ulsavams or perunnals'},{' '}
                <span className="tnum font-medium text-ink-900">{templeCount.toLocaleString(locale)}</span> {tr(templeCount === 1 ? 'temple' : 'temples', 'ക്ഷേത്രങ്ങൾ')},{' '}
                <span className="tnum font-medium text-ink-900">{churchCount.toLocaleString(locale)}</span> {tr(churchCount === 1 ? 'church' : 'churches', 'പള്ളികൾ')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
              <Link to="/contribute" className="btn-primary btn-sm no-underline">{tr('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
              <Link to={`/districts/${td.district.slug}`} className="text-sm font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {tr(`All of ${td.district.name}`, `${td.district.name} മുഴുവൻ`)}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container-x py-8 sm:py-10">
        {all.length === 0 ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
            <div className="overflow-hidden bg-sunk">
              <ClusteredPlacesMap
                places={NO_PLACES}
                frame={talukBounds}
                ariaLabel={tr(`Map of ${tp.name} taluk`, `${tp.name} താലൂക്കിന്റെ മാപ്പ്`)}
                height="clamp(380px, 56vh, 520px)"
                center={tp.centroid ? [tp.centroid[1], tp.centroid[0]] : undefined}
              />
            </div>
            <div className="flex flex-col items-start justify-center gap-4">
              <h2 className="font-display text-[24px] font-semibold leading-snug text-ink-900">
                {tr('No ulsavams or perunnals added in this taluk yet', 'ഈ താലൂക്കിൽ ഇതുവരെ ഉത്സവങ്ങളോ പെരുന്നാളുകളോ ചേർത്തിട്ടില്ല')}
              </h2>
              <p className="text-sm leading-relaxed text-ink-600">
                {tr(
                  'Temples and churches appear on this map once an ulsavam or perunnal is added for them.',
                  'ഒരു ക്ഷേത്രത്തിനോ പള്ളിക്കോ ഉത്സവമോ പെരുന്നാളോ ചേർത്താൽ അത് ഈ മാപ്പിൽ കാണാം.',
                )}
              </p>
              <Link to="/contribute" className="btn-primary btn-sm no-underline">
                {tr('Add a festival', 'ഉത്സവം ചേർക്കുക')}
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">
                  {tr(`Places in ${tp.name}`, `${tp.name} താലൂക്കിലെ സ്ഥലങ്ങൾ`)}
                </h2>
                <p className="mt-1 text-sm text-ink-500">
                  {tr('Temples and churches in this taluk with an ulsavam or perunnal added.', 'ഈ താലൂക്കിൽ ഉത്സവമോ പെരുന്നാളോ ചേർത്ത ക്ഷേത്രങ്ങളും പള്ളികളും.')}
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="relative block w-full sm:w-64">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
                  <input
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setLimit(36); }}
                    placeholder={tr('Search by name or address', 'പേര് അല്ലെങ്കിൽ വിലാസം അനുസരിച്ച് തിരയുക')}
                    className="input py-2 pl-9 text-[15px]"
                    aria-label={tr('Search institutions in this taluk', 'ഈ താലൂക്കിലെ സ്ഥാപനങ്ങൾ തിരയുക')}
                  />
                </label>
                <div className="seg" role="group" aria-label={tr('Filter by place type', 'തരം അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക')}>
                  {(['all', 'temple', 'church'] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => { setType(o); setLimit(36); }}
                      className={clsx('seg-btn', type === o && 'seg-btn-on')}
                      aria-pressed={type === o}
                    >
                      {o === 'all'
                        ? `${tr('All', 'എല്ലാം')} ${all.length}`
                        : o === 'temple'
                          ? `${tr('Temples', 'ക്ഷേത്രങ്ങൾ')} ${templeCount}`
                          : `${tr('Churches', 'പള്ളികൾ')} ${churchCount}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-hidden bg-sunk">
              {mapPlaces.length ? (
                <ClusteredPlacesMap
                  places={mapPlaces}
                  frame={talukBounds}
                  ariaLabel={tr(`Map of ${tp.name} taluk`, `${tp.name} താലൂക്കിന്റെ മാപ്പ്`)}
                  height="clamp(380px, 56vh, 520px)"
                  center={tp.centroid ? [tp.centroid[1], tp.centroid[0]] : undefined}
                />
              ) : (
                <div className="p-6">
                  <EmptyState title={tr('No places match', 'പൊരുത്തമുള്ള സ്ഥലങ്ങളില്ല')} body={tr('Adjust the search or type filter above.', 'മുകളിലെ തിരയലോ തരം ഫിൽട്ടറോ മാറ്റുക.')} />
                </div>
              )}
            </div>

            {cards.length > 0 ? (
              <>
                <div className="mt-8 grid gap-x-10 border-t border-rule sm:grid-cols-2 lg:grid-cols-3">
                  {cards.map((i) => <InstitutionCard key={i.id} item={i} />)}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-500">
                  <span>
                    {lang === 'ml'
                      ? `${filtered.length} സ്ഥലങ്ങളിൽ ${cards.length} എണ്ണം കാണിക്കുന്നു${query ? `, “${query}” എന്നതിന് യോജിക്കുന്നവ` : ''}.`
                      : `Showing ${cards.length} of ${filtered.length} place${filtered.length === 1 ? '' : 's'}${query ? ` matching “${query}”` : ''}.`}
                  </span>
                  {limit < filtered.length && (
                    <button type="button" onClick={() => setLimit((n) => n + 48)} className="btn-outline btn-sm">{tr('Show more', 'കൂടുതൽ കാണിക്കുക')}</button>
                  )}
                </div>
              </>
            ) : (
              <div className="mt-8 border-t border-rule">
                <EmptyState
                  title={tr('No place matches those filters', 'ആ ഫിൽട്ടറുകൾക്ക് യോജിക്കുന്ന സ്ഥലമില്ല')}
                  body={tr('Try clearing the search. If an ulsavam is missing from this taluk, you can add it.', 'തിരയൽ മായ്ക്കുക. ഈ താലൂക്കിൽ നിന്ന് ഒരു ഉത്സവം വിട്ടുപോയിട്ടുണ്ടെങ്കിൽ നിങ്ങൾക്കത് ചേർക്കാം.')}
                  action={<Link to="/contribute" className="btn-primary btn-sm no-underline">{tr('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
