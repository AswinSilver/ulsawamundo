import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useDialogFocus } from '@/lib/hooks';
import type { Photo } from '@/lib/types';
import { useI18n } from '@/lib/i18n';

function Credit({ photo, light }: { photo: Photo; light?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={clsx('flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug', light ? 'text-onphoto/75' : 'text-ink-500')}>
      {photo.attribution && <span>{t('Photo:', 'ഫോട്ടോ:')} {photo.attribution}</span>}
      {photo.license && <span>{photo.license}</span>}
      {photo.source_url && (
        <a
          href={photo.source_url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={clsx('underline underline-offset-2', light ? 'text-onphoto' : 'text-ink-600')}
        >
          {t('source', 'സ്രോതസ്സ്')}
        </a>
      )}
    </div>
  );
}

export function Lightbox({ photos, index, onClose, onIndex, title }: { photos: Photo[]; index: number; onClose: () => void; onIndex: (i: number) => void; title?: string }) {
  const { t } = useI18n();
  const photo = photos[index];
  const dialogRef = useDialogFocus(true, onClose);
  const indexRef = useRef(index);
  indexRef.current = index;
  const countRef = useRef(photos.length);
  countRef.current = photos.length;
  const onIndexRef = useRef(onIndex);
  onIndexRef.current = onIndex;
  const go = useCallback(
    (dir: number) => {
      if (!countRef.current) return;
      onIndexRef.current((indexRef.current + dir + countRef.current) % countRef.current);
    },
    [],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        go(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);
  if (!photo) return null;
  return (
    <motion.div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[2000] flex flex-col bg-scrim/95 text-onphoto focus:outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={title ? `${title} ${t('photo viewer', 'ഫോട്ടോ വ്യൂവർ')}` : t('Photo viewer', 'ഫോട്ടോ വ്യൂവർ')}
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          {title && <p className="truncate font-display text-sm text-onphoto">{title}</p>}
          <p className="tnum text-[13px] text-onphoto/75">
            {index + 1} / {photos.length}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[4px] bg-onphoto/10 text-onphoto transition-colors hover:bg-onphoto/20"
          aria-label={t('Close photo viewer', 'ഫോട്ടോ വ്യൂവർ അടയ്ക്കുക')}
        >
          <X size={20} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 sm:px-16">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute left-2 z-10 grid h-11 w-11 place-items-center rounded-[4px] bg-onphoto/10 text-onphoto transition-colors hover:bg-onphoto/20 sm:left-5"
            aria-label={t('Previous photo', 'മുൻ ഫോട്ടോ')}
          >
            <ChevronLeft size={22} />
          </button>
        )}
        <AnimatePresence mode="wait">
          <motion.img
            key={photo.full}
            src={photo.full}
            alt={photo.caption ?? title ?? t('Festival photo', 'ഉത്സവ ഫോട്ടോ')}
            className="max-h-full max-w-full object-contain"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          />
        </AnimatePresence>
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute right-2 z-10 grid h-11 w-11 place-items-center rounded-[4px] bg-onphoto/10 text-onphoto transition-colors hover:bg-onphoto/20 sm:right-5"
            aria-label={t('Next photo', 'അടുത്ത ഫോട്ടോ')}
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>
      <div className="px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-4xl">
          {photo.caption && <p className="text-sm font-medium text-onphoto">{photo.caption}</p>}
          <div className="mt-1">
            <Credit photo={photo} light />
          </div>
          {photos.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {photos.map((p, i) => (
                <button
                  key={p.id ?? p.full}
                  type="button"
                  onClick={() => onIndex(i)}
                  className={clsx(
                    'h-12 w-16 shrink-0 overflow-hidden border transition-opacity',
                    i === index ? 'border-onphoto opacity-100' : 'border-transparent opacity-50 hover:opacity-80',
                  )}
                  aria-label={`${t('View photo', 'ഫോട്ടോ കാണുക')} ${i + 1}`}
                >
                  <img src={p.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function PhotoGallery({
  photos,
  title,
  fallbackLabel,
  className,
}: {
  photos: Photo[];
  title?: string;
  fallbackLabel?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const current = photos[Math.min(index, photos.length - 1)];

  if (!photos.length) {
    return (
      <div className={clsx('flex w-full items-center gap-2.5 border-y border-rule py-6 text-ink-500', className)}>
        <ImageOff size={17} className="shrink-0" aria-hidden />
        <p className="text-sm">{fallbackLabel ?? t('No photograph has been contributed yet', 'ഇതുവരെ ഫോട്ടോകൾ സംഭാവന ചെയ്തിട്ടില്ല')}</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group block aspect-[16/10] w-full overflow-hidden bg-sunk text-left"
        aria-label={t('Open photo viewer', 'ഫോട്ടോ വ്യൂവർ തുറക്കുക')}
      >
        <img
          key={current.full}
          src={current.medium}
          alt={current.caption ?? title ?? t('Photograph', 'ഫോട്ടോ')}
          className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-90"
        />
      </button>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 max-w-[62ch]">
          {current.caption && <p className="text-sm font-medium leading-snug text-ink-800">{current.caption}</p>}
          <Credit photo={current} />
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="shrink-0 text-sm font-semibold text-ink-700 underline decoration-rule underline-offset-4 hover:text-ink-900 hover:decoration-ink-900"
        >
          {photos.length} {t(photos.length === 1 ? 'photo' : 'photos', 'ഫോട്ടോ')}
        </button>
      </div>
      {photos.length > 1 && (
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <button
              key={p.id ?? p.full}
              type="button"
              onClick={() => setIndex(i)}
              className={clsx(
                'h-16 w-24 shrink-0 overflow-hidden border transition-opacity',
                i === index ? 'border-ink-900 opacity-100' : 'border-rule opacity-70 hover:opacity-100',
              )}
              aria-label={`${t('Show photo', 'ഫോട്ടോ കാണിക്കുക')} ${i + 1}`}
            >
              <img src={p.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <AnimatePresence>{open && <Lightbox photos={photos} index={Math.min(index, photos.length - 1)} onClose={() => setOpen(false)} onIndex={setIndex} title={title} />}</AnimatePresence>
    </div>
  );
}
