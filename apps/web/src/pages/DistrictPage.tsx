import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import type { DistrictDetail, DistrictFeature, UpcomingItem } from '@/lib/types';
import { Crumbs, ErrorBlock, LoadingBlock } from '@/components/ui';
import { KeralaMap3D } from '@/components/KeralaMap3D';

const NO_DISTRICTS: DistrictFeature[] = [];
const NO_UPCOMING: UpcomingItem[] = [];

export default function DistrictPage() {
  const { t, lang } = useI18n();
  const { slug = '' } = useParams();
  const navigate = useNavigate();

  const detail = useAsync(() => publicGet<DistrictDetail>(`/geo/districts/${slug}`), [slug]);

  const fresh = detail.data && detail.data.district.properties.slug === slug ? detail.data : null;
  const d = fresh?.district.properties;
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

  const features = useMemo(() => (fresh ? [fresh.district] : NO_DISTRICTS), [fresh]);
  const taluks = useMemo(
    () => (fresh ? [...fresh.taluks.features].sort((a, b) => a.properties.name.localeCompare(b.properties.name)) : []),
    [fresh],
  );

  if (detail.error) {
    return (
      <div className="container-x py-10">
        <ErrorBlock error={detail.error} onRetry={detail.reload} />
      </div>
    );
  }
  if (!fresh || !d) {
    return (
      <div className="container-x py-16">
        <LoadingBlock label={t('Opening district…', 'ജില്ല തുറക്കുന്നു…')} />
      </div>
    );
  }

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
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
          <section>
            <h2 className="font-display text-[24px] font-semibold leading-snug text-ink-900">
              {t(`Taluks of ${d.name}`, `${d.name} ജില്ലയിലെ താലൂക്കുകൾ`)}
            </h2>
            <p className="mt-1 text-sm text-ink-500">
              {t(
                'Select a taluk on the 3D map or in the list to open it. Temples, churches and their ulsavams are shown on the taluk page.',
                'മാപ്പിലോ പട്ടികയിലോ ഒരു താലൂക്ക് തിരഞ്ഞെടുത്ത് തുറക്കുക. ക്ഷേത്രങ്ങളും പള്ളികളും അവയുടെ ഉത്സവങ്ങളും താലൂക്ക് പേജിൽ കാണാം.',
              )}
            </p>
            <div className="mt-4 h-[460px] overflow-hidden bg-paper sm:h-[clamp(480px,62vh,620px)]">
              <KeralaMap3D
                className="h-full w-full"
                districts={features}
                upcoming={NO_UPCOMING}
                selectedSlug={slug}
                onSelectDistrict={() => {}}
                onOpenTaluk={(id) => navigate(`/taluks/${id}`)}
                onOpenFestival={(festivalSlug) => navigate(`/festivals/${festivalSlug}`)}
                keepSelected
                fitClose
              />
            </div>
          </section>

          <aside>
            <div className="flex items-baseline justify-between gap-3 border-b border-ink-900/25 pb-2">
              <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
                {t('All taluks', 'എല്ലാ താലൂക്കുകളും')}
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
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
