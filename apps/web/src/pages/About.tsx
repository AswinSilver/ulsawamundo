import { Link } from 'react-router-dom';
import { usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import { Crumbs } from '@/components/ui';

export default function AboutPage() {
  const { t } = useI18n();
  usePageMeta({
    title: t('About', 'കുറിച്ച്'),
    description: t(
      'How ULSAVAM KERALA builds its map of Kerala’s ulsavams and perunnals: real district boundaries, hand-checked dates, sources for every edition and no guessed entries.',
      'കേരളത്തിലെ ഉത്സവങ്ങളുടെയും പെരുന്നാളുകളുടെയും മാപ്പ് ULSAVAM KERALA എങ്ങനെ നിർമ്മിക്കുന്നു: യഥാർത്ഥ ജില്ലാ അതിർത്തികൾ, കൈകൊണ്ട് പരിശോധിച്ച തീയതികൾ, ഓരോ പതിപ്പിനും സ്രോതസ്സ്, ഊഹാപോഹങ്ങളില്ല.',
    ),
    path: '/about',
  });
  const never = [
    {
      title: t('Guess a date', 'തീയതി ഊഹിക്കുക'),
      body: t(
        'If this year has not been announced or verified, we say so. Dates are never copied forward from last year.',
        'ഈ വർഷത്തേത് പ്രഖ്യാപിച്ചിട്ടില്ലെങ്കിലോ സ്ഥിരീകരിച്ചിട്ടില്ലെങ്കിലോ അങ്ങനെ തന്നെ പറയും. തീയതികൾ കഴിഞ്ഞ വർഷത്തിൽ നിന്ന് ഒരിക്കലും പകർത്തില്ല.',
      ),
    },
    {
      title: t('Invent a place', 'സ്ഥലം കെട്ടിച്ചമയ്ക്കുക'),
      body: t(
        'Every pin is a stored coordinate inside a real district boundary. Nothing is placed by approximation.',
        'ഓരോ പിന്നും യഥാർത്ഥ ജില്ലാ അതിർത്തിക്കുള്ളിലെ സൂക്ഷിച്ചിട്ടുള്ള കോർഡിനേറ്റാണ്. ഏകദേശ അനുമാനത്തിലല്ല ഒന്നും ചേർക്കുന്നത്.',
      ),
    },
    {
      title: t('Auto-publish', 'സ്വയം പ്രസിദ്ധീകരിക്കുക'),
      body: t(
        'Every community contribution is held for manual review. Nothing goes live without a moderator.',
        'എല്ലാ സമൂഹ സംഭാവനകളും കൈകൊണ്ടുള്ള പരിശോധനയ്ക്കായി തടഞ്ഞുവയ്ക്കുന്നു. മോഡറേറ്ററില്ലാതെ ഒന്നും പ്രസിദ്ധീകരിക്കുന്നില്ല.',
      ),
    },
    {
      title: t('Hide our sources', 'സ്രോതസ്സുകൾ മറയ്ക്കുക'),
      body: t(
        'Editions record where their dates came from. Place records say whether they came from OpenStreetMap, Wikidata or the community.',
        'തീയതികൾ എവിടെ നിന്നാണെന്ന് ഓരോ പതിപ്പിലും രേഖപ്പെടുത്തുന്നു. സ്ഥലവിവരങ്ങൾ OpenStreetMap-ൽ നിന്നോ Wikidata-യിൽ നിന്നോ സമൂഹത്തിൽ നിന്നോ എന്ന് വ്യക്തമാക്കുന്നു.',
      ),
    },
  ];
  const data = [
    {
      title: t('Places', 'സ്ഥലങ്ങൾ'),
      body: t(
        'Temples and churches are compiled from OpenStreetMap places of worship and enriched with Wikidata entries. Each one is placed in its district and taluk by testing its coordinates against Census of India boundaries in PostGIS, not by guesswork.',
        'ക്ഷേത്രങ്ങളും പള്ളികളും OpenStreetMap-ലെ ആരാധനാലയങ്ങളിൽ നിന്ന് ശേഖരിച്ച് Wikidata വിവരങ്ങളാൽ സമ്പന്നമാക്കിയതാണ്. ഊഹത്തിലല്ല, PostGIS-ൽ സെൻസസ് ഓഫ് ഇന്ത്യ അതിർത്തികളുമായി കോർഡിനേറ്റുകൾ പരിശോധിച്ചാണ് ഓരോന്നിനെയും അതിന്റെ ജില്ലയിലും താലൂക്കിലും ഉൾപ്പെടുത്തുന്നത്.',
      ),
    },
    {
      title: t('Geography', 'ഭൂമിശാസ്ത്രം'),
      body: t(
        'All 14 district and 61 taluk boundaries are real census geometries stored with PostGIS. The home page extrudes those same polygons into the 3D map.',
        '14 ജില്ലകളുടെയും 61 താലൂക്കുകളുടെയും അതിർത്തികൾ PostGIS-ൽ സൂക്ഷിച്ചിരിക്കുന്ന യഥാർത്ഥ സെൻസസ് ജ്യാമിതികളാണ്. അതേ ബഹുഭുജങ്ങളെ തന്നെയാണ് ഹോം പേജ് 3D മാപ്പാക്കി ഉയർത്തുന്നത്.',
      ),
    },
    {
      title: t('Ulsavams and editions', 'ഉത്സവങ്ങളും പതിപ്പുകളും'),
      body: t(
        'Community members add the ulsavam or perunnal with a date, place and pin. A moderator checks it before publishing. Each edition carries the year, start and end dates, and where the date was confirmed.',
        'സമൂഹാംഗങ്ങൾ തീയതി, സ്ഥലം, പിൻ എന്നിവയോടെ ഉത്സവമോ പെരുന്നാളോ ചേർക്കുന്നു. പ്രസിദ്ധീകരിക്കുന്നതിന് മുൻപ് മോഡറേറ്റർ പരിശോധിക്കുന്നു. ഓരോ പതിപ്പിലും വർഷവും തുടക്ക-അവസാന തീയതികളും തീയതി സ്ഥിരീകരിച്ച സ്രോതസ്സും ഉണ്ടാകും.',
      ),
    },
  ];
  const hierarchy: [string, string][] = [
    [t('Kerala', 'കേരളം'), t('The state', 'സംസ്ഥാനം')],
    [t('14 districts', '14 ജില്ലകൾ'), t('Real census boundaries', 'യഥാർത്ഥ സെൻസസ് അതിർത്തികൾ')],
    [t('61 taluks', '61 താലൂക്കുകൾ'), t('Sub-district divisions', 'ഉപജില്ലാ വിഭാഗങ്ങൾ')],
    [t('Temples and churches', 'ക്ഷേത്രങ്ങളും പള്ളികളും'), t('Real coordinates', 'യഥാർത്ഥ കോർഡിനേറ്റുകൾ')],
    [t('Ulsavams', 'ഉത്സവങ്ങൾ'), t('Many per place', 'ഓരോ സ്ഥലത്തും പലത്')],
    [t('Editions', 'പതിപ്പുകൾ'), t('One per year, with sources', 'വർഷത്തിൽ ഒന്ന്, സ്രോതസ്സുകളോടെ')],
  ];

  return (
    <div className="container-x py-8 sm:py-12">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: t('About', 'കുറിച്ച്') }]} />
      <div className="mt-5 max-w-[65ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
          {t('A community map of Kerala’s festival year.', 'കേരളത്തിന്റെ ഉത്സവവർഷത്തിന്റെ സമൂഹ മാപ്പ്.')}
        </h1>
        <p className="mt-4 text-[17px] leading-[1.7] text-ink-700">
          {t(
            'ULSAVAM KERALA starts with a 3D district map. Open a district, see its taluks and the ulsavams and perunnals people have added there. Dates are kept year by year, so an unannounced festival stays empty instead of borrowing last year’s date.',
            'ULSAVAM KERALA ആരംഭിക്കുന്നത് ഒരു 3D ജില്ലാ മാപ്പിലാണ്. ഒരു ജില്ല തുറന്ന് അതിലെ താലൂക്കുകളും ആളുകൾ ചേർത്ത ഉത്സവങ്ങളും പെരുന്നാളുകളും കാണുക. തീയതികൾ വർഷം തോറും വെവ്വേറെ സൂക്ഷിക്കുന്നു, അതിനാൽ പ്രഖ്യാപിക്കാത്ത ഉത്സവം കഴിഞ്ഞ വർഷത്തെ തീയതി കടമെടുക്കാതെ ഒഴിഞ്ഞുതന്നെ നിൽക്കും.',
          )}
        </p>
      </div>

      <div className="mt-10 max-w-[65ch] space-y-12">
        <section>
          <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Why this exists', 'ഇത് എന്തിന്')}</h2>
          <div className="mt-3 space-y-4 text-[17px] leading-[1.7] text-ink-700">
            <p>
              {t(
                'Kerala celebrates constantly. Almost every village has a temple ulsavam or a church perunnal, and the bigger poorams, ratholsavams and feasts draw people from across the state. Yet the information is scattered across posters, WhatsApp forwards, parish bulletins and news reports, and the dates move every year.',
                'കേരളം നിരന്തരം ആഘോഷിക്കുന്നു. ഏതാണ്ട് എല്ലാ ഗ്രാമത്തിലും ഒരു ക്ഷേത്രോത്സവമോ പള്ളിപ്പെരുന്നാളോ ഉണ്ട്; വലിയ പൂരങ്ങളും രഥോത്സവങ്ങളും തിരുനാളുകളും സംസ്ഥാനത്തിന്റെ വിവിധ ഭാഗങ്ങളിൽ നിന്ന് ആളുകളെ ആകർഷിക്കുന്നു. എന്നാൽ വിവരങ്ങൾ പോസ്റ്ററുകളിലും വാട്സാപ്പ് ഫോർവേഡുകളിലും ഇടവക ബുള്ളറ്റിനുകളിലും വാർത്തകളിലും ചിതറിക്കിടക്കുന്നു; തീയതികളാകട്ടെ എല്ലാ വർഷവും മാറുന്നു.',
              )}
            </p>
            <p>
              {t('The map keeps one structure:', 'മാപ്പ് ഒരൊറ്റ ഘടന പാലിക്കുന്നു:')}{' '}
              <strong className="font-semibold text-ink-900">
                {t('Kerala → district → taluk → temple or church → ulsavam → edition', 'കേരളം → ജില്ല → താലൂക്ക് → ക്ഷേത്രം അല്ലെങ്കിൽ പള്ളി → ഉത്സവം → പതിപ്പ്')}
              </strong>.{' '}
              {t('Each edition is one year, with its own dates and its own source.', 'ഓരോ പതിപ്പും ഒരു വർഷമാണ്, അതിന്റേതായ തീയതികളും സ്രോതസ്സും സഹിതം.')}
            </p>
          </div>
        </section>

        <section>
          <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('What we will never do', 'ഞങ്ങൾ ഒരിക്കലും ചെയ്യാത്തത്')}</h2>
          <dl className="mt-4 border-t border-ink-900/25">
            {never.map((x) => (
              <div key={x.title} className="border-b border-rule py-4">
                <dt className="text-[17px] font-semibold text-ink-900">{x.title}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-ink-600">{x.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('How the data is built', 'ഡാറ്റ എങ്ങനെ നിർമ്മിക്കുന്നു')}</h2>
          <div className="mt-4 border-t border-ink-900/25">
            {data.map((x) => (
              <div key={x.title} className="border-b border-rule py-4">
                <h3 className="text-[17px] font-semibold text-ink-900">{x.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-600">{x.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('The hierarchy', 'ഘടന')}</h2>
          <ol className="mt-4 border-t border-ink-900/25">
            {hierarchy.map(([a, b], i) => (
              <li key={a} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-b border-rule py-3">
                <span className="tnum text-sm font-medium text-ink-500">{i + 1}</span>
                <span>
                  <span className="block text-[15px] font-semibold text-ink-900">{a}</span>
                  <span className="block text-sm text-ink-500">{b}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-rule pt-8">
          <h2 className="font-display text-[28px] font-semibold leading-tight text-ink-900">{t('Take part', 'പങ്കാളിയാകുക')}</h2>
          <p className="mt-3 text-[17px] leading-[1.7] text-ink-700">
            {t(
              'The map is only as good as the people who add to it. No account is needed. Approved entries appear on the map and its pages.',
              'ഇതിലേക്ക് ചേർക്കുന്ന ആളുകളുടെ ഗുണമേയാണ് മാപ്പിന്റെയും മികവ്. അക്കൗണ്ട് ആവശ്യമില്ല. അംഗീകരിക്കപ്പെട്ടവ മാപ്പിലും പേജുകളിലും പ്രത്യക്ഷപ്പെടും.',
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link to="/contribute" className="btn-primary no-underline">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
          </div>
        </section>

        <section className="border-t border-rule pt-8">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Credits and licences', 'ക്രെഡിറ്റുകളും ലൈസൻസുകളും')}</h2>
          <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-600">
            <p>
              {t(
                'Map boundaries: Census of India. Place records: © OpenStreetMap contributors (ODbL) and Wikidata (CC0). Festival photographs are used under their own licences, shown beside each photo.',
                'മാപ്പ് അതിർത്തികൾ: സെൻസസ് ഓഫ് ഇന്ത്യ. സ്ഥലവിവരങ്ങൾ: © OpenStreetMap സംഭാവകർ (ODbL), Wikidata (CC0). ഉത്സവ ഫോട്ടോകൾ അവയുടെ സ്വന്തം ലൈസൻസുകളിൽ, ഓരോ ഫോട്ടോയ്ക്കരികിലും രേഖപ്പെടുത്തിയിരിക്കുന്നു.',
              )}
            </p>
            <p>
              {t(
                'Basemap tiles on detail pages: © OpenStreetMap contributors. Every pin is a stored coordinate, not a live geocode.',
                'വിശദാംശ പേജുകളിലെ ബേസ്മാപ്പ് ടൈലുകൾ: © OpenStreetMap സംഭാവകർ. ഓരോ പിന്നും സൂക്ഷിച്ചിട്ടുള്ള കോർഡിനേറ്റാണ്, തത്സമയ ജിയോകോഡല്ല.',
              )}
            </p>
          </div>
        </section>

        <section className="border-t border-rule pt-8">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('Moderation and privacy', 'മോഡറേഷനും സ്വകാര്യതയും')}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            {t(
              'Contributions store your name and contact only for moderator follow-up; contact details are never shown publicly. Photos sent with a festival contribution are re-encoded without hidden metadata, published only after review, and shown on festival pages only.',
              'സംഭാവനകളിൽ നിങ്ങളുടെ പേരും ബന്ധപ്പെടാനുള്ള വിവരവും സൂക്ഷിക്കുന്നത് മോഡറേറ്ററുടെ അന്വേഷണത്തിന് മാത്രമാണ്; ബന്ധപ്പെടാനുള്ള വിവരങ്ങൾ ഒരിക്കലും പരസ്യമായി കാണിക്കില്ല. ഉത്സവ സംഭാവനയ്ക്കൊപ്പം അയയ്ക്കുന്ന ഫോട്ടോകൾ മറഞ്ഞ മെറ്റാഡാറ്റ ഒഴിവാക്കി വീണ്ടും എൻകോഡ് ചെയ്ത ശേഷം, പരിശോധനയ്ക്ക് ശേഷം ഉത്സവ പേജുകളിൽ മാത്രം പ്രസിദ്ധീകരിക്കുന്നു.',
            )}
          </p>
        </section>

        <section className="border-t border-rule pt-8">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink-900">{t('For the record', 'രേഖയ്ക്കായി')}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
            {t(
              'ULSAVAM KERALA is an independent, non-commercial community reference. Festival dates can change at short notice, so confirm locally with the temple or parish committee before travelling.',
              'ULSAVAM KERALA ഒരു സ്വതന്ത്ര, വാണിജ്യേതര സമൂഹ റഫറൻസാണ്. ഉത്സവ തീയതികൾ അപ്രതീക്ഷിതമായി മാറാം, അതിനാൽ യാത്രയ്ക്ക് മുൻപ് ക്ഷേത്രത്തിലോ ഇടവക കമ്മിറ്റിയിലോ നേരിട്ട് സ്ഥിരീകരിക്കുക.',
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
