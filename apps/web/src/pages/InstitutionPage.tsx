import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { absoluteUrl, breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { copyText, countdownLabel, fmtDateShort, fmtRange, googleMapsDirectionsUrl, googleMapsPlaceUrl, mapsCopyText } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { InstitutionDetail } from '@/lib/types';
import { Crumbs, ErrorBlock, LoadingBlock } from '@/components/ui';
import { PhotoGallery } from '@/components/PhotoGallery';
import { SinglePointMap } from '@/components/PlacesMap';

export default function InstitutionPage() {
  const { t, lang } = useI18n();
  const { slug = '' } = useParams();
  const inst = useAsync(() => publicGet<InstitutionDetail>(`/institutions/${slug}`), [slug]);
  const [copied, setCopied] = useState(false);
  const d = inst.data;
  const origin = window.location.origin;
  const photo = d?.photos[0] ?? null;
  const placeEn = d ? `${d.district.name}${d.taluk ? `, ${d.taluk.name} taluk` : ''}` : '';
  const placeMl = d ? `${d.taluk ? `${d.taluk.name} താലൂക്ക്, ` : ''}${d.district.name_ml ?? d.district.name} ജില്ല` : '';
  const festivalNames = d ? d.festivals.slice(0, 3).map((f) => f.name) : [];
  const notFound = inst.error instanceof ApiError && inst.error.status === 404;
  const kindMl = d?.type === 'church' ? 'പള്ളി' : 'ക്ഷേത്രം';
  usePageMeta({
    title: notFound ? t('Place not found', 'സ്ഥലം കണ്ടെത്തിയില്ല') : d ? d.name : null,
    description: d
      ? festivalNames.length > 0
        ? t(
            `${d.name}, a ${d.type} in ${placeEn}, Kerala: dates for ${festivalNames.join(', ')} and a map with photos.`,
            `${d.name}, ${placeMl}യിലെ ${kindMl}: ${festivalNames.join(', ')} എന്നിവയുടെ തീയതികൾ, മാപ്പ്, ഫോട്ടോകൾ.`,
          )
        : t(
            `${d.name}, a ${d.type} in ${placeEn}, Kerala: location on the map and photos.`,
            `${d.name}, ${placeMl}യിലെ ${kindMl}: മാപ്പിലെ സ്ഥാനവും ഫോട്ടോകളും.`,
          )
      : undefined,
    path: `/institutions/${slug}`,
    image: photo?.medium ?? null,
    imageAlt: photo ? `${photo.caption || d?.name || 'Place of worship'} (photo: ${photo.attribution || 'contributor'})` : undefined,
    type: d ? 'place' : 'website',
    noindex: notFound,
    jsonLd: d
      ? {
          '@graph': [
            {
              '@type': d.type === 'church' ? 'Church' : 'HinduTemple',
              name: d.name,
              ...(d.name_local ? { alternateName: d.name_local } : {}),
              url: `${origin}/institutions/${d.slug}`,
              ...(photo ? { image: absoluteUrl(photo.medium, origin) } : {}),
              address: {
                '@type': 'PostalAddress',
                ...(d.address ? { streetAddress: d.address } : {}),
                addressLocality: d.taluk ? `${d.taluk.name}, ${d.district.name}` : d.district.name,
                addressRegion: 'Kerala',
                addressCountry: 'IN',
              },
              geo: { '@type': 'GeoCoordinates', latitude: d.latitude, longitude: d.longitude },
              containedInPlace: {
                '@type': 'AdministrativeArea',
                name: `${d.district.name} district`,
                url: `${origin}/districts/${d.district.slug}`,
              },
            },
            breadcrumbJsonLd(origin, [
              { name: 'ULSAVAM KERALA', path: '/' },
              { name: d.district.name, path: `/districts/${d.district.slug}` },
              { name: d.name, path: `/institutions/${d.slug}` },
            ]),
          ],
        }
      : null,
  });

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (inst.error) {
    return <div className="container-x py-10"><ErrorBlock error={inst.error} onRetry={inst.reload} /></div>;
  }
  if (inst.loading && !d) {
    return <div className="container-x py-16"><LoadingBlock label={t('Opening place…', 'സ്ഥലം തുറക്കുന്നു…')} /></div>;
  }
  if (!d) return null;

  const isChurch = d.type === 'church';
  const correctionLink = '/contribute';
  const districtName = lang === 'ml' && d.district.name_ml ? d.district.name_ml : d.district.name;
  const sourceLabel =
    d.source === 'osm+wikidata'
      ? 'OpenStreetMap + Wikidata'
      : d.source === 'wikidata'
        ? 'Wikidata'
        : d.source === 'community'
          ? t('Community contribution', 'സമൂഹ സംഭാവന')
          : 'OpenStreetMap';
  const addressLine = `${d.address ? `${d.address}, ` : ''}${d.taluk ? `${d.taluk.name} ${t('taluk', 'താലൂക്ക്')}, ` : ''}${districtName} ${t('district', 'ജില്ല')}`;

  return (
    <div>
      <section className="border-b border-rule">
        <div className="container-x pb-7 pt-5 sm:pb-9 sm:pt-7">
          <Crumbs
            items={[
              { label: t('Map', 'മാപ്പ്'), to: '/' },
              { label: d.district.name, to: `/districts/${d.district.slug}` },
              { label: d.name },
            ]}
          />
          <div className="mt-4 max-w-[820px]">
            <p className="text-sm font-medium text-ink-600">
              {isChurch ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}
              {d.denomination ? `, ${d.denomination}` : ''}
            </p>
            <h1 className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
              <span>{d.name}</span>
              {d.name_local && d.name_local !== d.name && (
                <span className="font-ml text-[26px] font-semibold leading-tight text-ink-900 sm:text-[30px]">{d.name_local}</span>
              )}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-600">{addressLine}</p>
          </div>
        </div>
      </section>

      <div className="container-x py-8 sm:py-10">
        <div className="max-w-[820px]">
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
              <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">
                {t('Ulsavams here', 'ഇവിടത്തെ ഉത്സവങ്ങൾ')}
              </h2>
              <Link to="/contribute" className="text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
              </Link>
            </div>
            {d.festivals.length === 0 ? (
              <div className="border-b border-rule py-5">
                <p className="text-[15px] leading-relaxed text-ink-600">
                  {t('No ulsavam has been listed for this place yet.', 'ഈ സ്ഥലത്തിന് ഇതുവരെ ഒരു ഉത്സവവും രേഖപ്പെടുത്തിയിട്ടില്ല.')}
                </p>
                <Link to="/contribute" className="btn-primary btn-sm mt-3 no-underline">
                  {t('Add the first one', 'ആദ്യത്തേത് ചേർക്കുക')}
                </Link>
              </div>
            ) : (
              <ul>
                {d.festivals.map((f) => {
                  const ne = f.next_edition;
                  return (
                    <li key={f.id} className="border-b border-rule">
                      <Link to={`/festivals/${f.slug}`} className="group block py-4 no-underline">
                        <h3 className="font-display text-[20px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                          {f.name}
                        </h3>
                        <p className="tnum mt-1 text-[15px] font-medium text-ink-700">
                          {ne ? (
                            <>
                              {fmtRange(ne.start_date, ne.end_date, lang)},{' '}
                              <span className="font-normal text-ink-500">{countdownLabel(ne.start_date, undefined, lang)}</span>
                            </>
                          ) : (
                            <span className="font-normal text-ink-500">{t('Dates awaited', 'തീയതികൾ കാത്തിരിക്കുന്നു')}</span>
                          )}
                        </p>
                        {ne?.main_day && (
                          <p className="mt-0.5 text-sm text-ink-500">
                            {t('Main day', 'പ്രധാന ദിവസം')}, <span className="tnum">{fmtDateShort(ne.main_day, lang)}</span>
                          </p>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="mt-10">
            <PhotoGallery photos={d.photos} title={d.name} fallbackLabel={t('No photograph yet', 'ഇതുവരെ ഫോട്ടോയില്ല')} />
          </section>

          <section className="mt-12">
            <h2 className="border-b border-ink-900/25 pb-2 font-display text-[28px] font-semibold leading-tight text-ink-900">
              {t('Place', 'സ്ഥലം')}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-600">{addressLine}</p>
            <div className="mt-4 overflow-hidden bg-sunk">
              <SinglePointMap
                latitude={d.latitude}
                longitude={d.longitude}
                name={d.name}
                type={d.type}
                height={340}
                href={googleMapsPlaceUrl(d.latitude, d.longitude)}
                nearby={d.nearby.map((n) => ({ id: n.id, slug: n.slug, name: n.name, type: n.type, latitude: n.latitude, longitude: n.longitude, href: `/institutions/${n.slug}`, subtitle: n.district_name }))}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="tnum rounded-[4px] border border-rule bg-surface px-3 py-1.5 text-sm text-ink-700">
                {mapsCopyText(d.latitude, d.longitude)}
              </span>
              <a href={googleMapsDirectionsUrl(d.latitude, d.longitude)} target="_blank" rel="noopener noreferrer" className="btn-primary btn-sm no-underline">
                {t('Directions', 'വഴി കാണുക')}
              </a>
              <button type="button" onClick={async () => { if (await copyText(mapsCopyText(d.latitude, d.longitude))) setCopied(true); }} className="btn-outline btn-sm">
                {copied ? t('Copied', 'പകർത്തി') : t('Copy coordinates', 'കോർഡിനേറ്റുകൾ പകർത്തുക')}
              </button>
              <a href={googleMapsPlaceUrl(d.latitude, d.longitude)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                Google Maps
              </a>
            </div>
            <p className="mt-4 text-sm text-ink-500">
              {t('Source', 'സ്രോതസ്സ്')}: {sourceLabel}
              {d.wikidata_qid && (
                <>
                  ,{' '}
                  <a href={`https://www.wikidata.org/wiki/${d.wikidata_qid}`} target="_blank" rel="noopener noreferrer" className="text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900">
                    {d.wikidata_qid}
                  </a>
                </>
              )}
            </p>
          </section>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule pt-5 text-sm">
            <Link to="/" className="font-medium text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
              ← {t('Back to the map', 'മാപ്പിലേക്ക് മടങ്ങുക')}
            </Link>
            <Link to={correctionLink} className="font-medium text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
              {t('Suggest a correction', 'തിരുത്തൽ നിർദ്ദേശിക്കുക')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
