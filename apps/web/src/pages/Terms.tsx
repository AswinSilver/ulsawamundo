import { Link } from 'react-router-dom';
import { breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import { Crumbs } from '@/components/ui';

const UPDATED_ISO = '2026-12-21';

function Code({ children }: { children: string }) {
  return <code className="rounded-[3px] border border-rule bg-sunk px-1.5 py-0.5 font-sans text-[13px] font-medium text-ink-800">{children}</code>;
}

export default function TermsPage() {
  const { t } = useI18n();
  const title = t('Terms of use', 'ഉപയോഗ നിബന്ധനകൾ');
  const description = t(
    'Rules for using ULSAVAM KERALA and contributing ulsavam and perunnal dates: accuracy, moderation, photo rights and the limits of a community reference.',
    'ULSAVAM KERALA ഉപയോഗിക്കുന്നതിനും ഉത്സവ-പെരുന്നാൾ തീയതികൾ സംഭാവന ചെയ്യുന്നതിനുമുള്ള നിയമങ്ങൾ: കൃത്യത, മോഡറേഷൻ, ഫോട്ടോ അവകാശങ്ങൾ, സമൂഹ റഫറൻസിന്റെ പരിധികൾ.',
  );
  const origin = window.location.origin;

  usePageMeta({
    title,
    description,
    path: '/terms',
    jsonLd: {
      '@graph': [
        {
          '@type': 'WebPage',
          name: `${title} | ULSAVAM KERALA`,
          description,
          url: `${origin}/terms`,
          dateModified: UPDATED_ISO,
          inLanguage: ['en-IN', 'ml-IN'],
          isPartOf: { '@type': 'WebSite', name: 'ULSAVAM KERALA', url: `${origin}/` },
        },
        breadcrumbJsonLd(origin, [
          { name: 'ULSAVAM KERALA', path: '/' },
          { name: title, path: '/terms' },
        ]),
      ],
    },
  });

  const sections = [
    {
      n: '1',
      title: t('Using the site', 'സൈറ്റ് ഉപയോഗിക്കുന്നത്'),
      body: (
        <>
          <p>
            {t(
              'ULSAVAM KERALA is a free community reference to ulsavams, poorams, velas and perunnals at temples and churches in Kerala, organised by district, taluk and place. By browsing the site or sending a contribution, you accept these terms and the ',
              'കേരളത്തിലെ ക്ഷേത്രങ്ങളിലും പള്ളികളിലും നടക്കുന്ന ഉത്സവങ്ങൾ, പൂരങ്ങൾ, വേലകൾ, പെരുന്നാളുകൾ എന്നിവ ജില്ല, താലൂക്ക്, സ്ഥലം അനുസരിച്ച് ക്രമീകരിച്ച ഒരു സൗജന്യ സമൂഹ റഫറൻസാണ് ULSAVAM KERALA. സൈറ്റ് കാണുന്നതിലൂടെയോ സംഭാവന അയയ്ക്കുന്നതിലൂടെയോ നിങ്ങൾ ഈ നിബന്ധനകളും ',
            )}
            <Link to="/privacy" className="link-quiet">
              {t('privacy notice', 'സ്വകാര്യതാ നോട്ടീസും')}
            </Link>
            {t(' accept.', ' അംഗീകരിക്കുന്നു.')}
          </p>
          <p>
            {t(
              'You may read, link to and share the pages for personal and non-commercial use. Automated access is welcome at a modest rate that does not burden the service.',
              'വ്യക്തിപരവും വാണിജ്യേതരവുമായ ഉപയോഗത്തിന് പേജുകൾ വായിക്കാനും ലിങ്ക് ചെയ്യാനും പങ്കിടാനും കഴിയും. സേവനത്തിന് ഭാരമാകാത്ത മിതമായ നിരക്കിൽ ഓട്ടോമേറ്റഡ് ആക്സസിന് സ്വാഗതമാണ്.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '2',
      title: t('Community contributions', 'സമൂഹ സംഭാവനകൾ'),
      body: (
        <ul className="space-y-3.5">
          <li>
            {t(
              'Every contribution is read by a moderator before it appears. Sending an entry does not guarantee publication: a moderator may edit, merge, move or reject it, and may use the place, district or coordinates you supplied to correct the record.',
              'പ്രത്യക്ഷപ്പെടുന്നതിന് മുൻപ് ഓരോ സംഭാവനയും മോഡറേറ്റർ വായിച്ച് പരിശോധിക്കുന്നു. എൻട്രി അയച്ചാൽ പ്രസിദ്ധീകരണം ഉറപ്പാക്കുന്നില്ല: മോഡറേറ്റർ അത് തിരുത്തുകയോ ലയിപ്പിക്കുകയോ മാറ്റുകയോ നിരസിക്കുകയോ ചെയ്യാം; നിങ്ങൾ നൽകിയ സ്ഥലം, ജില്ല, കോർഡിനേറ്റുകൾ എന്നിവ രേഖ തിരുത്താൻ ഉപയോഗിക്കാം.',
            )}
          </li>
          <li>
            {t(
              'Send real information for the specific year. Never copy an earlier year’s dates forward; if this year’s dates are not announced, leave them unstated. Do not invent places, dates, sources or photos, and do not submit someone else’s contact details.',
              'നിർദ്ദിഷ്ട വർഷത്തേക്കുള്ള യഥാർത്ഥ വിവരങ്ങൾ മാത്രം അയയ്ക്കുക. മുൻവർഷത്തെ തീയതികൾ ഒരിക്കലും പകർത്തരുത്; ഈ വർഷത്തെ തീയതികൾ പ്രഖ്യാപിച്ചിട്ടില്ലെങ്കിൽ അവ ഒഴിവാക്കുക. സ്ഥലങ്ങളോ തീയതികളോ സ്രോതസ്സുകളോ ഫോട്ടോകളോ സങ്കൽപ്പിച്ചുണ്ടാക്കരുത്, മറ്റൊരാളുടെ ബന്ധപ്പെടാനുള്ള വിവരങ്ങൾ അയയ്ക്കരുത്.',
            )}
          </li>
          <li>
            {t(
              'Found a mistake on an existing page? The same form is used for corrections: add the correct ulsavam with a note explaining what is wrong, and a moderator will merge it.',
              'നിലവിലുള്ള ഒരു പേജിൽ തെറ്റ് കണ്ടോ? തിരുത്തലുകൾക്കും ഇതേ ഫോം തന്നെ: ശരിയായ ഉത്സവവും എന്താണ് തെറ്റെന്ന കുറിപ്പും ചേർത്ത് അയയ്ക്കുക; മോഡറേറ്റർ അത് ലയിപ്പിക്കും.',
            )}
          </li>
        </ul>
      ),
    },
    {
      n: '3',
      title: t('Accuracy and travel', 'കൃത്യതയും യാത്രയും'),
      body: (
        <>
          <p>
            {t(
              'Festival dates and programmes change at short notice, and an unannounced year stays empty on purpose. We do not guarantee that the site is complete, current or free of errors. Confirm dates locally with the temple, church or organising committee before you travel or make plans.',
              'ഉത്സവ തീയതികളും പരിപാടികളും അപ്രതീക്ഷിതമായി മാറാം; പ്രഖ്യാപിക്കാത്ത വർഷം ബോധപൂർവം ഒഴിഞ്ഞുതന്നെ നിൽക്കും. സൈറ്റ് പൂർണ്ണവും കാലികവും തെറ്റുകളില്ലാത്തതുമാണെന്ന് ഞങ്ങൾ ഉറപ്പുനൽകുന്നില്ല. യാത്രയ്ക്കോ പദ്ധതികൾക്കോ മുൻപ് ക്ഷേത്രത്തിലോ പള്ളിയിലോ സംഘാടക സമിതിയിലോ നേരിട്ട് സ്ഥിരീകരിക്കുക.',
            )}
          </p>
          <p>
            {t(
              'Maps, coordinates and directions are aids only. Always follow local signs, temple or church rules and road conditions.',
              'മാപ്പുകളും കോർഡിനേറ്റുകളും ദിശകളും സഹായികൾ മാത്രമാണ്. എപ്പോഴും നാട്ടിലെ അടയാളങ്ങളും ക്ഷേത്ര-പള്ളി നിയമങ്ങളും റോഡ് സാഹചര്യങ്ങളും പാലിക്കുക.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '4',
      title: t('Photos and other content you send', 'നിങ്ങൾ അയയ്ക്കുന്ന ഫോട്ടോകളും മറ്റ് ഉള്ളടക്കവും'),
      body: (
        <>
          <p>
            {t(
              'You keep ownership of your photos. By sending a photo with a festival contribution you grant ULSAVAM KERALA a non-exclusive, worldwide, royalty-free licence to host, resize, crop, re-encode and display it on this site on the festival page it documents. Photos are published on festival pages only; temple and church pages do not show photos.',
              'ഫോട്ടോകളുടെ ഉടമസ്ഥാവകാശം നിങ്ങൾക്ക് തന്നെ നിലനിൽക്കും. ഉത്സവ സംഭാവനയ്ക്കൊപ്പം ഫോട്ടോ അയയ്ക്കുന്നതിലൂടെ, അത് രേഖപ്പെടുത്തുന്ന ഉത്സവത്തിന്റെ പേജിൽ ഈ സൈറ്റിൽ സൂക്ഷിക്കാനും വലുപ്പം മാറ്റാനും ക്രോപ്പ് ചെയ്യാനും വീണ്ടും എൻകോഡ് ചെയ്യാനും പ്രദർശിപ്പിക്കാനും ആവശ്യമായ, ആഗോളവ്യാപകമായ, റോയൽറ്റി ഇല്ലാത്ത, എല്ലാവർക്കുമുള്ളതല്ലാത്ത ലൈസൻസ് ULSAVAM KERALA-യ്ക്ക് നൽകുന്നു. ഫോട്ടോകൾ ഉത്സവ പേജുകളിൽ മാത്രം പ്രസിദ്ധീകരിക്കുന്നു; ക്ഷേത്ര-പള്ളി പേജുകളിൽ ഫോട്ടോ കാണിക്കുന്നില്ല.',
            )}
          </p>
          <p>
            {t(
              'Send only photos you took or have permission to share, including permission from any person recognisable in the photo where it is needed. Do not send someone else’s work as your own. Attribution is shown beside every photo; missing or disputed credits can be corrected or the photo removed.',
              'നിങ്ങൾ എടുത്തതോ പങ്കിടാൻ അനുമതിയുള്ളതോ ആയ ഫോട്ടോകൾ മാത്രം അയയ്ക്കുക; ഫോട്ടോയിൽ തിരിച്ചറിയാവുന്ന വ്യക്തികളുടെ അനുമതി ആവശ്യമായിടത്ത് അതും ഉൾപ്പെടുന്നു. മറ്റൊരാളുടെ സൃഷ്ടി സ്വന്തം പേരിൽ അയയ്ക്കരുത്. ഓരോ ഫോട്ടോയ്ക്കരികിലും കടപ്പാട് കാണിക്കുന്നു; വിട്ടുപോയതോ തർക്കത്തിലുള്ളതോ ആയ ക്രെഡിറ്റുകൾ തിരുത്തുകയോ ഫോട്ടോ നീക്കുകയോ ചെയ്യും.',
            )}
          </p>
          <p>
            {t(
              'Uploaded files are stripped of hidden metadata as described in the ',
              'അപ്‌ലോഡ് ചെയ്ത ഫയലുകളിൽ നിന്ന് മറഞ്ഞ മെറ്റാഡാറ്റ ഒഴിവാക്കുന്നു; വിശദാംശങ്ങൾ ',
            )}
            <Link to="/privacy" className="link-quiet">
              {t('privacy notice', 'സ്വകാര്യതാ നോട്ടീസിൽ')}
            </Link>
            {t('.', ' കാണുക.')}
          </p>
        </>
      ),
    },
    {
      n: '5',
      title: t('Acceptable use', 'സ്വീകാര്യമായ ഉപയോഗം'),
      body: (
        <ul className="space-y-3.5">
          <li>
            {t(
              'Do not submit spam, abusive or misleading content, malware, or links to unrelated promotions.',
              'സ്പാം, അപമാനകരമായതോ തെറ്റിദ്ധരിപ്പിക്കുന്നതോ ആയ ഉള്ളടക്കം, മാൽവെയർ, അസംബന്ധമായ പ്രചാരണ ലിങ്കുകൾ എന്നിവ അയയ്ക്കരുത്.',
            )}
          </li>
          <li>
            {t('Do not try to reach the private moderation area at ', 'സ്വകാര്യ മോഡറേഷൻ മേഖലയായ ')}
            <Code>/admin</Code>
            {t(' or ', ' അല്ലെങ്കിൽ ')}
            <Code>/api/admin</Code>
            {t(
              ' without the owner’s authorisation, probe the service for weaknesses, or bypass rate limits.',
              ' എന്നിവ ഉടമയുടെ അനുമതിയില്ലാതെ ഉപയോഗിക്കാൻ ശ്രമിക്കരുത്; സേവനത്തിന്റെ ദൗർബല്യങ്ങൾ പരിശോധിക്കരുത്, നിരക്ക് നിയന്ത്രണം മറികടക്കരുത്.',
            )}
          </li>
          <li>
            {t(
              'Do not use the site’s name or layout in a way that suggests endorsement of another service.',
              'മറ്റൊരു സേവനത്തിന്റെ പിന്തുണയാണെന്ന് തോന്നിപ്പിക്കുന്ന രീതിയിൽ ഈ സൈറ്റിന്റെ പേരോ രൂപകല്പനയോ ഉപയോഗിക്കരുത്.',
            )}
          </li>
        </ul>
      ),
    },
    {
      n: '6',
      title: t('Data, licences and names', 'ഡാറ്റ, ലൈസൻസുകൾ, പേരുകൾ'),
      body: (
        <>
          <p>
            {t(
              'District and taluk boundaries come from Census of India. Place records derive from © OpenStreetMap contributors (ODbL) and Wikidata (CC0). Basemap tiles are © OpenStreetMap contributors. Each photo keeps its own licence credit. Those licences and credits apply to the underlying data.',
              'ജില്ല, താലൂക്ക് അതിർത്തികൾ സെൻസസ് ഓഫ് ഇന്ത്യയിൽ നിന്നുള്ളതാണ്. സ്ഥലവിവരങ്ങൾ © OpenStreetMap സംഭാവകർ (ODbL), Wikidata (CC0) എന്നിവയിൽ നിന്നു രൂപപ്പെടുന്നു. ബേസ്മാപ്പ് ടൈലുകൾ © OpenStreetMap സംഭാവകരുടേതാണ്. ഓരോ ഫോട്ടോയ്ക്കും അതിന്റേതായ ലൈസൻസ് ക്രെഡിറ്റ് ഉണ്ട്. ആ ലൈസൻസുകളും ക്രെഡിറ്റുകളും അതത് ഡാറ്റയ്ക്ക് ബാധകമാണ്.',
            )}
          </p>
          <p>
            {t(
              'Temple, church and festival names are used descriptively to identify their subjects. Other names and marks belong to their owners.',
              'ക്ഷേത്രങ്ങളുടെയും പള്ളികളുടെയും ഉത്സവങ്ങളുടെയും പേരുകൾ അവയെ തിരിച്ചറിയാൻ വിവരണാത്മകമായി ഉപയോഗിക്കുന്നു. മറ്റ് പേരുകളും ചിഹ്നങ്ങളും അവയുടെ ഉടമകളുടേതാണ്.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '7',
      title: t('Availability and liability', 'ലഭ്യതയും ബാധ്യതയും'),
      body: (
        <>
          <p>
            {t(
              'The site is provided as is and as available. Content may be added, changed or removed at any time, and access may be interrupted or discontinued without notice.',
              'ഈ സൈറ്റ് ഉള്ളതുപോലെയും ലഭ്യമായപ്പോഴും നൽകുന്നു. ഉള്ളടക്കം എപ്പോൾ വേണമെങ്കിലും ചേർക്കാനോ മാറ്റാനോ നീക്കാനോ കഴിയും; മുൻവിവരമില്ലാതെ ആക്സസ് തടസ്സപ്പെടുകയോ നിർത്തലാക്കുകയോ ചെയ്യാം.',
            )}
          </p>
          <p>
            {t(
              'This is a volunteer community reference, not an official announcement. To the fullest extent allowed by law, ULSAVAM KERALA is not liable for indirect or consequential loss, or for decisions taken in reliance on dates, maps or other content on the site. Nothing in these terms limits liability that cannot be limited by law.',
              'ഇത് ഒരു സന്നദ്ധ സമൂഹ റഫറൻസാണ്, ഔദ്യോഗിക പ്രഖ്യാപനമല്ല. നിയമം അനുവദിക്കുന്ന പരമാവധി പരിധിവരെ, സൈറ്റിലെ തീയതികളെയോ മാപ്പുകളെയോ മറ്റ് ഉള്ളടക്കത്തെയോ ആശ്രയിച്ചുള്ള തീരുമാനങ്ങൾക്കോ പരോക്ഷമായതോ തുടർച്ചയായതോ ആയ നഷ്ടങ്ങൾക്കോ ULSAVAM KERALA ബാധ്യസ്ഥമല്ല. നിയമപ്രകാരം പരിമിതപ്പെടുത്താൻ കഴിയാത്ത ബാധ്യതകളെ ഈ നിബന്ധനകളൊന്നും പരിമിതപ്പെടുത്തുന്നില്ല.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '8',
      title: t('Changes to these terms', 'ഈ നിബന്ധനകളിലെ മാറ്റങ്ങൾ'),
      body: (
        <p>
          {t(
            'Revised terms take effect when posted on this page, with the date above updated. Continuing to use the site after a change means you accept the revised terms. Questions and correction requests can be sent through the ',
            'പുതുക്കിയ നിബന്ധനകൾ ഈ പേജിൽ പ്രസിദ്ധീകരിക്കുന്നതോടെ പ്രാബല്യത്തിൽ വരും; മുകളിലെ തീയതിയും പുതുക്കുന്നു. മാറ്റത്തിന് ശേഷവും സൈറ്റ് ഉപയോഗിക്കുന്നത് പുതുക്കിയ നിബന്ധനകൾ അംഗീകരിക്കുന്നതായി കണക്കാക്കും. ചോദ്യങ്ങളും തിരുത്തൽ അഭ്യർത്ഥനകളും ',
          )}
          <Link to="/contribute" className="link-quiet">
            {t('contribution form', 'സംഭാവന ഫോമിലൂടെ')}
          </Link>
          {t('.', ' അയയ്ക്കാം.')}
        </p>
      ),
    },
  ];

  const shortVersion = [
    t('Dates are kept per year and never copied forward', 'തീയതികൾ വർഷം തോറും; കഴിഞ്ഞ വർഷത്തിൽ നിന്ന് പകർത്തില്ല'),
    t('A moderator reviews every contribution', 'ഓരോ സംഭാവനയും മോഡറേറ്റർ പരിശോധിക്കുന്നു'),
    t('Photos must be yours or shared with permission', 'ഫോട്ടോകൾ നിങ്ങളുടേതോ അനുമതിയുള്ളവയോ ആയിരിക്കണം'),
    t('Confirm dates locally before travelling', 'യാത്രയ്ക്ക് മുൻപ് തീയതികൾ നാട്ടിൽ സ്ഥിരീകരിക്കുക'),
    t('Corrections and removals go through the form', 'തിരുത്തലുകളും നീക്കലുകളും ഫോമിലൂടെ'),
  ];

  return (
    <div className="container-x py-8 sm:py-12">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: title }]} />
      <div className="mt-5 max-w-[65ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">{title}</h1>
        <p className="mt-4 text-[17px] leading-[1.7] text-ink-700">
          {t(
            'ULSAVAM KERALA is an independent, non-commercial community reference. By browsing the site or sending a contribution, you accept these terms and the privacy notice.',
            'ULSAVAM KERALA ഒരു സ്വതന്ത്ര, വാണിജ്യേതര സമൂഹ റഫറൻസാണ്. സൈറ്റ് കാണുന്നതിലൂടെയോ സംഭാവന അയയ്ക്കുന്നതിലൂടെയോ നിങ്ങൾ ഈ നിബന്ധനകളും സ്വകാര്യതാ നോട്ടീസും അംഗീകരിക്കുന്നു.',
          )}
        </p>
        <p className="tnum mt-4 text-sm text-ink-500">{t('Last updated: 21 December 2026', 'അവസാനം പുതുക്കിയത്: 2026 ഡിസംബർ 21')}</p>
      </div>

      <div className="mt-10 max-w-[65ch]">
        <h2 className="font-display text-[24px] font-semibold leading-tight text-ink-900 sm:text-[28px]">{t('The short version', 'ചുരുക്കത്തിൽ')}</h2>
        <ul className="mt-4 border-t border-ink-900/25">
          {shortVersion.map((line) => (
            <li key={line} className="border-b border-rule py-2.5 text-[15px] leading-relaxed text-ink-700">
              {line}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-12 max-w-[65ch]">
        {sections.map((s) => (
          <section key={s.n} className="border-t border-rule py-7 first:border-t-0 first:pt-0">
            <h2 className="flex items-baseline gap-3 font-display text-[24px] font-semibold leading-tight text-ink-900 sm:text-[28px]">
              <span className="tnum text-[15px] font-medium text-ink-500">{s.n}</span>
              <span>{s.title}</span>
            </h2>
            <div className="mt-3 space-y-3.5 text-[17px] leading-[1.7] text-ink-700">{s.body}</div>
          </section>
        ))}
      </div>

      <nav className="mt-10 max-w-[65ch] border-t border-rule pt-5 text-[15px]" aria-label={t('Related pages', 'ബന്ധപ്പെട്ട പേജുകൾ')}>
        <p className="font-semibold text-ink-900">{t('Related', 'ബന്ധപ്പെട്ടവ')}</p>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/privacy" className="link-quiet">{t('Privacy notice', 'സ്വകാര്യതാ നോട്ടീസ്')}</Link>
          <Link to="/about" className="link-quiet">{t('How the project works', 'പ്രോജക്ട് എങ്ങനെ പ്രവർത്തിക്കുന്നു')}</Link>
          <Link to="/contribute" className="link-quiet">{t('Add a festival', 'ഉത്സവം ചേർക്കുക')}</Link>
        </div>
      </nav>
    </div>
  );
}
