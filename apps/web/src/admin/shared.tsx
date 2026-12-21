import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';

export function AdminHeader({ kicker, title, body, actions }: { kicker?: string; title: ReactNode; body?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {kicker && <p className="kicker mb-1.5">{kicker}</p>}
        <h1 className="text-xl leading-tight text-forest-900 sm:text-xl">{title}</h1>
        {body && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-600">{body}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AField({ label, hint, error, required, optional, children, className }: { label: string; hint?: ReactNode; error?: string; required?: boolean; optional?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="label">
        {label} {required ? <span className="text-terracotta-600">*</span> : optional ? <span className="font-normal text-ink-400">(optional)</span> : null}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs leading-snug text-ink-500">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Pager({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-600">
      <span>
        Showing <span className="font-semibold text-forest-900">{offset + 1}–{Math.min(offset + limit, total)}</span> of <span className="font-semibold text-forest-900">{total.toLocaleString('en-IN')}</span>
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>
          <ChevronLeft size={14} /> Prev
        </button>
        <span className="px-2 font-medium">
          Page {page} / {pages}
        </span>
        <button type="button" className="btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(offset + limit)}>
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

export const ENTITY_STATUS: Record<string, { label: string; className: string }> = {
  published: { label: 'Published', className: 'bg-forest-100 text-forest-700 border-forest-500/30' },
  hidden: { label: 'Hidden', className: 'bg-gold-100 text-gold-700 border-gold-500/30' },
  archived: { label: 'Archived', className: 'bg-ivory-200 text-ink-600 border-ink-500/20' },
};

export function EntityStatusPill({ status }: { status: string }) {
  const meta = ENTITY_STATUS[status] ?? { label: status, className: 'bg-ivory-200 text-ink-700 border-ink-500/20' };
  return <span className={clsx('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold', meta.className)}>{meta.label}</span>;
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="card mb-4 flex flex-wrap items-end gap-3 p-3.5 sm:p-4">{children}</div>;
}

export function ThinLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-ink-500">{children}</span>;
}
