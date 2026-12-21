import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { absoluteUrl, breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { copyText, categoryLabel, countdownLabel, fmtDate, fmtDateShort, fmtRange, googleMapsDirectionsUrl, googleMapsPlaceUrl, mapsCopyText, todayISO } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { Edition, FestivalDetail } from '@/lib/types';
import { Crumbs, ErrorBlock, LoadingBlock } from '@/components/ui';
import { PhotoGallery } from '@/components/PhotoGallery';
import { SinglePointMap } from '@/components/PlacesMap';

function EditionRow({ edition, upcoming }: { edition: Edition; upcoming: boolean }) {
  const { t, lang } = useI18n();
  const live = edition.start_date <= todayISO() && edition.end_date >= todayISO();
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-2 border-b border-rule py-4 sm:grid-cols-[96px_minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-6">
      <div>
        <p className="tnum font-display text-[22px] font-semibold leading-none text-ink-900">{edition.year}</p>
        <p className="mt-1.5 text-[13px] font-medium leading-tight text-ink-500">
          {upcoming ? (live ? t('On now', 'ഇപ്പോൾ നടക്കുന്നു') : t('Upcoming', 'വരാനിരിക്കുന്നു')) : t('Past', 'കഴിഞ്ഞത്')}
        </p>
      </div>
      <div className="min-w-0">
        <p className="tnum text-[15px] font-semibold text-ink-900">{fmtRange(edition.start_date, edition.end_date, lang)}</p>
        <p className="mt-0.5 text-sm text-ink-500">
          {edition.main_day
            ? `${t('Main day', 'പ്രധാന ദിവസം')}, ${fmtDate(edition.main_day, { weekday: true, lang })}`
            : t('Main day not recorded', 'പ്രധാന ദിവസം രേഖപ്പെടുത്തിയിട്ടില്ല')}
          {upcoming && !live ? `, ${countdownLabel(edition.start_date, undefined, lang)}` : ''}
        </p>
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:col-span-1 sm:justify-end">
        {edition.source_url ? (
          <a href={edition.source_url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
            {t('Source', 'സ്രോതസ്സ്')}
          </a>
        ) : edition.source ? (
          <span className="text-ink-500">{edition.source}</span>
        ) : null}
        {edition.last_verified_at && (
          <span className="tnum text-ink-500">{t('Checked', 'പരിശോധിച്ചത്')} {fmtDateShort(edition.last_verified_at, lang)}</span>
        )}
      </div>
    </div>
  );
}

export default function FestivalPage() {
  const { t, lang } = useI18n();
  const { slug = '' } = useParams();
  const fest = useAsync(() => publicGet<FestivalDetail>(`/festivals/${slug}`), [slug]);
  const [copied, setCopied] = useState(false);
  const d = fest.data;
  const origin = window.location.origin;
  const inst = d?.institution;
  const next = d?.upcoming_editions[0] ?? null;
  const firstPhoto = d?.photos[0] ?? null;
  const dateRange = next && next.start_date ? fmtRange(next.start_date, next.end_date, lang) : '';
  const notFound = fest.error instanceof ApiError && fest.error.status === 404;
  const venueEn = inst ? `${inst.name}, ${inst.district.name}` : '';
  const venueMl = inst ? `${inst.district.name} ജില്ലയിലെ ${inst.name}` : '';
  usePageMeta({
    title: notFound ? t('Festival not found', 'ഉത്സവം കണ്ടെത്തിയില്ല') : d ? d.name : null,
    description:
      d && inst
        ? next && next.start_date
          ? t(
              `${d.name} at ${venueEn}, Kerala: next dates ${dateRange}. Venue, map and editions by year.`,
              `${venueMl}യിലെ ${d.name}: അടുത്ത തീയതികൾ ${dateRange}. സ്ഥലം, മാപ്പ്, വർഷം തോറുമുള്ള പതിപ്പുകൾ.`,
            )
          : d.editions.length > 0
            ? t(
                `${d.name} at ${venueEn}, Kerala: dates by year. This year’s dates are not announced yet; editions are recorded only when verified.`,
                `${venueMl}യിലെ ${d.name}: വർഷം തോറുമുള്ള തീയതികൾ. ഈ വർഷത്തെ തീയതികൾ ഇതുവരെ പ്രഖ്യാപിച്ചിട്ടില്ല; സ്ഥിരീകരിച്ച പതിപ്പുകൾ മാത്രമാണ് രേഖപ്പെടുത്തുന്നത്.`,
              )
            : t(
                `${d.name} at ${venueEn}, Kerala: dates awaited, no edition has been published yet.`,
                `${venueMl}യിലെ ${d.name}: തീയതികൾ കാത്തിരിക്കുന്നു, ഇതുവരെ ഒരു പതിപ്പും പ്രസിദ്ധീകരിച്ചിട്ടില്ല.`,
              )
        : undefined,
    path: `/festivals/${slug}`,
    image: firstPhoto?.medium ?? null,
    imageAlt: firstPhoto ? `${firstPhoto.caption || d?.name || 'Festival'} (photo: ${firstPhoto.attribution || 'contributor'})` : undefined,
    noindex: notFound,
    jsonLd:
      d && inst
        ? {
            '@graph': [
              {
                '@type': 'Festival',
                name: d.name,
                ...(d.name_local ? { alternateName: d.name_local } : {}),
                url: `${origin}/festivals/${d.slug}`,
                ...(firstPhoto ? { image: absoluteUrl(firstPhoto.medium, origin) } : {}),
                ...(next && next.start_date
                  ? {
                      startDate: next.start_date,
                      endDate: next.end_date || next.start_date,
                      eventStatus: 'https://schema.org/EventScheduled',
                      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
                    }
                  : {}),
                location: {
                  '@type': inst.type === 'church' ? 'Church' : 'HinduTemple',
                  name: inst.name,
                  url: `${origin}/institutions/${inst.slug}`,
                  address: {
                    '@type': 'PostalAddress',
                    ...(inst.address ? { streetAddress: inst.address } : {}),
                    addressLocality: inst.taluk ? `${inst.taluk.name}, ${inst.district.name}` : inst.district.name,
                    addressRegion: 'Kerala',
                    addressCountry: 'IN',
                  },
                  geo: { '@type': 'GeoCoordinates', latitude: inst.latitude, longitude: inst.longitude },
                },
              },
              breadcrumbJsonLd(origin, [
                { name: 'ULSAVAM KERALA', path: '/' },
                { name: inst.district.name, path: `/districts/${inst.district.slug}` },
                { name: inst.name, path: `/institutions/${inst.slug}` },
                { name: d.name, path: `/festivals/${d.slug}` },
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

  if (fest.error) {
    return <div className="container-x py-10"><ErrorBlock error={fest.error} onRetry={fest.reload} /></div>;
  }
  if (fest.loading && !d) {
    return <div className="container-x py-16"><LoadingBlock label={t('Opening festival…', 'ഉത്സവം തുറക്കുന്നു…')} /></div>;
  }
  if (!d) return null;

  const venue = d.institution;
  const updateLink = '/contribute';
  const correctionLink = '/contribute';
  const today = todayISO();
  const nextLive = next ? next.start_date <= today && next.end_date >= today : false;
  const placeLine = `${venue.address ? `${venue.address}, ` : ''}${venue.taluk ? `${venue.taluk.name} ${t('taluk', 'താലൂക്ക്')}, ` : ''}${venue.district.name} ${t('district', 'ജില്ല')}`;

  return (
    <div>
      <section className="border-b border-rule">
        <div className="container-x pb-7 pt-5 sm:pb-9 sm:pt-7">
          <Crumbs
            items={[
              { label: t('Map', 'മാപ്പ്'), to: '/' },
              { label: venue.district.name, to: `/districts/${venue.district.slug}` },
              { label: d.name },
            ]}
          />
          <div className="mt-4 max-w-[820px]">
            <p className="text-sm font-medium text-ink-600">
              {categoryLabel(d.category, lang)}
              {d.last_verified_at && (
                <>, {t('Verified', 'സ്ഥിരീകരിച്ചത്')} <span className="tnum">{fmtDateShort(d.last_verified_at, lang)}</span></>
              )}
            </p>
            <h1 className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
              <span>{d.name}</span>
              {d.name_local && d.name_local !== d.name && (
                <span className="font-ml text-[26px] font-semibold leading-tight text-ink-900 sm:text-[30px]">{d.name_local}</span>
              )}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
              {t('At', 'സ്ഥലം')}{' '}
              <Link to={`/institutions/${venue.slug}`} className="font-medium text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">
                {venue.name}
              </Link>
              , {venue.taluk ? `${venue.taluk.name}, ` : ''}{venue.district.name}
            </p>
          </div>
        </div>
      </section>

      <div className="container-x py-8 sm:py-10">
        <div className="max-w-[820px]">
          <section className="border-b border-rule pb-7">
            <p className="text-[15px] font-medium text-ink-600">
              {next ? (nextLive ? t('On now', 'ഇപ്പോൾ നടക്കുന്നു') : t('Next date', 'അടുത്ത തീയതി')) : t('Next date', 'അടുത്ത തീയതി')}
            </p>
            {next ? (
              <>
                <p className="tnum mt-1 font-display text-[30px] font-semibold leading-[1.1] text-ink-900 sm:text-[36px]">
                  {fmtRange(next.start_date, next.end_date, lang)}
                </p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-600">
                  {next.main_day
                    ? `${t('Main day', 'പ്രധാന ദിവസം')}: ${fmtDate(next.main_day, { weekday: true, lang })}, ${countdownLabel(next.start_date, undefined, lang)}`
                    : `${next.year} ${t('edition', 'പതിപ്പ്')}, ${countdownLabel(next.start_date, undefined, lang)}`}
                </p>
              </>
            ) : (
              <p className="mt-1.5 max-w-[60ch] text-[17px] leading-relaxed text-ink-600">
                {d.editions.length === 0
                  ? t(
                      'Dates awaited. No edition has been published yet. We do not guess.',
                      'തീയതികൾ കാത്തിരിക്കുന്നു. ഇതുവരെ ഒരു പതിപ്പും പ്രസിദ്ധീകരിച്ചിട്ടില്ല. ഞങ്ങൾ ഊഹിക്കുന്നില്ല.',
                    )
                  : t(
                      'Dates awaited. This year’s date has not been confirmed yet. We do not guess.',
                      'തീയതികൾ കാത്തിരിക്കുന്നു. ഈ വർഷത്തെ തീയതി ഇതുവരെ സ്ഥിരീകരിച്ചിട്ടില്ല. ഞങ്ങൾ ഊഹിക്കുന്നില്ല.',
                    )}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link to={updateLink} className="btn-primary btn-sm no-underline">
                {next ? t('Add or correct dates', 'തീയതികൾ ചേർക്കുക അല്ലെങ്കിൽ തിരുത്തുക') : t('Share verified dates', 'സ്ഥിരീകരിച്ച തീയതികൾ പങ്കിടുക')}
              </Link>
              <a href={googleMapsDirectionsUrl(venue.latitude, venue.longitude)} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {t('Directions', 'വഴി കാണുക')}
              </a>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Dates', 'തീയതികൾ')}</h2>
            <p className="mt-1 text-sm text-ink-500">{t('Each year is recorded separately with its own source.', 'ഓരോ വർഷവും അതിന്റേതായ സ്രോതസ്സോടെ വെവ്വേറെ രേഖപ്പെടുത്തുന്നു.')}</p>
            <div className="mt-4 border-t border-ink-900/25">
              {d.editions.length === 0 ? (
                <div className="border-b border-rule py-5 text-[15px] text-ink-600">
                  {t('No dates recorded yet.', 'തീയതികളൊന്നും ഇതുവരെ രേഖപ്പെടുത്തിയിട്ടില്ല.')}{' '}
                  <Link to={updateLink} className="font-medium text-ink-900 underline decoration-rule underline-offset-4 hover:decoration-ink-900">{t('Add the first year', 'ആദ്യ വർഷം ചേർക്കുക')}</Link>.
                </div>
              ) : (
                <>
                  {d.upcoming_editions.map((e) => <EditionRow key={e.id} edition={e} upcoming />)}
                  {d.past_editions.map((e) => <EditionRow key={e.id} edition={e} upcoming={false} />)}
                </>
              )}
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Place', 'സ്ഥലം')}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-600">{placeLine}</p>
            <div className="mt-4 overflow-hidden bg-sunk">
              <SinglePointMap latitude={venue.latitude} longitude={venue.longitude} name={venue.name} type={venue.type} height={320} href={googleMapsPlaceUrl(venue.latitude, venue.longitude)} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="tnum rounded-[4px] border border-rule bg-surface px-3 py-1.5 text-sm text-ink-700">{mapsCopyText(venue.latitude, venue.longitude)}</span>
              <a href={googleMapsPlaceUrl(venue.latitude, venue.longitude)} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {t('Open in Google Maps', 'Google Maps-ൽ തുറക്കുക')}
              </a>
              <button type="button" onClick={async () => { if (await copyText(mapsCopyText(venue.latitude, venue.longitude))) setCopied(true); }} className="btn-outline btn-sm">
                {copied ? t('Copied', 'പകർത്തി') : t('Copy coordinates', 'കോർഡിനേറ്റുകൾ പകർത്തുക')}
              </button>
              <Link to={`/institutions/${venue.slug}`} className="text-sm font-medium text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
                {venue.name}
              </Link>
            </div>
          </section>

          <section className="mt-10">
            <PhotoGallery photos={d.photos} title={d.name} fallbackLabel={t('No photograph yet', 'ഇതുവരെ ഫോട്ടോയില്ല')} />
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
