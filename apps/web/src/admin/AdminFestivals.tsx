import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { aGet, errorMessage } from './api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { publicGet } from '@/lib/api';
import { CATEGORY_META, CATEGORY_OPTIONS, fmtDateShort, fmtRange } from '@/lib/format';
import type { Category, Division } from '@/lib/types';
import { CategoryBadge, EmptyState, FormError, LoadingBlock, Spinner } from '@/components/ui';
import { AdminHeader, EntityStatusPill, Pager } from './shared';

interface AdminFestivalItem {
  id: string; slug: string; name: string; name_local: string | null; category: Category; status: string; last_verified_at: string | null;
  institution: { id: string; name: string; slug: string; type: string };
  district: { name: string; slug: string };
  edition_count: number; next_start: string | null; next_end: string | null; last_start: string | null; thumb: string | null;
}

const LIMIT = 25;

export default function AdminFestivals() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const district = params.get('district') ?? '';
  const category = params.get('category') ?? '';
  const offset = Math.max(0, Number(params.get('offset') ?? 0) || 0);
  const qParam = params.get('q') ?? '';

  const [query, setQuery] = useState(qParam);
  const debounced = useDebounced(query.trim(), 350);
  useEffect(() => { setQuery(qParam); }, [qParam]);

  const patch = (next: Record<string, string | null>, keepOffset = false) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) { if (v === null || v === '') p.delete(k); else p.set(k, v); }
      if (!keepOffset) p.delete('offset');
      return p;
    }, { replace: true });
  };
  useEffect(() => {
    if (debounced !== qParam) patch({ q: debounced || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const divisions = useAsync(() => publicGet<{ districts: Division[] }>('/geo/divisions'), []);
  const { data, loading, error, reload } = useAsync(
    () => aGet<{ total: number; limit: number; offset: number; items: AdminFestivalItem[] }>('/festivals', {
      status: status || undefined, district: district || undefined, category: category || undefined, q: debounced || undefined, limit: LIMIT, offset,
    }),
    [status, district, category, debounced, offset],
  );
  const hasFilters = Boolean(status || district || category || debounced);

  return (
    <div>
      <AdminHeader
        kicker="Dataset management"
        title="Festivals &amp; editions"
        body="Each festival belongs to one institution and holds one edition per year. Dates are stored per edition with their own source, never carried over from a previous year."
        actions={<Link to="/admin/festivals/new" className="btn-primary btn-sm no-underline"><Plus size={15} /> New festival</Link>}
      />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input !py-2 !pl-9 !text-xs" placeholder="Search festival or institution…" aria-label="Search festivals" />
        </label>
        <select value={category} onChange={(e) => patch({ category: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by tradition">
          <option value="">All traditions</option>
          {CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={district} onChange={(e) => patch({ district: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by district">
          <option value="">All districts</option>
          {(divisions.data?.districts ?? []).map((d) => <option key={d.id} value={d.slug}>{d.name}</option>)}
        </select>
        <select value={status} onChange={(e) => patch({ status: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by status">
          <option value="">Active (published + hidden)</option>
          <option value="published">Published only</option>
          <option value="hidden">Hidden only</option>
          <option value="archived">Archived only</option>
          <option value="all">Everything</option>
        </select>
        {(hasFilters || offset > 0) && <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="btn-ghost btn-sm">Reset</button>}
        <button type="button" onClick={reload} className="btn-ghost btn-sm ml-auto" disabled={loading}>{loading ? <Spinner className="!size-3.5" /> : null} Refresh</button>
      </div>

      {error && <div className="mb-4"><FormError message={errorMessage(error)} /></div>}
      {loading && !data && <LoadingBlock label="Loading festivals…" />}
      {data && data.items.length === 0 && (
        <EmptyState icon={<CalendarDays size={20} />} title="No festivals match" body={hasFilters ? 'Try clearing some filters or searching for a different name.' : 'No festivals have been added yet.'} action={<Link to="/admin/festivals/new" className="btn-primary btn-sm no-underline"><Plus size={14} /> New festival</Link>} />
      )}

      {data && data.items.length > 0 && (
        <div className={clsx('card overflow-hidden transition', loading && 'opacity-60')}>
          <ul className="divide-y divide-forest-900/[0.07]">
            {data.items.map((f) => (
              <li key={f.id}>
                <Link to={`/admin/festivals/${f.id}`} className="flex items-center gap-3.5 px-4 py-3 no-underline transition hover:bg-ivory-100/70 sm:px-5">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-forest-900/10 bg-ivory-200">
                    {f.thumb ? <img src={f.thumb} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full w-full place-items-center text-ink-500"><CalendarDays size={18} /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate text-sm font-bold text-forest-900">{f.name}</span>
                      <CategoryBadge category={f.category} size="xs" />
                      {f.status !== 'published' && <EntityStatusPill status={f.status} />}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-500">
                      {f.institution.name}, {f.district.name}, {f.edition_count} edition{f.edition_count === 1 ? '' : 's'}
                      {f.last_verified_at ? '' : ', not yet verified'}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block">
                    {f.next_start && f.next_end ? (
                      <>
                        <span className="block text-xs font-bold uppercase tracking-[0.1em] text-ink-400">Next edition</span>
                        <span className="block text-xs font-bold text-forest-800">{fmtRange(f.next_start, f.next_end)}</span>
                      </>
                    ) : f.last_start ? (
                      <>
                        <span className="block text-xs font-bold uppercase tracking-[0.1em] text-ink-400">Latest past</span>
                        <span className="block text-xs font-semibold text-ink-600">{fmtDateShort(f.last_start)}</span>
                      </>
                    ) : (
                      <span className="text-xs text-ink-400">No editions</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && <Pager total={data.total} limit={LIMIT} offset={offset} onChange={(next) => { patch({ offset: next > 0 ? String(next) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
    </div>
  );
}
