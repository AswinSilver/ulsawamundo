import clsx from 'clsx';
import { Link } from 'react-router-dom';

/** Nilavilakku lamp silhouette: the site mark. */
function LampGlyph({ tile }: { tile?: boolean }) {
  const lamp = (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth={tile ? 2 : 2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* wick and oil bowl */}
      <path d="M20 12.5v3.2" />
      <path d="M11.2 17.5h17.6" />
      <path d="M12.6 19.4c.7 3.4 3.5 5 7.4 5s6.7-1.6 7.4-5" />
      {/* spout */}
      <path d="M28.4 20.4 34 19.2l-3.2 3.4" fill="currentColor" stroke="none" />
      {/* stem with knop */}
      <path d="M20 24.4v12.4" />
      <circle cx="20" cy="30.4" r="1.9" fill="currentColor" stroke="none" />
      {/* base */}
      <path d="M12.4 39.6c.7-2.4 3.8-3.4 7.6-3.4s6.9 1 7.6 3.4Z" fill="currentColor" stroke="none" />
    </g>
  );
  const flame = (
    <path
      className="fill-flame"
      d="M20 2.2c3.1 3.6 4.4 6.3 4.4 8.5a4.4 4.4 0 0 1-8.8 0c0-2.2 1.3-4.9 4.4-8.5Z"
    />
  );
  if (!tile) {
    return (
      <svg viewBox="0 0 40 44" className="h-full w-full" aria-hidden>
        {flame}
        {lamp}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 44 44" className="h-full w-full" aria-hidden>
      <rect width="44" height="44" rx="4" className="fill-ink-900" />
      <g transform="translate(2 1.4)" className="text-paper">
        {flame}
        {lamp}
      </g>
    </svg>
  );
}

/** Standalone tile mark, used by the admin panel. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-block shrink-0', className)}>
      <LampGlyph tile />
    </span>
  );
}

export function Logo({ light, compact, markOnly }: { light?: boolean; compact?: boolean; markOnly?: boolean }) {
  return (
    <Link
      to="/"
      className="group inline-flex items-center gap-2.5 no-underline"
      aria-label="ULSAVAM KERALA, home"
    >
      <span className={clsx('shrink-0 text-ink-900', compact ? 'h-7 w-7' : 'h-9 w-[34px]')}>
        <LampGlyph />
      </span>
      {!compact && !markOnly && (
        <span className="flex flex-col justify-center leading-none">
          <span className="font-ml text-[19px] font-semibold leading-none text-ink-900">ഉത്സവം</span>
          <span className={clsx('mt-1 font-display text-[13px] font-semibold leading-none', light ? 'text-paper' : 'text-ink-600')}>
            Ulsavam Kerala
          </span>
        </span>
      )}
    </Link>
  );
}
