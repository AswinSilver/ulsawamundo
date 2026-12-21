import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { publicGet } from '@/lib/api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { usePageMeta } from '@/lib/meta';
import { fmtDateShort } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { Division, SearchResults } from '@/lib/types';
import { Crumbs, EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui';

const SUGGESTIONS = ['Thrissur Pooram', 'Sabarimala', 'Attukal', 'Manarcad', 'Kalpathy', 'Ernakulam', 'Kottayam', 'St. Thomas'];

export default function SearchPage() {
  const { t, lang } = useI18n();
  usePageMeta({
    title: t('Search', 'തിരയുക'),
    description: t(
      'Search temples, churches, ulsavams, taluks and districts across Kerala by name.',
      'പേര് അനുസരിച്ച് കേരളത്തിലെ ക്ഷേത്രങ്ങൾ, പള്ളികൾ, ഉത്സവങ്ങൾ, താലൂക്കുകൾ, ജില്ലകൾ എന്നിവ തിരയുക.',
    ),
    path: '/search',
    noindex: true,
  });
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [input, setInput] = useState(initial);
  const q = useDebounced(input.trim(), 300);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (q) next.set('q', q);
    else next.delete('q');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useAsync<SearchResults | null>(() => (q.length >= 2 ? publicGet<SearchResults>('/search', { q }) : Promise.resolve(null)), [q]);
  const divisions = useAsync(() => publicGet<{ districts: Division[] }>('/geo/divisions'), []);
  const r = results.data;
  const total = r ? r.institutions.length + r.festivals.length + r.districts.length + r.taluks.length : 0;

  return (
    <div className="container-x py-8 sm:py-10">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: t('Search', 'തിരയുക') }]} />
      <div className="mt-5 max-w-[62ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
          {t('Search', 'തിരയുക')}
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-600">
          {t(
            'Find a temple or church, a festival, a taluk or a district by name. Try a place name, a festival name, or part of either.',
            'പേര് അനുസരിച്ച് ഒരു ക്ഷേത്രമോ പള്ളിയോ, ഉത്സവമോ, താലൂക്കോ ജില്ലയോ കണ്ടെത്തുക. സ്ഥലത്തിന്റെ പേരോ ഉത്സവത്തിന്റെ പേരോ അതിന്റെ ഭാഗമോ പരീക്ഷിക്കുക.',
          )}
        </p>
      </div>

      <div className="relative mt-6 max-w-[640px]">
        <SearchIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('Search e.g. Thrissur Pooram, Sabarimala, Manarcad…', 'തിരയുക, ഉദാ: തൃശ്ശൂർ പൂരം, ശബരിമല, മണർകാട്…')}
          className="input py-3 pl-10 pr-11 text-[17px]"
          aria-label={t('Search institutions, festivals, districts and taluks', 'സ്ഥാപനങ്ങൾ, ഉത്സവങ്ങൾ, ജില്ലകൾ, താലൂക്കുകൾ എന്നിവ തിരയുക')}
        />
        {input && (
          <button
            type="button"
            onClick={() => { setInput(''); inputRef.current?.focus(); }}
            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-[4px] text-ink-500 transition-colors hover:bg-sunk hover:text-ink-900"
            aria-label={t('Clear search', 'തിരയൽ മായ്ക്കുക')}
          >
            <X size={16} aria-hidden />
          </button>
        )}
      </div>

      <div className="mt-4 flex max-w-[720px] flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-sm text-ink-500">{t('Try', 'പരീക്ഷിക്കുക')}</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setInput(s)}
            className="text-sm font-medium text-ink-700 underline decoration-rule underline-offset-4 transition-colors hover:text-ink-900 hover:decoration-ink-900"
          >
            {s}
          </button>
        ))}
      </div>

      {q.length < 2 && (divisions.data?.districts?.length ?? 0) > 0 && (
        <section className="mt-10 max-w-[760px] border-t border-rule pt-6">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Browse by district', 'ജില്ല അനുസരിച്ച് കാണുക')}</h2>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
            {[...(divisions.data?.districts ?? [])]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((d) => (
                <Link key={d.id} to={`/districts/${d.slug}`} className="link-quiet">
                  {lang === 'ml' && d.name_ml ? d.name_ml : d.name}
                </Link>
              ))}
          </div>
        </section>
      )}

      <div className="mt-9 max-w-[760px]">
        {input.trim().length > 0 && q.length < 2 && (
          <p className="text-sm text-ink-500">{t('Keep typing. Search starts at two characters.', 'ടൈപ്പ് ചെയ്തുകൊണ്ടിരിക്കുക. രണ്ട് അക്ഷരങ്ങൾ മുതൽ തിരയൽ ആരംഭിക്കും.')}</p>
        )}
        {q.length >= 2 && results.loading && !r && (
          <LoadingBlock label={lang === 'ml' ? `“${q}” എന്നതിനായി തിരയുന്നു…` : `Searching for “${q}”…`} />
        )}
        {results.error && <ErrorBlock error={results.error} onRetry={results.reload} />}
        {r && q.length >= 2 && !results.loading && (
          <>
            <p className="text-sm text-ink-500">
              {lang === 'ml'
                ? total
                  ? `“${r.query}” എന്നതിന് ${total} പൊരുത്തങ്ങൾ`
                  : `“${r.query}” എന്നതിന് പൊരുത്തങ്ങളില്ല`
                : total
                  ? `${total} match${total === 1 ? '' : 'es'} for “${r.query}”`
                  : `No matches for “${r.query}”`}
            </p>
            {total === 0 && (
              <div className="mt-4 border-t border-rule">
                <EmptyState
                  title={t('Nothing found with that name', 'ആ പേരിൽ ഒന്നും കണ്ടെത്തിയില്ല')}
                  body={t(
                    'Check the spelling, try a shorter part of the name, or search by district. If an ulsavam or perunnal is missing from the atlas, you can add it.',
                    'അക്ഷരവിന്യാസം പരിശോധിക്കുക, പേരിന്റെ ചെറിയ ഭാഗം പരീക്ഷിക്കുക, അല്ലെങ്കിൽ ജില്ല അനുസരിച്ച് തിരയുക. അറ്റ്ലസിൽ ഒരു ഉത്സവമോ പെരുന്നാളോ ഇല്ലെങ്കിൽ നിങ്ങൾക്കത് ചേർക്കാം.',
                  )}
                  action={<Link to="/contribute" className="btn-primary btn-sm no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>}
                />
              </div>
            )}

            {r.districts.length + r.taluks.length > 0 && (
              <section className="mt-6">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Districts and taluks', 'ജില്ലകളും താലൂക്കുകളും')}</h2>
                <ul className="mt-2 border-t border-rule">
                  {r.districts.map((d) => (
                    <li key={`d-${d.id}`} className="border-b border-rule">
                      <Link to={`/districts/${d.slug}`} className="group flex items-baseline justify-between gap-4 py-2.5 no-underline">
                        <span className="text-[15px] font-semibold text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">{d.name}</span>
                        <span className="text-sm text-ink-500">{t('district', 'ജില്ല')}</span>
                      </Link>
                    </li>
                  ))}
                  {r.taluks.map((tk) => (
                    <li key={`t-${tk.id}`} className="border-b border-rule">
                      <Link to={`/taluks/${tk.id}`} className="group flex items-baseline justify-between gap-4 py-2.5 no-underline">
                        <span className="text-[15px] font-semibold text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">
                          {tk.name} {t('taluk', 'താലൂക്ക്')}
                        </span>
                        <span className="text-sm text-ink-500">{tk.district_name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {r.festivals.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Festivals', 'ഉത്സവങ്ങൾ')}</h2>
                <ul className="mt-2 border-t border-rule">
                  {r.festivals.map((f) => (
                    <li key={f.id} className="border-b border-rule">
                      <Link to={`/festivals/${f.slug}`} className="group block py-3 no-underline">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                          <span className="text-[17px] font-semibold text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">{f.name}</span>
                          <span className="text-sm text-ink-500">{f.category}</span>
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-600">
                          {f.institution_name}, {f.district_name}
                          {f.next_start
                            ? `, ${t('next', 'അടുത്തത്')} ${fmtDateShort(f.next_start, lang)}`
                            : `, ${t('next dates awaited', 'അടുത്ത തീയതികൾ കാത്തിരിക്കുന്നു')}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {r.institutions.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Temples and churches', 'ക്ഷേത്രങ്ങളും പള്ളികളും')}</h2>
                <ul className="mt-2 border-t border-rule">
                  {r.institutions.map((i) => (
                    <li key={i.id} className="border-b border-rule">
                      <Link to={`/institutions/${i.slug}`} className="group flex items-baseline justify-between gap-4 py-3 no-underline">
                        <span className="min-w-0">
                          <span className="block text-[17px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-rule group-hover:underline-offset-4">{i.name}</span>
                          {i.name_local && <span className="mt-0.5 block font-ml text-[15px] leading-snug text-ink-700">{i.name_local}</span>}
                          <span className="mt-0.5 block text-sm text-ink-500">
                            {i.taluk_name ? `${i.taluk_name}, ` : ''}{i.district_name}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm text-ink-500">{i.type === 'church' ? t('church', 'പള്ളി') : t('temple', 'ക്ഷേത്രം')}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-ink-500">
                  {lang === 'ml'
                    ? `ഏറ്റവും അടുത്ത ${r.institutions.length} പൊരുത്തങ്ങൾ കാണിക്കുന്നു. പട്ടിക ചുരുക്കാൻ പേര് കൂടുതൽ വ്യക്തമാക്കുക.`
                    : `Showing the closest ${r.institutions.length} matches. Refine the name to narrow the list.`}
                </p>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
