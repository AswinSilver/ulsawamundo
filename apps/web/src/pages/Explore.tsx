import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import clsx from 'clsx';
import { publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { usePageMeta } from '@/lib/meta';
import { fmtDateShort } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { DistrictFeature, FeatureCollection, UpcomingItem } from '@/lib/types';
import { Crumbs, ErrorBlock, LoadingBlock, Select } from '@/components/ui';
import { ClusteredPlacesMap } from '@/components/PlacesMap';

type SortKey = 'district' | 'temples' | 'churches' | 'next';

export default function ExplorePage() {
  const { t, lang } = useI18n();
  usePageMeta({
    title: t('Explore Kerala', 'കേരളം പര്യവേക്ഷണം ചെയ്യുക'),
    description: t(
      'Browse Kerala district by district: temples, churches, taluks and the ulsavams and perunnals around them.',
      'കേരളം ജില്ല തോറും കാണുക: ക്ഷേത്രങ്ങൾ, പള്ളികൾ, താലൂക്കുകൾ, അവയിലെ ഉത്സവങ്ങളും പെരുന്നാളുകളും.',
    ),
    path: '/explore',
  });
  const districts = useAsync(() => publicGet<FeatureCollection<DistrictFeature>>('/geo/districts'), []);
  const upcoming = useAsync(() => publicGet<{ items: UpcomingItem[]; total: number }>('/discovery/upcoming', { limit: 100 }), []);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('temples');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');

  const featureList = districts.data?.features ?? [];
  const maxTemples = Math.max(1, ...featureList.map((d) => d.properties.counts.temples));
  const maxChurches = Math.max(1, ...featureList.map((d) => d.properties.counts.churches));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = featureList.filter(
      (d) =>
        !q ||
        d.properties.name.toLowerCase().includes(q) ||
        (d.properties.name_ml ?? '').includes(q) ||
        (d.properties.headquarters ?? '').toLowerCase().includes(q),
    );
    const nextTime = (d: DistrictFeature) =>
      d.properties.next_edition ? new Date(d.properties.next_edition.start_date).getTime() : Number.MAX_SAFE_INTEGER;
    const value = (d: DistrictFeature) =>
      sort === 'district'
        ? d.properties.name
        : sort === 'temples'
          ? d.properties.counts.temples
          : sort === 'churches'
            ? d.properties.counts.churches
            : nextTime(d);
    return [...list].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === 'string' ? va.localeCompare(String(vb)) : Number(va) - Number(vb);
      return dir === 'asc' ? cmp : -cmp;
    });
  }, [featureList, query, sort, dir]);

  const mapPlaces = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; slug: string; name: string; type: string; latitude: number; longitude: number; subtitle?: string; href?: string }[] = [];
    for (const item of upcoming.data?.items ?? []) {
      if (seen.has(item.institution_id)) continue;
      seen.add(item.institution_id);
      out.push({
        id: item.institution_id,
        slug: item.institution_slug,
        name: item.institution_name,
        type: item.institution_type,
        latitude: item.latitude,
        longitude: item.longitude,
        subtitle: `${item.festival_name}, ${fmtDateShort(item.start_date, lang)}`,
        href: `/institutions/${item.institution_slug}`,
      });
    }
    return out;
  }, [upcoming.data, lang]);

  const toggleSort = (key: SortKey) => {
    if (sort === key) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSort(key);
      setDir(key === 'district' || key === 'next' ? 'asc' : 'desc');
    }
  };

  const sortMark = (key: SortKey) => (sort === key ? (dir === 'asc' ? ' ↑' : ' ↓') : '');
  const ariaSort = (key: SortKey): 'ascending' | 'descending' | 'none' =>
    sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';

  const CountCell = ({ value, max }: { value: number; max: number }) => (
    <span className="block">
      <span className="tnum block text-[15px] font-medium leading-none text-ink-900">{value.toLocaleString('en-IN')}</span>
      <span className="mt-1.5 block h-[2px] w-full bg-rule/70" aria-hidden>
        <span className="block h-full bg-ink-900/80" style={{ width: `${Math.max(3, Math.round((value / max) * 100))}%` }} />
      </span>
    </span>
  );

  const NextCell = ({ d }: { d: DistrictFeature }) => {
    const next = d.properties.next_edition;
    if (!next) return <span className="text-[13px] leading-snug text-ink-500">{t('Not announced', 'ഇതുവരെ പ്രഖ്യാപിച്ചിട്ടില്ല')}</span>;
    return (
      <span className="block">
        <span className="block text-[13px] font-medium leading-snug text-ink-800">{next.festival_name}</span>
        <span className="tnum mt-0.5 block text-[13px] leading-snug text-ink-500">{fmtDateShort(next.start_date, lang)}</span>
      </span>
    );
  };

  return (
    <div className="container-x py-8 sm:py-10">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: t('Explore Kerala', 'കേരളം പര്യവേക്ഷണം ചെയ്യുക') }]} />
      <div className="mt-4 max-w-[66ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.1] text-ink-900 sm:text-[40px]">
          {t('Explore Kerala', 'കേരളം പര്യവേക്ഷണം ചെയ്യുക')}
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-600">
          {t(
            'Fourteen districts, sixty-one taluks and thousands of temples and churches. Open a district to see its taluks and the ulsavams people have added there.',
            'പതിനാല് ജില്ലകളും അറുപത്തിയൊന്ന് താലൂക്കുകളും ആയിരക്കണക്കിന് ക്ഷേത്രങ്ങളും പള്ളികളും. ഒരു ജില്ല തുറന്ന് അതിലെ താലൂക്കുകളും ആളുകൾ ചേർത്ത ഉത്സവങ്ങളും കാണുക.',
          )}
        </p>
      </div>

      {/* Map, without a card frame */}
      <section className="mt-9 sm:mt-12">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">
            {t('Where festivals are coming up', 'ഉത്സവങ്ങൾ വരാനിരിക്കുന്ന സ്ഥലങ്ങൾ')}
          </h2>
          <p className="max-w-[60ch] text-sm leading-snug text-ink-500">
            {t('Each pin is an institution with a published upcoming edition. Zoom in or select a cluster.', 'പ്രസിദ്ധീകരിച്ച വരാനിരിക്കുന്ന പതിപ്പുള്ള ഓരോ സ്ഥാപനവും ഒരു പിൻ. സൂം ചെയ്യുക അല്ലെങ്കിൽ ഒരു ക്ലസ്റ്റർ തിരഞ്ഞെടുക്കുക.')}
          </p>
        </div>
        <div className="mt-3">
          {upcoming.loading && !upcoming.data ? (
            <LoadingBlock label={t('Mapping upcoming festivals…', 'വരാനിരിക്കുന്ന ഉത്സവങ്ങൾ മാപ്പിൽ അടയാളപ്പെടുത്തുന്നു…')} />
          ) : mapPlaces.length ? (
            <ClusteredPlacesMap places={mapPlaces} height={400} />
          ) : (
            <p className="border-t border-rule py-6 text-sm text-ink-600">
              {t('No upcoming festival editions are published yet. ', 'വരാനിരിക്കുന്ന ഉത്സവ പതിപ്പുകളൊന്നും ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല. ')}
              <Link to="/contribute" className="font-semibold text-ink-900 underline underline-offset-4">{t('Share one', 'ഒന്ന് പങ്കിടുക')}</Link>.
            </p>
          )}
        </div>
      </section>

      {/* Districts: sortable table on desktop, compact rows on mobile */}
      <section className="mt-12 sm:mt-16">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Districts', 'ജില്ലകൾ')}</h2>
            <p className="mt-1 text-sm text-ink-500">
              {t('Fourteen districts. Sort by any column.', 'പതിനാല് ജില്ലകൾ. ഏത് കോളവും അനുസരിച്ച് ക്രമീകരിക്കുക.')}
            </p>
          </div>
          <label className="relative block w-full sm:w-72">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Find a district or headquarters', 'ജില്ലയോ ആസ്ഥാനമോ കണ്ടെത്തുക')}
              className="input py-2 pl-9 text-[15px]"
              aria-label={t('Filter districts', 'ജില്ലകൾ ഫിൽട്ടർ ചെയ്യുക')}
            />
          </label>
        </div>

        {districts.error && !districts.data ? (
          <ErrorBlock error={districts.error} onRetry={districts.reload} />
        ) : districts.loading && !districts.data ? (
          <LoadingBlock />
        ) : filtered.length === 0 ? (
          <p className="mt-6 border-t border-rule pt-6 text-sm text-ink-600">
            {lang === 'ml' ? `“${query}” എന്നതിന് യോജിക്കുന്ന ജില്ലയില്ല.` : <>No district matches “{query}”.</>}
          </p>
        ) : (
          <>
            {/* Mobile sort control */}
            <div className="mt-5 flex items-center gap-2 sm:hidden">
              <span className="text-sm text-ink-600">{t('Sort', 'ക്രമം')}</span>
              <Select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as SortKey);
                  setDir(e.target.value === 'district' || e.target.value === 'next' ? 'asc' : 'desc');
                }}
                aria-label={t('Sort districts', 'ജില്ലകൾ ക്രമീകരിക്കുക')}
                className="w-44"
              >
                <option value="temples">{t('Temples', 'ക്ഷേത്രങ്ങൾ')}</option>
                <option value="churches">{t('Churches', 'പള്ളികൾ')}</option>
                <option value="district">{t('District name', 'ജില്ലയുടെ പേര്')}</option>
                <option value="next">{t('Next festival', 'അടുത്ത ഉത്സവം')}</option>
              </Select>
            </div>

            {/* Mobile rows */}
            <div className="mt-3 border-t border-rule sm:hidden">
              {filtered.map((d) => {
                const p = d.properties;
                return (
                  <Link key={p.id} to={`/districts/${p.slug}`} className="group block border-b border-rule py-4 no-underline">
                    <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">{p.name}</span>
                      {p.name_ml && <span className="font-ml text-[15px] font-medium leading-snug text-ink-700">{p.name_ml}</span>}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-600">
                      <span><span className="tnum font-medium text-ink-900">{p.counts.temples.toLocaleString('en-IN')}</span> {t('temples', 'ക്ഷേത്രങ്ങൾ')}</span>
                      <span><span className="tnum font-medium text-ink-900">{p.counts.churches.toLocaleString('en-IN')}</span> {t('churches', 'പള്ളികൾ')}</span>
                    </span>
                    <span className="mt-1.5 block text-[13px] leading-snug text-ink-600">
                      {p.next_edition
                        ? `${t('Next', 'അടുത്തത്')}: ${p.next_edition.festival_name}, ${fmtDateShort(p.next_edition.start_date, lang)}`
                        : t('No festival announced yet', 'ഉത്സവം ഇതുവരെ പ്രഖ്യാപിച്ചിട്ടില്ല')}
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="mt-6 hidden sm:block">
              <table className="w-full border-collapse">
                <caption className="sr-only">{t('Kerala districts with temple, church and festival counts', 'ക്ഷേത്ര, പള്ളി, ഉത്സവ എണ്ണങ്ങളോടുകൂടിയ കേരള ജില്ലകൾ')}</caption>
                <thead>
                  <tr className="border-b border-ink-900/30">
                    <th scope="col" aria-sort={ariaSort('district')} className="th pb-2 pr-4">
                      <button type="button" onClick={() => toggleSort('district')} className="th hover:text-ink-900">
                        {t('District', 'ജില്ല')}{sortMark('district')}
                      </button>
                    </th>
                    <th scope="col" aria-sort={ariaSort('temples')} className="th w-[100px] pb-2 pr-4 text-right">
                      <button type="button" onClick={() => toggleSort('temples')} className="th ml-auto hover:text-ink-900">
                        {t('Temples', 'ക്ഷേത്രങ്ങൾ')}{sortMark('temples')}
                      </button>
                    </th>
                    <th scope="col" aria-sort={ariaSort('churches')} className="th w-[100px] pb-2 pr-4 text-right">
                      <button type="button" onClick={() => toggleSort('churches')} className="th ml-auto hover:text-ink-900">
                        {t('Churches', 'പള്ളികൾ')}{sortMark('churches')}
                      </button>
                    </th>
                    <th scope="col" aria-sort={ariaSort('next')} className="th w-[240px] pb-2">
                      <button type="button" onClick={() => toggleSort('next')} className="th hover:text-ink-900">
                        {t('Next festival', 'അടുത്ത ഉത്സവം')}{sortMark('next')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => {
                    const p = d.properties;
                    return (
                      <tr key={p.id} className="group relative border-b border-rule transition-colors hover:bg-sunk/40">
                        <td className="py-4 pr-4 align-top">
                          <Link
                            to={`/districts/${p.slug}`}
                            className="block no-underline after:absolute after:inset-0 after:content-['']"
                          >
                            <span className="block text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                              {p.name}
                            </span>
                            {p.name_ml && <span className="mt-0.5 block font-ml text-[15px] font-medium leading-snug text-ink-700">{p.name_ml}</span>}
                            {p.headquarters && <span className="mt-0.5 block text-[13px] leading-snug text-ink-500">{p.headquarters}</span>}
                          </Link>
                        </td>
                        <td className="py-4 pr-4 align-top text-right">
                          <CountCell value={p.counts.temples} max={maxTemples} />
                        </td>
                        <td className="py-4 pr-4 align-top text-right">
                          <CountCell value={p.counts.churches} max={maxChurches} />
                        </td>
                        <td className="py-4 align-top">
                          <NextCell d={d} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
