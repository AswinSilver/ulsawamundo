import { Link } from 'react-router-dom';
import { breadcrumbJsonLd, usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';
import { Crumbs } from '@/components/ui';

const UPDATED_ISO = '2026-12-21';

function Code({ children }: { children: string }) {
  return <code className="rounded-[3px] border border-rule bg-sunk px-1.5 py-0.5 font-sans text-[13px] font-medium text-ink-800">{children}</code>;
}

export default function PrivacyPage() {
  const { t } = useI18n();
  const title = t('Privacy notice', 'സ്വകാര്യതാ നോട്ടീസ്');
  const description = t(
    'What ULSAVAM KERALA stores when you browse, contribute or open the private moderation area, why it is kept, and how to ask for a correction or removal.',
    'സൈറ്റ് കാണുമ്പോൾ, സംഭാവന അയയ്ക്കുമ്പോൾ, അല്ലെങ്കിൽ സ്വകാര്യ മോഡറേഷൻ മേഖല തുറക്കുമ്പോൾ ULSAVAM KERALA എന്താണ് സൂക്ഷിക്കുന്നത്, എന്തിന്, തിരുത്തലോ നീക്കലോ എങ്ങനെ അഭ്യർത്ഥിക്കാം.',
  );
  const origin = window.location.origin;

  usePageMeta({
    title,
    description,
    path: '/privacy',
    jsonLd: {
      '@graph': [
        {
          '@type': 'WebPage',
          name: `${title} | ULSAVAM KERALA`,
          description,
          url: `${origin}/privacy`,
          dateModified: UPDATED_ISO,
          inLanguage: ['en-IN', 'ml-IN'],
          isPartOf: { '@type': 'WebSite', name: 'ULSAVAM KERALA', url: `${origin}/` },
        },
        breadcrumbJsonLd(origin, [
          { name: 'ULSAVAM KERALA', path: '/' },
          { name: title, path: '/privacy' },
        ]),
      ],
    },
  });

  const sections = [
    {
      n: '1',
      title: t('The short version', 'ചുരുക്കത്തിൽ'),
      body: (
        <p>
          {t(
            'Browsing needs no account and sets no tracking cookie. Two display preferences stay in your browser. When you send a contribution, the server keeps your entry and a few anti-abuse records so a moderator can review it by hand. We do not sell personal data or share it for advertising.',
            'സൈറ്റ് കാണാൻ അക്കൗണ്ട് ആവശ്യമില്ല; ട്രാക്കിംഗ് കുക്കികളും സെറ്റ് ചെയ്യുന്നില്ല. രണ്ട് പ്രദർശന മുൻഗണനകൾ നിങ്ങളുടെ ബ്രൗസറിൽ മാത്രം നിൽക്കുന്നു. നിങ്ങൾ സംഭാവന അയയ്ക്കുമ്പോൾ, മോഡറേറ്റർക്ക് കൈകൊണ്ട് പരിശോധിക്കാൻ വേണ്ടി നിങ്ങളുടെ എൻട്രിയും ചില ദുരുപയോഗ പ്രതിരോധ രേഖകളും സെർവറിൽ സൂക്ഷിക്കുന്നു. വ്യക്തിവിവരങ്ങൾ വിൽക്കുകയോ പരസ്യത്തിനായി പങ്കിടുകയോ ചെയ്യുന്നില്ല.',
          )}
        </p>
      ),
    },
    {
      n: '2',
      title: t('What stays on your device', 'നിങ്ങളുടെ ഉപകരണത്തിൽ നിൽക്കുന്നത്'),
      body: (
        <>
          <p>
            {t(
              'Two preferences are saved in your browser’s local storage: ',
              'രണ്ട് മുൻഗണനകൾ നിങ്ങളുടെ ബ്രൗസറിന്റെ ലോക്കൽ സ്റ്റോറേജിൽ സൂക്ഷിക്കുന്നു: ',
            )}
            <Code>ulsavam-theme</Code> {t('(light or dark) and ', '(ലൈറ്റ് അല്ലെങ്കിൽ ഡാർക്ക്), ')}
            <Code>ulsavam-lang</Code>{' '}
            {t(
              '(English or Malayalam). They never leave your browser and are not sent to the server.',
              '(ഇംഗ്ലീഷ് അല്ലെങ്കിൽ മലയാളം). അവ ഒരിക്കലും ബ്രൗസറിൽ നിന്ന് പുറത്തുപോകുന്നില്ല, സെർവറിലേക്ക് അയയ്ക്കുന്നുമില്ല.',
            )}
          </p>
          <p>
            {t(
              'No analytics scripts, advertising pixels, social widgets or third-party embeds are loaded.',
              'അനലിറ്റിക്സ് സ്ക്രിപ്റ്റുകളും പരസ്യ പിക്സലുകളും സോഷ്യൽ വിജറ്റുകളും മൂന്നാം കക്ഷി എംബെഡുകളും ലോഡ് ചെയ്യുന്നില്ല.',
            )}
          </p>
          <p>
            {t(
              'The only cookie belongs to the site owner. Signing in to the private moderation area sets ',
              'ഒരേയൊരു കുക്കി സൈറ്റ് ഉടമയുടേതാണ്. സ്വകാര്യ മോഡറേഷൻ മേഖലയിൽ സൈൻ ഇൻ ചെയ്യുമ്പോൾ ',
            )}
            <Code>ulsavam_admin</Code>
            {t(
              ', an HttpOnly, SameSite=Strict cookie scoped to the private owner API path only; public visitors never receive it.',
              ' എന്ന HttpOnly, SameSite=Strict കുക്കി സ്വകാര്യ ഉടമ API പാതയിലേക്ക് മാത്രം സെറ്റ് ചെയ്യുന്നു; പൊതു സന്ദർശകർക്ക് അത് ലഭിക്കുന്നില്ല.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '3',
      title: t('When you send a contribution', 'സംഭാവന അയയ്ക്കുമ്പോൾ'),
      body: (
        <ul className="space-y-4">
          <li>
            <strong className="font-semibold text-ink-900">{t('What you type. ', 'നിങ്ങൾ നൽകുന്ന വിവരങ്ങൾ. ')}</strong>
            {t(
              'The proposed ulsavam or perunnal details (name, category, dates, district, place name, optional coordinates, an optional festival photo and a source note) and, if you choose to fill them in, your name and contact (email or phone). Your name and contact are used only if a moderator needs to follow up and are never shown on public pages. Approved entries publish only the festival details and, for a festival, the approved photo on its festival page. Temple and church pages do not show photos.',
              'നിർദ്ദേശിക്കുന്ന ഉത്സവത്തിന്റെയോ പെരുന്നാളിന്റെയോ വിവരങ്ങൾ (പേര്, തരം, തീയതികൾ, ജില്ല, സ്ഥലനാമം, ഐച്ഛിക കോർഡിനേറ്റുകൾ, ഐച്ഛിക ഉത്സവ ഫോട്ടോ, സ്രോതസ്സ് കുറിപ്പ്), നിങ്ങൾ നൽകാൻ തീരുമാനിക്കുന്നെങ്കിൽ പേരും ബന്ധപ്പെടാനുള്ള വിവരവും (ഇമെയിൽ അല്ലെങ്കിൽ ഫോൺ). മോഡറേറ്റർക്ക് ബന്ധപ്പെടേണ്ടിവന്നാൽ മാത്രമാണ് പേരും ബന്ധപ്പെടാനുള്ള വിവരവും ഉപയോഗിക്കുന്നത്; അവ പൊതു പേജുകളിൽ ഒരിക്കലും കാണിക്കുന്നില്ല. അംഗീകരിക്കപ്പെട്ട എൻട്രികളിൽ ഉത്സവ വിവരങ്ങളും ഉത്സവത്തിന് അംഗീകരിച്ച ഫോട്ടോ അതിന്റെ ഉത്സവ പേജിലും മാത്രം പ്രസിദ്ധീകരിക്കുന്നു. ക്ഷേത്ര-പള്ളി പേജുകളിൽ ഫോട്ടോ കാണിക്കുന്നില്ല.',
            )}
          </li>
          <li>
            <strong className="font-semibold text-ink-900">{t('Anti-abuse records. ', 'ദുരുപയോഗ പ്രതിരോധ രേഖകൾ. ')}</strong>
            {t(
              'The server stores a keyed hash of your IP address (a one-way code derived with a server secret, not the IP address itself) and your browser’s user-agent string alongside the submission. Rate limiting keeps short-lived counters and hashed keys in server memory.',
              'നിങ്ങളുടെ IP വിലാസത്തിന്റെ ഒറ്റദിശാ ഹാഷ് (സെർവർ രഹസ്യം ഉപയോഗിച്ച് ഉണ്ടാക്കുന്ന കോഡ്, യഥാർത്ഥ IP വിലാസമല്ല), ബ്രൗസറിന്റെ user-agent സ്ട്രിംഗ് എന്നിവ സമർപ്പണത്തോടൊപ്പം സെർവർ സൂക്ഷിക്കുന്നു. നിരക്ക് നിയന്ത്രണത്തിന് ഹ്രസ്വകാല കൗണ്ടറുകളും ഹാഷ് ചെയ്ത കീകളും സെർവർ മെമ്മറിയിൽ സൂക്ഷിക്കുന്നു.',
            )}
          </li>
          <li>
            <strong className="font-semibold text-ink-900">{t('Duplicate checks. ', 'ഡ്യൂപ്ലിക്കേറ്റ് പരിശോധന. ')}</strong>
            {t(
              'The proposed entry is compared with places and festivals already on the site to help the moderator spot repeats.',
              'നിർദ്ദിഷ്ട എൻട്രിയെ സൈറ്റിലുള്ള സ്ഥലങ്ങളുമായും ഉത്സവങ്ങളുമായും താരതമ്യം ചെയ്ത് ആവർത്തനങ്ങൾ കണ്ടെത്താൻ മോഡറേറ്ററെ സഹായിക്കുന്നു.',
            )}
          </li>
        </ul>
      ),
    },
    {
      n: '4',
      title: t('Photos', 'ഫോട്ടോകൾ'),
      body: (
        <>
          <p>
            {t(
              'A festival submission can carry one optional photo, JPEG, PNG or WebP, up to 8 MB. Photos are shown on festival pages only; temple and church pages do not display photos. The file is validated and re-encoded to WebP in three sizes. EXIF and other hidden metadata, including GPS coordinates, is dropped; the photo is rotated upright first. The original file is not kept.',
              'ഒരു ഉത്സവ സമർപ്പണത്തിന് ഐച്ഛികമായി ഒരു ഫോട്ടോ മാത്രം നൽകാം; JPEG, PNG അല്ലെങ്കിൽ WebP, പരമാവധി 8 MB. ഫോട്ടോകൾ ഉത്സവ പേജുകളിൽ മാത്രം കാണിക്കുന്നു; ക്ഷേത്ര-പള്ളി പേജുകളിൽ ഫോട്ടോ പ്രദർശിപ്പിക്കുന്നില്ല. ഫയൽ പരിശോധിച്ച് മൂന്ന് വലുപ്പങ്ങളിൽ WebP ആയി വീണ്ടും എൻകോഡ് ചെയ്യുന്നു. GPS കോർഡിനേറ്റുകൾ ഉൾപ്പെടെയുള്ള EXIF-ഉം മറഞ്ഞ മറ്റ് മെറ്റാഡാറ്റയും ഒഴിവാക്കുന്നു; ആദ്യം ഫോട്ടോ നേരെ തിരിക്കുന്നു. യഥാർത്ഥ ഫയൽ സൂക്ഷിക്കുന്നില്ല.',
            )}
          </p>
          <p>
            {t(
              'A pending photo stays in a private staging area until a moderator approves or rejects it. Only an approved photo moves to public media.',
              'മോഡറേറ്റർ അംഗീകരിക്കുകയോ നിരസിക്കുകയോ ചെയ്യുന്നതുവരെ കാത്തിരിക്കുന്ന ഫോട്ടോ സ്വകാര്യ സ്റ്റേജിംഗ് മേഖലയിൽ നിൽക്കുന്നു. അംഗീകരിച്ച ഫോട്ടോ മാത്രം പൊതു മീഡിയയിലേക്ക് മാറുന്നു.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '5',
      title: t('Third-party requests', 'മൂന്നാം കക്ഷി അഭ്യർത്ഥനകൾ'),
      body: (
        <>
          <p>
            {t(
              'Basemap tiles. When a map is shown, tile images load from OpenStreetMap tile servers. Like any web request, those requests share your IP address, browser user-agent and referring page with the OpenStreetMap Foundation under its ',
              'ബേസ്മാപ്പ് ടൈലുകൾ. മാപ്പ് കാണിക്കുമ്പോൾ ടൈൽ ചിത്രങ്ങൾ OpenStreetMap ടൈൽ സെർവറുകളിൽ നിന്ന് ലോഡ് ചെയ്യുന്നു. സാധാരണ വെബ് അഭ്യർത്ഥന പോലെ, നിങ്ങളുടെ IP വിലാസവും ബ്രൗസർ user-agent-ഉം റഫറർ പേജും OpenStreetMap ഫൗണ്ടേഷന് കൈമാറുന്നു; അത് അവരുടെ ',
            )}
            <a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noopener noreferrer" className="link-quiet">
              {t('privacy policy', 'സ്വകാര്യതാ നയത്തിന്')}
            </a>
            {t('. No map tiles load until a map appears on the page.', ' വിധേയമാണ്. പേജിൽ മാപ്പ് പ്രത്യക്ഷപ്പെടുന്നതുവരെ ടൈലുകൾ ലോഡ് ചെയ്യുന്നില്ല.')}
          </p>
          <p>
            {t(
              'Directions links open Google Maps in a new tab only when you choose them. No Google scripts or fonts are loaded on our pages. Fonts, styles, scripts and photos are served from this site.',
              'നിങ്ങൾ തിരഞ്ഞെടുക്കുമ്പോൾ മാത്രം ദിശകൾക്കുള്ള ലിങ്കുകൾ പുതിയ ടാബിൽ Google Maps തുറക്കുന്നു. ഞങ്ങളുടെ പേജുകളിൽ Google സ്ക്രിപ്റ്റുകളോ ഫോണ്ടുകളോ ലോഡ് ചെയ്യുന്നില്ല. ഫോണ്ടുകൾ, സ്റ്റൈലുകൾ, സ്ക്രിപ്റ്റുകൾ, ഫോട്ടോകൾ എന്നിവ ഈ സൈറ്റിൽ നിന്നു തന്നെ നൽകുന്നു.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '6',
      title: t('Retention and security', 'സൂക്ഷിക്കുന്ന കാലയളവും സുരക്ഷയും'),
      body: (
        <>
          <p>
            {t(
              'Submission records and their moderation status (pending, approved or rejected), together with the anti-abuse fields above, are kept as part of the moderation record so duplicate checks and audit history continue to work. Rejected entries are not published. Published entries, their editions and approved photos remain as part of the public record; each edition keeps its own dates and source.',
              'സമർപ്പണ രേഖകളും അവയുടെ മോഡറേഷൻ നിലയും (കാത്തിരിക്കുന്നു, അംഗീകരിച്ചു, നിരസിച്ചു), മുകളിൽ പറഞ്ഞ ദുരുപയോഗ പ്രതിരോധ വിവരങ്ങളും ഡ്യൂപ്ലിക്കേറ്റ് പരിശോധനയും ഓഡിറ്റ് ചരിത്രവും തുടരാൻ വേണ്ടി മോഡറേഷൻ രേഖയുടെ ഭാഗമായി സൂക്ഷിക്കുന്നു. നിരസിച്ച എൻട്രികൾ പ്രസിദ്ധീകരിക്കുന്നില്ല. പ്രസിദ്ധീകരിച്ച എൻട്രികളും അവയുടെ പതിപ്പുകളും അംഗീകരിച്ച ഫോട്ടോകളും പൊതു രേഖയുടെ ഭാഗമായി നിലനിൽക്കുന്നു; ഓരോ പതിപ്പും അതിന്റേതായ തീയതികളും സ്രോതസ്സും സൂക്ഷിക്കുന്നു.',
            )}
          </p>
          <p>
            {t(
              'The private moderation area is protected by a single owner passphrase, two-factor codes, passkeys, strict cookies and rate limits. Moderation actions are logged. No system is perfectly secure, but we keep the collected data small and tied to the purposes above.',
              'സ്വകാര്യ മോഡറേഷൻ മേഖല ഒരൊറ്റ ഉടമയുടെ പാസ്ഫ്രേസ്, ടു-ഫാക്ടർ കോഡുകൾ, പാസ്കീകൾ, കർശനമായ കുക്കികൾ, നിരക്ക് നിയന്ത്രണം എന്നിവ കൊണ്ട് സംരക്ഷിച്ചിരിക്കുന്നു. മോഡറേഷൻ നടപടികൾ ലോഗ് ചെയ്യുന്നു. ഒരു സംവിധാനവും പൂർണ്ണമായും സുരക്ഷിതമല്ല; എന്നാൽ ശേഖരിക്കുന്ന വിവരങ്ങൾ കുറച്ച് മാത്രം സൂക്ഷിക്കുകയും മുകളിൽ പറഞ്ഞ ആവശ്യങ്ങളിലേക്ക് മാത്രം ബന്ധിപ്പിക്കുകയും ചെയ്യുന്നു.',
            )}
          </p>
        </>
      ),
    },
    {
      n: '7',
      title: t('Your choices and requests', 'നിങ്ങളുടെ തിരഞ്ഞെടുപ്പുകളും അഭ്യർത്ഥനകളും'),
      body: (
        <ul className="space-y-4">
          <li>
            <strong className="font-semibold text-ink-900">{t('Corrections and removals. ', 'തിരുത്തലുകളും നീക്കലുകളും. ')}</strong>
            {t(
              'To fix or remove a published entry, a photo, or your own contact details from a submission, use the ',
              'പ്രസിദ്ധീകരിച്ച എൻട്രി, ഫോട്ടോ, അല്ലെങ്കിൽ ഒരു സമർപ്പണത്തിലുള്ള നിങ്ങളുടെ സ്വന്തം ബന്ധപ്പെടാനുള്ള വിവരങ്ങൾ എന്നിവ തിരുത്താനോ നീക്കാനോ ',
            )}
            <Link to="/contribute" className="link-quiet">
              {t('contribution form', 'സംഭാവന ഫോം')}
            </Link>
            {t(
              ' and describe the page and what should change. A moderator handles it by hand. There is no public account to delete.',
              ' ഉപയോഗിച്ച് പേജിന്റെ വിലാസവും എന്ത് മാറ്റണമെന്നും രേഖപ്പെടുത്തുക. മോഡറേറ്റർ അത് കൈകൊണ്ട് കൈകാര്യം ചെയ്യും. നീക്കം ചെയ്യാനായി പൊതു അക്കൗണ്ട് ഒന്നുമില്ല.',
            )}
          </li>
          <li>
            <strong className="font-semibold text-ink-900">{t('Preferences. ', 'മുൻഗണനകൾ. ')}</strong>
            {t(
              'Clearing site data in your browser removes the theme and language preferences; nothing else is lost.',
              'ബ്രൗസറിൽ സൈറ്റ് ഡാറ്റ മായ്ച്ചാൽ തീം, ഭാഷ എന്നിവയുടെ മുൻഗണനകൾ നീങ്ങും; മറ്റൊന്നും നഷ്ടപ്പെടില്ല.',
            )}
          </li>
          <li>
            <strong className="font-semibold text-ink-900">{t('Data protection requests. ', 'ഡാറ്റാ സംരക്ഷണ അഭ്യർത്ഥനകൾ. ')}</strong>
            {t(
              'If the law where you live gives you rights over personal data (for example access, correction or erasure), send the request through the same form and we will respond as the law requires.',
              'നിങ്ങൾ താമസിക്കുന്ന നിയമപ്രകാരം വ്യക്തിവിവരങ്ങളിൽ അവകാശങ്ങൾ (ഉദാഹരണത്തിന് ആക്സസ്, തിരുത്തൽ, മായ്ക്കൽ) ഉണ്ടെങ്കിൽ അതേ ഫോമിലൂടെ അഭ്യർത്ഥിക്കുക; നിയമം അനുശാസിക്കുന്നതുപോലെ ഞങ്ങൾ പ്രതികരിക്കും.',
            )}
          </li>
        </ul>
      ),
    },
    {
      n: '8',
      title: t('Changes to this notice', 'ഈ നോട്ടീസിലെ മാറ്റങ്ങൾ'),
      body: (
        <p>
          {t(
            'If how the site handles data changes, this page will be updated and the date above revised. Significant changes will be clear from the revised text on this page.',
            'സൈറ്റ് ഡാറ്റ കൈകാര്യം ചെയ്യുന്ന രീതി മാറിയാൽ ഈ പേജ് പുതുക്കുകയും മുകളിലെ തീയതി പരിഷ്കരിക്കുകയും ചെയ്യും. പ്രധാന മാറ്റങ്ങൾ ഈ പേജിലെ പുതുക്കിയ ഉള്ളടക്കത്തിൽ വ്യക്തമാകും.',
          )}
        </p>
      ),
    },
  ];

  const glance: [string, string][] = [
    [t('Public accounts', 'പൊതു അക്കൗണ്ടുകൾ'), t('None', 'ഇല്ല')],
    [t('Analytics and ads', 'അനലിറ്റിക്സും പരസ്യവും'), t('None', 'ഇല്ല')],
    [t('Browser storage', 'ബ്രൗസർ സ്റ്റോറേജ്'), t('Theme and language', 'തീം, ഭാഷ')],
    [t('Cookies', 'കുക്കികൾ'), t('Owner’s admin session only', 'ഉടമയുടെ അഡ്മിൻ സെഷൻ മാത്രം')],
    [t('Contact details', 'ബന്ധപ്പെടാനുള്ള വിവരങ്ങൾ'), t('Never published', 'ഒരിക്കലും പ്രസിദ്ധീകരിക്കുന്നില്ല')],
    [t('Photo metadata', 'ഫോട്ടോ മെറ്റാഡാറ്റ'), t('Stripped on upload', 'അപ്‌ലോഡിൽ ഒഴിവാക്കുന്നു')],
  ];

  return (
    <div className="container-x py-8 sm:py-12">
      <Crumbs items={[{ label: t('Home', 'ഹോം'), to: '/' }, { label: title }]} />
      <div className="mt-5 max-w-[65ch]">
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">{title}</h1>
        <p className="mt-4 text-[17px] leading-[1.7] text-ink-700">
          {t(
            'ULSAVAM KERALA is a community reference map with no public accounts, no analytics and no advertising. This page explains, in plain terms, what the site stores and why.',
            'ULSAVAM KERALA പൊതുജനങ്ങൾക്ക് അക്കൗണ്ട് ഇല്ലാത്ത, അനലിറ്റിക്സും പരസ്യവുമില്ലാത്ത ഒരു സമൂഹ റഫറൻസ് മാപ്പാണ്. സൈറ്റ് എന്താണ് സൂക്ഷിക്കുന്നത്, എന്തിനുവേണ്ടി എന്ന് ലളിതമായി ഇവിടെ വിശദീകരിക്കുന്നു.',
          )}
        </p>
        <p className="tnum mt-4 text-sm text-ink-500">{t('Last updated: 21 December 2026', 'അവസാനം പുതുക്കിയത്: 2026 ഡിസംബർ 21')}</p>
      </div>

      <div className="mt-10 max-w-[65ch]">
        <h2 className="font-display text-[24px] font-semibold leading-tight text-ink-900 sm:text-[28px]">{t('At a glance', 'ഒറ്റനോട്ടത്തിൽ')}</h2>
        <dl className="mt-4 border-t border-ink-900/25">
          {glance.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-6 border-b border-rule py-2.5">
              <dt className="text-[15px] text-ink-600">{label}</dt>
              <dd className="text-right text-[15px] font-semibold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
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
          <Link to="/terms" className="link-quiet">{t('Terms of use', 'ഉപയോഗ നിബന്ധനകൾ')}</Link>
          <Link to="/about" className="link-quiet">{t('How the project works', 'പ്രോജക്ട് എങ്ങനെ പ്രവർത്തിക്കുന്നു')}</Link>
          <Link to="/contribute" className="link-quiet">{t('Send a correction or removal request', 'തിരുത്തലോ നീക്കലോ അഭ്യർത്ഥിക്കുക')}</Link>
        </div>
      </nav>
    </div>
  );
}
