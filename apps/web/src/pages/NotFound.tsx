import { Link } from 'react-router-dom';
import { usePageMeta } from '@/lib/meta';
import { useI18n } from '@/lib/i18n';

export default function NotFoundPage() {
  const { t } = useI18n();
  usePageMeta({
    title: t('Page not found', 'പേജ് കണ്ടെത്തിയില്ല'),
    description: t(
      'This path does not lead to a page on ULSAVAM KERALA.',
      'ഈ വഴി ULSAVAM KERALA-യിലെ ഒരു പേജിലേക്ക് നയിക്കുന്നില്ല.',
    ),
    noindex: true,
  });
  return (
    <div className="container-x py-20 sm:py-28">
      <div className="max-w-[60ch]">
        <p className="tnum font-display text-[20px] font-semibold text-ink-500">404</p>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.01em] text-ink-900 sm:text-[40px]">
          {t('This path does not lead to an ulsavam.', 'ഈ വഴി ഒരു ഉത്സവത്തിലേക്കും നയിക്കുന്നില്ല.')}
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-ink-600">
          {t(
            'The page may have moved, or the ulsavam is not published yet. Go back to the district map, check upcoming dates, or add the one you were looking for.',
            'പേജ് മാറിയിട്ടുണ്ടാകാം, അല്ലെങ്കിൽ ഉത്സവം ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടുണ്ടാകില്ല. ജില്ലാ മാപ്പിലേക്ക് മടങ്ങുക, വരാനിരിക്കുന്ന തീയതികൾ പരിശോധിക്കുക, അല്ലെങ്കിൽ നിങ്ങൾ തിരഞ്ഞ ഉത്സവം ചേർക്കുക.',
          )}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link to="/" className="btn-primary no-underline">{t('Open the map', 'മാപ്പ് തുറക്കുക')}</Link>
          <Link to="/upcoming" className="text-[15px] font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
            {t('Upcoming', 'വരാനിരിക്കുന്നവ')}
          </Link>
          <Link to="/contribute" className="text-[15px] font-semibold text-ink-800 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900">
            {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
          </Link>
        </div>
      </div>
    </div>
  );
}
