import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Flag, ImageIcon, Inbox, Search } from 'lucide-react';
import clsx from 'clsx';
import { aGet, errorMessage } from './api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { KIND_LABELS, fmtDateTime, fmtRelative, statusMeta } from '@/lib/format';
import { EmptyState, ErrorBlock, FormError, LoadingBlock, Spinner } from '@/components/ui';
import { AdminHeader, Pager } from './shared';

interface SubmissionItem {
  id: string; reference_code: string; kind: string; kind_label: string; status: string; title: string; subtitle: string; summary: string;
  submitter_name: string | null; duplicate_score: number | null; photo_count: number; cover_url: string | null;
  created_at: string; reviewed_at: string | null; review_note: string | null;
  result: { type: string; institution_slug?: string; institution_name?: string; festival_slug?: string; festival_name?: string } | null;
}

interface ListResponse {
  total: number; limit: number; offset: number;
  counts: Record<string, number>;
  items: SubmissionItem[];
}

const STATUS_TABS: { value: string; label: string }[] = [
  { value: 'pending', label: 'Needs review' },
  { value: 'needs_info', label: 'Awaiting contributor' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

const LIMIT = 25;

export default function AdminSubmissions() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'pending';
  const kind = params.get('kind') ?? '';
  const flagged = params.get('flagged') === 'true';
  const offset = Math.max(0, Number(params.get('offset') ?? 0) || 0);
  const qParam = params.get('q') ?? '';

  const [query, setQuery] = useState(qParam);
  const debounced = useDebounced(query.trim(), 350);
  const [coverFailed, setCoverFailed] = useState<Record<string, boolean>>({});

  useEffect(() => { setQuery(qParam); /* sync when URL changes externally */ }, [qParam]);

  const patch = (next: Record<string, string | null>, resetOffset = true) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) {
        if (v === null || v === '') p.delete(k); else p.set(k, v);
      }
      if (resetOffset) p.delete('offset');
      return p;
    }, { replace: true });
  };

  // push debounced search into URL
  useEffect(() => {
    if (debounced !== qParam) patch({ q: debounced || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const { data, loading, error, reload } = useAsync(
    () => aGet<ListResponse>('/submissions', { status, kind: kind || undefined, flagged: flagged ? 'true' : undefined, q: debounced || undefined, limit: LIMIT, offset }),
    [status, kind, flagged, debounced, offset],
  );

  const counts = data?.counts ?? {};
  const tabCount = (v: string): number => {
    if (v === 'pending') return (counts.pending ?? 0) + (counts.needs_info ?? 0);
    if (v === 'all') return Object.values(counts).reduce((a, b) => a + b, 0);
    return counts[v] ?? 0;
  };
  const hasFilters = Boolean(kind || flagged || debounced);

  return (
    <div>
      <AdminHeader
        kicker="Moderation"
        title="Community contributions"
        body="Nothing is published automatically. Open a submission to check its details, sources, duplicate matches and photos before deciding."
      />

      {/* Status tabs */}
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Submission status">
        {STATUS_TABS.map((t) => {
          const active = status === t.value;
          const n = tabCount(t.value);
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => patch({ status: t.value === 'pending' ? null : t.value })}
              className={clsx(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition',
                active ? 'border-forest-800 bg-forest-800 text-ivory-50' : 'border-forest-900/12 bg-ivory-50 text-ink-700 hover:border-forest-800/35',
              )}
            >
              {t.label}
              <span className={clsx('rounded-full px-1.5 py-0.5 font-sans text-xs leading-none', active ? 'bg-ivory-50/20 text-ivory-50' : 'bg-ivory-200 text-ink-600')}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <label className="relative min-w-[210px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input !py-2 !pl-9 !text-xs" placeholder="Search by name, reference code…" aria-label="Search submissions" />
        </label>
        <select value={kind} onChange={(e) => patch({ kind: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by type">
          <option value="">All types</option>
          {Object.entries(KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button
          type="button"
          onClick={() => patch({ flagged: flagged ? null : 'true' })}
          aria-pressed={flagged}
          className={clsx('inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition', flagged ? 'border-gold-500 bg-gold-100 text-gold-700' : 'border-forest-900/12 bg-ivory-50/70 text-ink-600 hover:border-forest-900/25')}
        >
          <Flag size={14} /> Possible duplicates
        </button>
        {(hasFilters || status !== 'pending') && (
          <button type="button" onClick={() => { setParams(new URLSearchParams(), { replace: true }); }} className="btn-ghost btn-sm">
            Reset filters
          </button>
        )}
        <button type="button" onClick={reload} className="btn-ghost btn-sm ml-auto" disabled={loading}>
          {loading ? <Spinner className="!size-3.5" /> : null} Refresh
        </button>
      </div>

      {error && <div className="mb-4"><FormError message={errorMessage(error)} /></div>}

      {loading && !data && <LoadingBlock label="Loading submissions…" />}

      {data && data.items.length === 0 && (
        <EmptyState
          icon={<Inbox size={20} />}
          title={hasFilters ? 'No submissions match these filters' : status === 'pending' ? 'Nothing waiting for review' : 'No submissions here yet'}
          body={status === 'pending' && !hasFilters ? 'When someone suggests a temple, festival, date or correction it will land here for review.' : 'Try another status tab or clear the filters.'}
        />
      )}

      {data && data.items.length > 0 && (
        <div className={clsx('card overflow-hidden transition', loading && 'opacity-60')}>
          <ul className="divide-y divide-forest-900/[0.07]">
            {data.items.map((s) => {
              const sm = statusMeta(s.status);
              const flaggedRow = s.duplicate_score !== null && s.duplicate_score >= 0.62;
              return (
                <li key={s.id}>
                  <Link to={`/admin/submissions/${s.id}`} className="flex items-start gap-3.5 px-4 py-3.5 no-underline transition hover:bg-ivory-100/70 sm:px-5">
                    <div className="hidden h-[62px] w-[84px] shrink-0 overflow-hidden rounded-xl border border-forest-900/10 bg-ivory-200 sm:block">
                      {s.cover_url && !coverFailed[s.id] ? (
                        <img src={s.cover_url} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setCoverFailed((m) => ({ ...m, [s.id]: true }))} />
                      ) : (
                        <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-semibold text-ink-400">
                          {s.photo_count > 0 ? <><ImageIcon size={16} /> {s.photo_count}</> : (s.kind === 'institution' ? 'Temple / church' : s.kind === 'festival' ? 'Festival' : s.kind === 'festival_update' ? 'Dates' : 'Correction')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold leading-snug text-forest-900">{s.title}</span>
                        {flaggedRow && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-gold-500/35 bg-gold-100 px-2 py-0.5 text-xs font-bold text-gold-700">
                            <AlertTriangle size={11} /> {Math.round((s.duplicate_score ?? 0) * 100)}% similar
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-600">
                        <span className="font-semibold text-forest-800">{s.kind_label}</span>
                        {s.summary ? <>, {s.summary}</> : null}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-500">
                        <span className="font-sans">{s.reference_code}</span>, {fmtRelative(s.created_at)}
                        {s.submitter_name ? `, from ${s.submitter_name}` : ''}
                        {s.photo_count > 0 ? `, ${s.photo_count} photo${s.photo_count === 1 ? '' : 's'}` : ''}
                      </p>
                      {s.review_note && (s.status === 'needs_info' || s.status === 'rejected') && (
                        <p className="mt-1 line-clamp-2 text-xs italic text-ink-500">“{s.review_note}”</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sm.className}`}>{sm.label}</span>
                      <span className="hidden text-xs font-semibold text-forest-700 sm:inline-flex sm:items-center sm:gap-0.5">Review <ArrowUpRight size={13} /></span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {data && (
        <Pager
          total={data.total}
          limit={LIMIT}
          offset={offset}
          onChange={(next) => {
            patch({ offset: next > 0 ? String(next) : null }, false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
      {data && data.items.length > 0 && (
        <p className="mt-3 text-xs text-ink-500">Newest first, times shown in your local timezone{data.items[0] ? `, latest ${fmtDateTime(data.items[0].created_at)}` : ''}</p>
      )}
    </div>
  );
}
