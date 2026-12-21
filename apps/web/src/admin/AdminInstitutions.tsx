import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Images, Landmark, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { aGet, errorMessage } from './api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { publicGet } from '@/lib/api';
import { fmtDateShort } from '@/lib/format';
import type { Division, TalukDivision } from '@/lib/types';
import { EmptyState, ErrorBlock, FormError, LoadingBlock, Spinner, TypeBadge } from '@/components/ui';
import { AdminHeader, EntityStatusPill, Pager } from './shared';

interface AdminInstitutionItem {
  id: string; slug: string; name: string; name_local: string | null; type: string; denomination: string | null;
  address: string | null; status: string; source: string; wikidata_qid: string | null; osm_id: string | null;
  verified_at: string | null; created_at: string;
  district: { id: number; slug: string; name: string }; taluk: { id: number; name: string } | null;
  latitude: number; longitude: number; festival_count: number; photo_count: number; thumb: string | null; next_start: string | null;
}

const LIMIT = 30;

export default function AdminInstitutions() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const district = params.get('district') ?? '';
  const taluk = params.get('taluk') ?? '';
  const type = params.get('type') ?? '';
  const source = params.get('source') ?? '';
  const festivals = params.get('festivals') ?? '';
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

  const divisions = useAsync(() => publicGet<{ districts: Division[]; taluks: TalukDivision[] }>('/geo/divisions'), []);
  const taluks = useMemo(() => {
    const d = divisions.data?.districts.find((x) => x.slug === district);
    return d ? (divisions.data?.taluks ?? []).filter((t) => t.district_id === d.id).sort((a, b) => a.name.localeCompare(b.name)) : [];
  }, [divisions.data, district]);

  const { data, loading, error, reload } = useAsync(
    () => aGet<{ total: number; limit: number; offset: number; items: AdminInstitutionItem[] }>('/institutions', {
      status: status || undefined, district: district || undefined, taluk: taluk || undefined, type: type || undefined, source: source || undefined,
      has_festivals: festivals === 'with' ? 'true' : undefined, no_festivals: festivals === 'without' ? 'true' : undefined,
      q: debounced || undefined, limit: LIMIT, offset,
    }),
    [status, district, taluk, type, source, festivals, debounced, offset],
  );

  const hasFilters = Boolean(status || district || taluk || type || source || festivals || debounced);

  return (
    <div>
      <AdminHeader
        kicker="Dataset management"
        title="Institutions"
        body="Every temple and church in the atlas, including hidden and archived records. Open a record to edit details, reassign district or taluk, and manage photos."
        actions={<Link to="/admin/institutions/new" className="btn-primary btn-sm no-underline"><Plus size={15} /> New institution</Link>}
      />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input !py-2 !pl-9 !text-xs" placeholder="Search name or slug…" aria-label="Search institutions" />
        </label>
        <select value={district} onChange={(e) => patch({ district: e.target.value || null, taluk: null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by district">
          <option value="">All districts</option>
          {(divisions.data?.districts ?? []).map((d) => <option key={d.id} value={d.slug}>{d.name}</option>)}
        </select>
        <select value={taluk} onChange={(e) => patch({ taluk: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by taluk" disabled={!district}>
          <option value="">All taluks</option>
          {taluks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={type} onChange={(e) => patch({ type: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by type">
          <option value="">Temples &amp; churches</option>
          <option value="temple">Temples</option>
          <option value="church">Churches</option>
        </select>
        <select value={festivals} onChange={(e) => patch({ festivals: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by festival coverage">
          <option value="">Any festival coverage</option>
          <option value="with">Has festivals</option>
          <option value="without">No festivals yet</option>
        </select>
        <select value={source} onChange={(e) => patch({ source: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by source">
          <option value="">Any source</option>
          <option value="osm">OpenStreetMap</option>
          <option value="osm+wikidata">OSM + Wikidata</option>
          <option value="wikidata">Wikidata</option>
          <option value="community">Community</option>
          <option value="admin">Moderator</option>
        </select>
        <select value={status} onChange={(e) => patch({ status: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by status">
          <option value="">Active (published + hidden)</option>
          <option value="published">Published only</option>
          <option value="hidden">Hidden only</option>
          <option value="archived">Archived only</option>
          <option value="all">Everything</option>
        </select>
        {(hasFilters || offset > 0) && (
          <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="btn-ghost btn-sm">Reset</button>
        )}
        <button type="button" onClick={reload} className="btn-ghost btn-sm ml-auto" disabled={loading}>{loading ? <Spinner className="!size-3.5" /> : null} Refresh</button>
      </div>

      {error && <div className="mb-4"><FormError message={errorMessage(error)} /></div>}
      {loading && !data && <LoadingBlock label="Loading institutions…" />}

      {data && data.items.length === 0 && (
        <EmptyState icon={<Landmark size={20} />} title="No institutions match" body={hasFilters ? 'Try clearing some filters or searching for a different name.' : 'No institutions exist yet.'} />
      )}

      {data && data.items.length > 0 && (
        <div className={clsx('card overflow-hidden transition', loading && 'opacity-60')}>
          <ul className="divide-y divide-forest-900/[0.07]">
            {data.items.map((i) => (
              <li key={i.id}>
                <Link to={`/admin/institutions/${i.id}`} className="flex items-center gap-3.5 px-4 py-3 no-underline transition hover:bg-ivory-100/70 sm:px-5">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-forest-900/10 bg-ivory-200">
                    {i.thumb ? <img src={i.thumb} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full w-full place-items-center text-ink-400"><Landmark size={18} /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate text-sm font-bold text-forest-900">{i.name}</span>
                      <TypeBadge type={i.type} className="!px-2 !py-0.5 !text-xs" />
                      {i.status !== 'published' && <EntityStatusPill status={i.status} />}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-500">
                      {i.taluk ? `${i.taluk.name}, ` : ''}{i.district.name}, {i.source}
                      {i.festival_count > 0 ? `, ${i.festival_count} festival${i.festival_count === 1 ? '' : 's'}` : ', no festivals yet'}
                      {i.photo_count > 0 ? `, ${i.photo_count} photo${i.photo_count === 1 ? '' : 's'}` : ''}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right sm:block">
                    {i.next_start ? (
                      <>
                        <span className="block text-xs font-bold uppercase tracking-[0.1em] text-ink-400">Next edition</span>
                        <span className="block text-xs font-bold text-forest-800">{fmtDateShort(i.next_start)}</span>
                      </>
                    ) : i.festival_count > 0 ? (
                      <span className="text-xs text-ink-400">No upcoming edition</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && (
        <Pager total={data.total} limit={LIMIT} offset={offset} onChange={(next) => { patch({ offset: next > 0 ? String(next) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      )}
      {data && data.items.length > 0 && data.items.some((i) => i.photo_count > 0) && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-500"><Images size={12} /> Photos shown are the primary published images from the media library.</p>
      )}
    </div>
  );
}
