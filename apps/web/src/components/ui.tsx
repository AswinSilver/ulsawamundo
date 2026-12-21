import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CalendarDays,
  ChevronDown,
  Church,
  Compass,
  Drum,
  Lamp,
  Landmark,
  Loader2,
  Music,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { categoryLabel, categoryMeta } from '@/lib/format';
import { useDialogFocus } from '@/lib/hooks';
import { useI18n } from '@/lib/i18n';
import type { Category } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/* Primitives: Card, Button, Chip, Field, Select, DateField, badges           */
/* -------------------------------------------------------------------------- */

/** Legacy contained surface; kept for the private admin panel only. */
export function Card({ className, hover, children, ...rest }: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div className={clsx('card', hover && 'card-hover', className)} {...rest}>
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  to,
  type = 'button',
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  className?: string;
  to?: string;
}) {
  const classes = clsx(
    variant === 'primary' ? 'btn-primary' : variant === 'outline' ? 'btn-outline' : variant === 'ghost' ? 'btn-ghost' : 'btn-danger',
    size === 'sm' && 'btn-sm',
    to && 'no-underline',
    className,
  );
  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}

export function Chip({
  active,
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; icon?: ReactNode }) {
  return (
    <button type={type} className={clsx('chip', active && 'chip-active', className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  required,
  optional,
  className,
  icon,
  children,
}: {
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  icon?: ReactNode;
  children: ReactElement;
}) {
  const { t } = useI18n();
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const fieldId = id ?? `field-${generatedId}`;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const showOptional = optional ?? !required;
  const childProps = isValidElement(children)
    ? (children.props as { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean })
    : {};
  const isNative = isValidElement(children) && typeof children.type === 'string' && ['input', 'select', 'textarea'].includes(children.type);
  const isCustomControl = isValidElement(children) && typeof children.type !== 'string';
  const controlId = childProps.id ?? fieldId;
  let control: ReactNode = children;
  if (isNative || isCustomControl) {
    control = cloneElement(children as ReactElement<Record<string, unknown>>, {
      id: controlId,
      'aria-describedby': [childProps['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined,
      'aria-invalid': error ? true : childProps['aria-invalid'],
    });
  }
  if (icon) {
    control = (
      <div className="relative">
        {control}
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden>
          {icon}
        </span>
      </div>
    );
  }
  return (
    <div className={clsx('block', className)}>
      <label htmlFor={controlId} className="label">
        {label}
        {required && <span className="ml-0.5 text-ink-600" aria-hidden> *</span>}
        {showOptional && <span className="ml-1.5 text-sm font-normal text-ink-500">({t('optional', 'നിർബന്ധമല്ല')})</span>}
      </label>
      {control}
      {hint && (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Styled native select with a single chevron. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <span className={clsx('relative block', className)}>
        <select ref={ref} className="input appearance-none pr-10" {...rest}>
          {children}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-500" />
      </span>
    );
  },
);

function isISODate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

type DateFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> & {
  value?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
};

/**
 * Date field: a plain YYYY-MM-DD text input plus one calendar button that
 * opens the browser's own picker. No duplicate native icon or dd-mm-yyyy mask.
 */
export function DateField({
  value = '',
  onChange,
  id,
  name,
  className,
  placeholder,
  required,
  disabled,
  min,
  max,
  ...rest
}: DateFieldProps) {
  const { t } = useI18n();
  const nativeRef = useRef<HTMLInputElement>(null);
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  const handleText = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let next = digits;
    if (digits.length > 4) next = `${digits.slice(0, 4)}-${digits.slice(4, 6)}`;
    if (digits.length > 6) next += `-${digits.slice(6, 8)}`;
    onChange?.(next);
  };
  const openPicker = () => {
    const el = nativeRef.current;
    if (!el) return;
    const picker = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof picker.showPicker === 'function') {
      try {
        picker.showPicker();
        return;
      } catch {
        /* fall through to focus */
      }
    }
    el.focus();
    el.click();
  };
  return (
    <span className={clsx('relative block', className)}>
      <input
        {...rest}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        required={required}
        value={value}
        onChange={(e) => handleText(e.target.value)}
        placeholder={placeholder ?? 'YYYY-MM-DD'}
        className={clsx('input tnum pr-11', invalid && 'input-error')}
      />
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={isISODate(value) ? value : ''}
        min={min}
        max={max}
        onChange={(e) => onChange?.(e.target.value)}
        className="pointer-events-none absolute left-0 top-full h-px w-px opacity-0"
      />
      {!disabled && (
        <button
          type="button"
          onClick={openPicker}
          className="absolute right-1 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-[4px] text-ink-500 transition-colors hover:bg-sunk hover:text-ink-900"
          aria-label={t('Open calendar', 'കലണ്ടർ തുറക്കുക')}
          title={t('Open calendar', 'കലണ്ടർ തുറക്കുക')}
        >
          <CalendarDays size={16} aria-hidden />
        </button>
      )}
    </span>
  );
}

export const ErrorSummary = forwardRef<
  HTMLDivElement,
  {
    title?: string;
    message?: string | null;
    errors?: Record<string, string>;
    aliases?: Record<string, string>;
  }
>(function ErrorSummary({ title, message, errors = {}, aliases = {} }, ref) {
  const { t } = useI18n();
  const entries = Object.entries(errors).filter(([, value]) => typeof value === 'string' && value.trim() !== '');
  const general = entries.filter(([key]) => key.startsWith('_')).map(([, value]) => value);
  const fields = entries.filter(([key]) => !key.startsWith('_'));
  if (!message && !entries.length) return null;
  const targetId = (key: string) => aliases[key] ?? key;

  const focusField = (event: MouseEvent<HTMLAnchorElement>, key: string) => {
    const el = document.getElementById(targetId(key));
    if (!el) return;
    event.preventDefault();
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
  };

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="mb-7 border-l-2 border-error bg-error-bg px-4 py-3.5 text-sm text-error focus:outline-none"
    >
      <p id="error-summary-title" className="flex items-center gap-2 font-semibold">
        <AlertCircle size={16} className="shrink-0" aria-hidden />
        {title ?? t('Please check the form', 'ഫോം ഒന്ന് പരിശോധിക്കുക')}
      </p>
      {message && <p className="mt-1.5 leading-relaxed">{message}</p>}
      {general.map((text, i) => (
        <p key={i} className="mt-1.5 leading-relaxed">{text}</p>
      ))}
      {fields.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {fields.map(([key, text]) => {
            const hasTarget = Boolean(document.getElementById(targetId(key)));
            return (
              <li key={key}>
                {hasTarget ? (
                  <a href={`#${targetId(key)}`} onClick={(event) => focusField(event, key)} className="font-semibold underline underline-offset-2">
                    {text}
                  </a>
                ) : (
                  <span>{text}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const { t } = useI18n();
  const panelRef = useDialogFocus(open, onClose);
  const titleId = useId();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[1000] flex items-end justify-center bg-ink-950/60 p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={clsx(
              'max-h-[92vh] w-full overflow-y-auto rounded-[4px] border border-rule bg-surface shadow-pop focus:outline-none',
              wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
            )}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-rule bg-surface px-5 py-3.5">
              <h3 id={titleId} className="text-lg font-semibold text-ink-900">
                {title}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-[4px] text-ink-600 transition-colors hover:bg-sunk hover:text-ink-900"
                aria-label={t('Close', 'അടയ്ക്കുക')}
              >
                <X size={17} />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* Status / loading                                                           */
/* -------------------------------------------------------------------------- */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin', className)} size={18} aria-hidden />;
}

export function LoadingBlock({ label, className }: { label?: string; className?: string }) {
  const { t } = useI18n();
  label = label ?? t('Loading…', 'ലോഡ് ചെയ്യുന്നു…');
  return (
    <div className={clsx('flex items-center justify-start gap-2.5 py-12 text-ink-500', className)} role="status">
      <Spinner />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBlock({ error, onRetry, className }: { error: Error | null; onRetry?: () => void; className?: string }) {
  const { t } = useI18n();
  const notFound = (error as (Error & { status?: number }) | null)?.status === 404;
  return (
    <div className={clsx('flex flex-col items-start gap-3 border-t border-rule py-8 text-left', className)}>
      <div>
        <p className="flex items-center gap-2 font-display text-lg font-semibold text-ink-900">
          <AlertCircle size={17} className="shrink-0 text-error" aria-hidden />
          {notFound ? t('We could not find that page', 'ആ പേജ് കണ്ടെത്താനായില്ല') : t('Something went wrong', 'എന്തോ കുഴപ്പം സംഭവിച്ചു')}
        </p>
        <p className="mt-1 max-w-md text-sm text-ink-600">
          {error?.message ?? t('Please try again in a moment.', 'അൽപസമയത്തിനുള്ളിൽ വീണ്ടും ശ്രമിക്കുക.')}
        </p>
      </div>
      {onRetry && !notFound && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t('Try again', 'വീണ്ടും ശ്രമിക്കുക')}
        </Button>
      )}
      {notFound && (
        <Button to="/" size="sm">
          {t('Back to home', 'ഹോമിലേക്ക് മടങ്ങുക')}
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 border-t border-rule py-7 text-left">
      <p className="flex items-start gap-2 font-display text-lg font-semibold text-ink-900">
        {icon && <span className="mt-1 text-ink-500">{icon}</span>}
        {title}
      </p>
      {body && <p className="max-w-xl text-sm leading-relaxed text-ink-600">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function SectionHead({
  title,
  body,
  action,
  className,
  level = 2,
}: {
  kicker?: string;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
  center?: boolean;
  level?: 1 | 2;
}) {
  const Heading = (level === 1 ? 'h1' : 'h2') as 'h1' | 'h2';
  return (
    <div className={clsx('mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="max-w-[62ch]">
        <Heading
          className={clsx(
            'font-display font-semibold leading-tight text-ink-900',
            level === 1 ? 'text-[28px] sm:text-[40px] sm:leading-[1.08]' : 'text-[28px] leading-[1.2]',
          )}
        >
          {title}
        </Heading>
        {body && <p className="mt-2.5 text-base leading-relaxed text-ink-600">{body}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Neutral category & type badges                                             */
/* Admin helpers keep CategorySymbol; public pages use text only.             */
/* -------------------------------------------------------------------------- */

const CATEGORY_ICONS: Record<string, typeof Sparkles> = {
  ulsavam: Sparkles,
  pooram: Drum,
  perunnal: Church,
  vela: Sun,
  thalappoli: Lamp,
  ratholsavam: Compass,
  church_feast: Church,
  annual_celebration: CalendarDays,
  cultural_festival: Music,
};

export function CategorySymbol({ category, size = 12, className }: { category: Category | string; size?: number; className?: string }) {
  const Icon = CATEGORY_ICONS[category] ?? Sparkles;
  return <Icon size={size} strokeWidth={2.2} className={clsx('shrink-0', className)} aria-hidden />;
}

export function CategoryBadge({ category }: { category: Category | string; size?: 'sm' | 'xs' }) {
  const { lang } = useI18n();
  return <span className="font-sans text-[13px] font-medium leading-snug text-ink-600">{categoryLabel(category, lang)}</span>;
}

export function TypeBadge({ type, className }: { type: string; className?: string }) {
  const { t } = useI18n();
  return (
    <span className={clsx('font-sans text-[13px] font-medium leading-snug text-ink-600', className)}>
      {type === 'church' ? t('Church', 'പള്ളി') : t('Temple', 'ക്ഷേത്രം')}
    </span>
  );
}

export function StatusPill({ label, className }: { label: string; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center rounded-[4px] border border-current/30 px-2 py-0.5 text-[13px] font-semibold', className)}>
      {label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Navigation helpers                                                         */
/* -------------------------------------------------------------------------- */

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  const { t } = useI18n();
  return (
    <nav className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500" aria-label={t('Breadcrumb', 'ബ്രെഡ്ക്രംബ്')}>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-2">
          {i > 0 && <span className="text-ink-400" aria-hidden>/</span>}
          {it.to ? (
            <Link to={it.to} className="text-ink-700 no-underline hover:text-ink-900 hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="text-ink-500" aria-current="page">
              {it.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 no-underline hover:text-ink-900 hover:underline">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}

export function Stat({ value, label, sub }: { value: ReactNode; label: string; sub?: ReactNode; accent?: boolean }) {
  return (
    <div>
      <p className="tnum font-display text-[28px] font-semibold leading-none text-ink-900">{value}</p>
      <p className="mt-1.5 text-sm text-ink-600">{label}</p>
      {sub && <p className="mt-0.5 text-sm text-ink-500">{sub}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 border-l-2 border-error bg-error-bg px-3.5 py-2.5 text-sm font-medium text-error" role="alert">
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export function Notice({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: 'neutral' | 'forest' | 'gold' | 'info' | 'danger';
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: 'border-rule bg-sunk/50 text-ink-700',
    forest: 'border-ink-500/60 bg-sunk/50 text-ink-800',
    gold: 'border-ink-500/60 bg-sunk/50 text-ink-800',
    info: 'border-rule bg-sunk/50 text-ink-700',
    danger: 'border-error bg-error-bg text-error',
  } as const;
  return <div className={clsx('rounded-[4px] border px-3.5 py-2.5 text-sm leading-relaxed', tones[tone], className)}>{children}</div>;
}

export { categoryMeta };
