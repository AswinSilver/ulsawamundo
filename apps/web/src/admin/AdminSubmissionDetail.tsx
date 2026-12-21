import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, ArrowUpRight, CheckCircle2, Copy, ExternalLink, FileText, HelpCircle, ImageOff, MapPin, ShieldAlert, XCircle,
} from 'lucide-react';
import clsx from 'clsx';
import { aGet, aSend, errorMessage } from './api';
import { useAsync } from '@/lib/hooks';
import { CATEGORY_META, KIND_LABELS, fmtBytes, fmtDateShort, fmtDateTime, fmtRange, googleMapsPlaceUrl, statusMeta } from '@/lib/format';
import { CategoryBadge, ErrorBlock, FormError, LoadingBlock, Notice, Spinner, TypeBadge } from '@/components/ui';
import { AField, AdminHeader } from './shared';

interface SubPhoto {
  id: string; original_name: string | null; mime: string; size_bytes: number; width: number | null; height: number | null;
  status: string; created_at: string; thumb: string; medium: string; full: string;
}
interface DuplicateMatch {
  kind: 'institution' | 'festival'; id: string; slug: string; name: string; type?: string; district_name?: string | null;
  institution_name?: string | null; latitude?: number | null; longitude?: number | null; distance_m?: number | null;
  name_similarity: number; score: number;
}
interface SubmissionRow {
  id: string; reference_code: string; kind: string; kind_label: string; status: string; payload: Record<string, any>;
  submitter_name: string | null; submitter_contact: string | null; duplicate_score: number | null; review_note: string | null;
  created_at: string; reviewed_at: string | null; updated_at: string;
  result_institution_id: string | null; result_festival_id: string | null; result_edition_id: string | null;
}
interface DetailResponse {
  submission: SubmissionRow;
  photos: SubPhoto[];
  duplicate_matches: DuplicateMatch[];
  current: any;
  pending_same_target: number;
}
interface ReviewResponse {
  ok: boolean; status: string; photos_published?: number;
  result?: { institution_id?: string | null; institution_slug?: string | null; festival_id?: string | null; festival_slug?: string | null; edition_id?: string | null; edition_year?: number | null };
}

const CHANGE_LABELS: Record<string, string> = {
  name: 'Name', name_local: 'Name in Malayalam', denomination: 'Denomination / tradition', address: 'Address / locality',
  description: 'Description', history: 'History & tradition', website: 'Website', phone: 'Phone', latitude: 'Latitude', longitude: 'Longitude',
  category: 'Tradition / category', main_day_rule: 'How the main day is fixed',
  start_date: 'Start date', end_date: 'End date', main_day: 'Main day', notes: 'Notes',
};

function val(v: unknown): string {
  if (v === null || v === undefined || v === '') return '–';
  return String(v);
}

function dateOrDash(v: unknown): string {
  if (!v) return '–';
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? fmtDateShort(s) : String(v);
}

function Row({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={clsx('grid gap-1 py-2.5 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-4', wide && 'sm:grid-cols-1')}>
      <dt className="text-xs font-bold uppercase tracking-[0.1em] text-ink-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm leading-relaxed text-ink-800">{children}</dd>
    </div>
  );
}

function PrettyText({ text }: { text: unknown }) {
  const s = typeof text === 'string' ? text.trim() : '';
  if (!s) return <span className="text-ink-400">–</span>;
  return (
    <div className="space-y-2">
      {s.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  );
}

function ProgrammeList({ items }: { items: any[] }) {
  if (!Array.isArray(items) || items.length === 0) return <span className="text-ink-400">None listed</span>;
  return (
    <ul className="space-y-2">
      {items.map((p, i) => (
        <li key={i} className="rounded-xl border border-forest-900/10 bg-ivory-50/70 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {p.date && <span className="rounded-md bg-forest-800 px-1.5 py-0.5 font-sans text-xs font-bold text-ivory-50">{fmtDateShort(String(p.date).slice(0, 10))}</span>}
            {p.time && <span className="rounded-md bg-ivory-200 px-1.5 py-0.5 font-sans text-xs font-bold text-ink-700">{p.time}</span>}
            <span className="text-sm font-bold text-forest-900">{p.title}</span>
          </div>
          {p.description && <p className="mt-1 text-xs leading-relaxed text-ink-600">{p.description}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function AdminSubmissionDetail() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useAsync(() => aGet<DetailResponse>(`/submissions/${id}`), [id]);

  const [note, setNote] = useState('');
  const [acting, setActing] = useState<'approve' | 'reject' | 'needs_info' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewResult, setReviewResult] = useState<ReviewResponse | null>(null);
  const [photoDecisions, setPhotoDecisions] = useState<Record<string, 'approve' | 'reject'>>({});
  const [mergeInto, setMergeInto] = useState('');
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const sub = data?.submission;
  const kind = sub?.kind ?? '';
  const payload = sub?.payload ?? {};

  // Reset local state when a different submission loads
  useEffect(() => {
    if (!data) return;
    const p = data.submission.payload ?? {};
    const initial: Record<string, string> = {};
    if (data.submission.kind === 'institution' || data.submission.kind === 'festival') {
      const keys = ['name', 'address', 'description', 'latitude', 'longitude'];
      for (const k of keys) {
        if (data.submission.kind === 'institution' || k === 'name') initial[k] = p[k] === null || p[k] === undefined ? '' : String(p[k]);
      }
      if (data.submission.kind === 'festival' && p.place && typeof p.place === 'object') {
        initial['place.name'] = p.place.name == null ? '' : String(p.place.name);
        initial['place.address'] = p.place.address == null ? '' : String(p.place.address);
        initial['place.latitude'] = p.place.latitude == null ? '' : String(p.place.latitude);
        initial['place.longitude'] = p.place.longitude == null ? '' : String(p.place.longitude);
      }
    }
    setOverrides(initial);
    setNote('');
    setActionError(null);
    setReviewResult(null);
    setMergeInto('');
    setPhotoDecisions({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.submission.id]);

  const overridePayload = useMemo(() => {
    const out: Record<string, any> = {};
    if (!sub) return out;
    for (const [k, v] of Object.entries(overrides)) {
      if (k.startsWith('place.')) {
        const pk = k.slice(6);
        const orig = payload.place?.[pk] ?? '';
        if (v.trim() === String(orig).trim()) continue;
        if (pk === 'latitude' || pk === 'longitude') {
          const n = Number(v);
          if (v.trim() !== '' && Number.isFinite(n)) (out.place ??= {})[pk] = n;
        } else if (v.trim() !== '') {
          (out.place ??= {})[pk] = v.trim();
        }
        continue;
      }
      const original = payload[k] === null || payload[k] === undefined ? '' : String(payload[k]);
      if (v.trim() === original.trim()) continue;
      if (k === 'latitude' || k === 'longitude') {
        const n = Number(v);
        if (v.trim() !== '' && Number.isFinite(n)) out[k] = n;
      } else {
        out[k] = v.trim();
      }
    }
    return out;
  }, [overrides, payload, sub]);

  if (loading && !data) return <LoadingBlock label="Opening submission…" />;
  if (error || !data || !sub) return <div><Link to="/admin/submissions" className="btn-ghost btn-sm mb-4 no-underline"><ArrowLeft size={15} /> Back to queue</Link><ErrorBlock error={error ?? new Error('Submission not found')} onRetry={reload} /></div>;

  const sm = statusMeta(sub.status);
  const current = data.current ?? {};
  const pendingPhotos = data.photos.filter((p) => p.status === 'pending');
  const duplicateFlagged = sub.duplicate_score !== null && sub.duplicate_score >= 0.62;
  const isMerging = kind === 'institution' && Boolean(mergeInto);
  const canApprove = sub.status !== 'approved';
  const hasOverrides = Object.keys(overridePayload).length > 0;
  const alreadyReviewed = sub.status === 'rejected' || sub.status === 'needs_info';

  const runReview = async (action: 'approve' | 'reject' | 'needs_info') => {
    setActionError(null);
    if (action === 'needs_info' && note.trim().length < 3) {
      setActionError('Add a short note explaining what information is needed. The contributor will see it.');
      return;
    }
    if (action === 'reject' && note.trim().length < 3) {
      if (!window.confirm('Reject without a note? The contributor will only see a general explanation. Adding a note is kinder and more useful.')) return;
    }
    if (action === 'approve' && Object.keys(overridePayload).length) {
      const lat = overridePayload.latitude;
      const lon = overridePayload.longitude;
      if (lat !== undefined && (!(Number(lat) >= 8 && Number(lat) <= 13))) { setActionError('Latitude must be between 8 and 13.'); return; }
      if (lon !== undefined && (!(Number(lon) >= 74.5 && Number(lon) <= 77.8))) { setActionError('Longitude must be between 74.5 and 77.8.'); return; }
      if (overridePayload.name !== undefined && String(overridePayload.name).trim().length < 2) { setActionError('Name is too short.'); return; }
      const pLat = overridePayload.place?.latitude;
      const pLon = overridePayload.place?.longitude;
      if (pLat !== undefined && (!(Number(pLat) >= 8 && Number(pLat) <= 13))) { setActionError('Place latitude must be between 8 and 13.'); return; }
      if (pLon !== undefined && (!(Number(pLon) >= 74.5 && Number(pLon) <= 77.8))) { setActionError('Place longitude must be between 74.5 and 77.8.'); return; }
      if (overridePayload.place?.name !== undefined && String(overridePayload.place.name).trim().length < 2) { setActionError('Place name is too short.'); return; }
    }
    setActing(action);
    try {
      const body: Record<string, unknown> = { action, note: note.trim() };
      if (action === 'approve') {
        const decisions = pendingPhotos.map((p) => ({ id: p.id, action: photoDecisions[p.id] ?? 'approve' }));
        if (decisions.length) body.photos = decisions;
        if (isMerging) body.merge_into_institution_id = mergeInto;
        else if (hasOverrides) body.overrides = overridePayload;
      }
      const res = await aSend<ReviewResponse>('POST', `/submissions/${sub.id}/review`, body);
      setReviewResult(res);
      setActing(null);
      setNote('');
      reload();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setActing(null);
      setActionError(errorMessage(err));
    }
  };

  const title = payload.name ?? payload.festival_name ?? payload.target_label ?? KIND_LABELS[sub.kind] ?? sub.kind_label;
  const decisionLocked = sub.status === 'approved';

  // ---- Kind-specific detail blocks ----
  const details = () => {
    if (kind === 'institution') {
      const lat = Number(payload.latitude); const lon = Number(payload.longitude);
      return (
        <dl className="divide-y divide-forest-900/[0.07]">
          <Row label="Name"><span className="font-bold text-forest-900">{val(payload.name)}</span>{payload.name_local ? <span className="ml-2 font-ml text-ink-600">{payload.name_local}</span> : null}</Row>
          <Row label="Type"><TypeBadge type={payload.type} />{payload.denomination ? <span className="ml-2 text-xs text-ink-600">{payload.denomination}</span> : null}</Row>
          <Row label="District / taluk">
            {val(payload.district_name)}{payload.taluk_name ? `, ${payload.taluk_name}` : <span className="text-ink-400">, taluk derived from pin on approval</span>}
            <span className="ml-2 text-xs text-ink-400">(ids: {val(payload.district_id)} / {val(payload.taluk_id)})</span>
          </Row>
          <Row label="Address">{val(payload.address)}</Row>
          <Row label="Map pin">
            <span className="font-sans text-xs">{Number.isFinite(lat) && Number.isFinite(lon) ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : '–'}</span>
            {Number.isFinite(lat) && Number.isFinite(lon) && (
              <a href={googleMapsPlaceUrl(lat, lon)} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-xs font-bold text-forest-700 no-underline hover:underline">
                Check on Google Maps <ExternalLink size={12} />
              </a>
            )}
          </Row>
          <Row label="Description"><PrettyText text={payload.description} /></Row>
          {payload.history && <Row label="History"><PrettyText text={payload.history} /></Row>}
          {payload.website && <Row label="Website"><a href={payload.website} target="_blank" rel="noreferrer" className="text-forest-700 underline">{payload.website}</a></Row>}
          {payload.phone && <Row label="Phone">{payload.phone}</Row>}
        </dl>
      );
    }
    if (kind === 'festival') {
      const place = payload.place && typeof payload.place === 'object' ? payload.place : null;
      const pLat = place ? Number(place.latitude) : NaN;
      const pLon = place ? Number(place.longitude) : NaN;
      return (
        <dl className="divide-y divide-forest-900/[0.07]">
          <Row label="Festival name"><span className="font-bold text-forest-900">{val(payload.name)}</span>{payload.name_local ? <span className="ml-2 font-ml text-ink-600">{payload.name_local}</span> : null}</Row>
          {place && !current.institution ? (
            <Row label="Place">
              <span className="font-bold text-forest-900">{val(place.name)}</span>
              <span className="ml-2 text-xs text-ink-500">
                {place.type === 'church' ? 'Church' : 'Temple'}, {val(place.district_name)}{place.taluk_name ? `, ${place.taluk_name}` : ''}
              </span>
              {place.address && <div className="mt-1 text-xs text-ink-600">{place.address}</div>}
              {Number.isFinite(pLat) && Number.isFinite(pLon) && (
                <div className="mt-1 flex flex-wrap items-center gap-2 font-sans text-xs text-ink-400">
                  {pLat.toFixed(6)}, {pLon.toFixed(6)}
                  <a href={googleMapsPlaceUrl(pLat, pLon)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-sans font-bold text-forest-700 no-underline hover:underline">
                    Check on Google Maps <ExternalLink size={11} />
                  </a>
                </div>
              )}
              <div className="mt-1 text-xs text-ink-400">New place. Approving creates this temple/church record too.</div>
            </Row>
          ) : (
            <Row label="Institution">
              {current.institution ? (
                <Link to={`/admin/institutions/${current.institution.id}`} className="font-semibold text-forest-800 underline">{current.institution.name}</Link>
              ) : val(payload.institution_name)}
              {payload.institution_name && current.institution && payload.institution_name !== current.institution.name ? <span className="text-ink-500"> (submitted as “{payload.institution_name}”)</span> : null}
            </Row>
          )}
          <Row label="Tradition"><CategoryBadge category={payload.category} /></Row>
          <Row label="Edition dates">
            <span className="font-bold text-forest-900">{fmtRange(payload.start_date, payload.end_date)}</span>
            {payload.main_day && <span className="ml-2 text-xs text-ink-600">Main day: {fmtDateShort(payload.main_day)}</span>}
            <span className="ml-2 rounded-full bg-ivory-200 px-2 py-0.5 font-sans text-xs font-bold text-ink-700">{String(payload.start_date ?? '').slice(0, 4)}</span>
          </Row>
          {payload.description && <Row label="Description"><PrettyText text={payload.description} /></Row>}
          {payload.main_day_rule && <Row label="Main-day rule">{payload.main_day_rule}</Row>}
          {Array.isArray(payload.programmes) && payload.programmes.length > 0 && <Row label="Programmes"><ProgrammeList items={payload.programmes} /></Row>}
        </dl>
      );
    }
    if (kind === 'festival_update') {
      const ex = current.edition;
      return (
        <>
          {data.pending_same_target > 0 && (
            <div className="mb-4"><Notice tone="gold"><strong>{data.pending_same_target} other pending submission{data.pending_same_target === 1 ? '' : 's'}</strong> for this same festival and year {data.pending_same_target === 1 ? 'is' : 'are'} waiting. Review them together to avoid conflicting dates.</Notice></div>
          )}
          <dl className="divide-y divide-forest-900/[0.07]">
            <Row label="Festival">
              {current.festival ? <span className="font-bold text-forest-900">{current.festival.name}</span> : val(payload.festival_name)}
              <span className="ml-2 text-xs text-ink-600">{current.festival?.institution_name}</span>
              {current.festival?.district_name && <span className="text-xs text-ink-500">, {current.festival.district_name}</span>}
            </Row>
            <Row label="Edition year"><span className="rounded-full bg-forest-800 px-2.5 py-0.5 font-sans text-xs font-bold text-ivory-50">{val(payload.year)}</span></Row>
            <Row label="Proposed dates">
              <span className="font-bold text-forest-900">{fmtRange(payload.start_date, payload.end_date)}</span>
              {payload.main_day && <span className="ml-2 text-xs text-ink-600">Main day: {fmtDateShort(payload.main_day)}</span>}
            </Row>
            <Row label="Currently on record">
              {ex ? (
                <span>
                  {fmtRange(ex.start_date, ex.end_date)}{ex.main_day ? `, main day ${fmtDateShort(ex.main_day)}` : ''}
                  <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-xs font-bold text-gold-700">Will be updated</span>
                </span>
              ) : (
                <span className="text-ink-500">No {val(payload.year)} edition is recorded yet. Approving creates it. <span className="rounded-full bg-forest-100 px-2 py-0.5 text-xs font-bold text-forest-700">New edition</span></span>
              )}
            </Row>
            <Row label="Notes from contributor"><PrettyText text={payload.notes} /></Row>
          </dl>
        </>
      );
    }
    // correction
    const changes: Record<string, unknown> = payload.changes ?? {};
    const keys = Object.keys(changes);
    return (
      <>
        {data.pending_same_target > 0 && (
          <div className="mb-4"><Notice tone="gold"><strong>{data.pending_same_target} other pending correction{data.pending_same_target === 1 ? '' : 's'}</strong> target{data.pending_same_target === 1 ? 's' : ''} the same record. Compare them before approving.</Notice></div>
        )}
        <div className="overflow-x-auto rounded-xl border border-forest-900/10">
          <table className="w-full min-w-[520px] border-collapse text-left text-xs">
            <thead className="bg-ivory-200/70 text-xs font-bold uppercase tracking-[0.12em] text-ink-500">
              <tr>
                <th className="px-3.5 py-2.5">Field</th>
                <th className="px-3.5 py-2.5">Currently on record</th>
                <th className="px-3.5 py-2.5">Proposed change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/[0.07]">
              {keys.map((k) => {
                const before = current[k];
                const after = changes[k];
                const isDate = k.endsWith('_date') || k === 'main_day';
                const fmt = (v: unknown) => (isDate ? dateOrDash(v) : val(v));
                return (
                  <tr key={k} className="align-top">
                    <td className="whitespace-nowrap px-3.5 py-3 text-xs font-bold text-ink-600">{CHANGE_LABELS[k] ?? k}</td>
                    <td className="max-w-[260px] break-words px-3.5 py-3 text-ink-500"><span className="line-through decoration-ink-400/60">{fmt(before)}</span></td>
                    <td className="max-w-[320px] break-words px-3.5 py-3 font-semibold text-forest-900">{k === 'category' ? <CategoryBadge category={String(after)} size="xs" /> : fmt(after)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <dl className="mt-4 divide-y divide-forest-900/[0.07]">
          <Row label="Target" wide>
            <span className="font-bold text-forest-900">
              {payload.target_label ?? (payload.target_type === 'institution' ? current.name : payload.target_type === 'festival' ? current.name : `${current.festival_name ?? ''} ${current.year ?? ''}`)}
            </span>
            <span className="ml-2 text-xs text-ink-500">({payload.target_type}{payload.target_type === 'edition' && current.festival_slug ? `, ${current.festival_slug}` : ''})</span>
          </Row>
          <Row label="Why"><PrettyText text={payload.reason} /></Row>
        </dl>
      </>
    );
  };

  const photoOutcome = (p: SubPhoto): 'approve' | 'reject' => photoDecisions[p.id] ?? 'approve';
  const rejectedPhotoCount = pendingPhotos.filter((p) => photoOutcome(p) === 'reject').length;

  return (
    <div>
      <Link to="/admin/submissions" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700 no-underline hover:underline">
        <ArrowLeft size={15} /> Back to moderation queue
      </Link>

      <AdminHeader
        kicker={`${sub.kind_label}, ${sub.reference_code}`}
        title={String(title)}
        body={(
          <span className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sm.className}`}>{sm.label}</span>
            <span>Submitted {fmtDateTime(sub.created_at)}</span>
            {sub.submitter_name && <span>by <strong className="text-forest-900">{sub.submitter_name}</strong></span>}
            {sub.reviewed_at && sub.status !== 'pending' && <span>reviewed {fmtDateTime(sub.reviewed_at)}</span>}
          </span>
        )}
      />

      {reviewResult && (
        <div className="mb-5">
          <Notice tone="forest">
            <p className="flex items-center gap-1.5 font-bold">
              {reviewResult.status === 'approved' ? <CheckCircle2 size={16} /> : reviewResult.status === 'needs_info' ? <HelpCircle size={16} /> : <XCircle size={16} />}
              {reviewResult.status === 'approved' ? 'Approved. The contribution is now in the atlas.' : reviewResult.status === 'needs_info' ? 'Marked as needing more information.' : 'Submission rejected.'}
            </p>
            {reviewResult.status === 'approved' && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {reviewResult.result?.festival_id && (
                  <span className="text-xs">Photos published: <strong>{reviewResult.photos_published ?? 0}</strong></span>
                )}
                {reviewResult.result?.institution_id && (
                  <Link to={`/admin/institutions/${reviewResult.result.institution_id}`} className="btn-primary btn-sm no-underline">Open institution <ArrowUpRight size={13} /></Link>
                )}
                {reviewResult.result?.festival_id && (
                  <Link to={`/admin/festivals/${reviewResult.result.festival_id}`} className="btn-primary btn-sm no-underline">Open festival <ArrowUpRight size={13} /></Link>
                )}
                {reviewResult.result?.institution_slug && (
                  <a href={`/institutions/${reviewResult.result.institution_slug}`} target="_blank" rel="noreferrer" className="btn-outline btn-sm no-underline">View public page <ExternalLink size={13} /></a>
                )}
                {reviewResult.result?.festival_slug && (
                  <a href={`/festivals/${reviewResult.result.festival_slug}`} target="_blank" rel="noreferrer" className="btn-outline btn-sm no-underline">View public festival <ExternalLink size={13} /></a>
                )}
              </div>
            )}
          </Notice>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        {/* Left: content */}
        <div className="min-w-0 space-y-5">
          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg text-forest-900"><FileText size={17} className="text-gold-600" /> Submitted details</h2>
              <span className="font-sans text-xs text-ink-400">{sub.kind_label}</span>
            </div>
            {details()}
            {(payload.source_note || payload.contact) && (
              <div className="mt-4 grid gap-3 rounded-xl border border-forest-900/[0.08] bg-ivory-100/60 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-500">Contributor&apos;s source / note</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-700">{payload.source_note || '–'}</p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-500">Contact for follow-up <span className="font-normal normal-case tracking-normal text-ink-400">(never public)</span></p>
                  <p className="mt-1 break-words text-xs leading-relaxed text-ink-700">{payload.contact || sub.submitter_contact || '–'}</p>
                  {sub.submitter_name && <p className="mt-1 text-xs text-ink-500">Name: {sub.submitter_name}</p>}
                </div>
              </div>
            )}
          </section>

          {/* Photos (festival submissions only) */}
          {(kind === 'festival' || kind === 'festival_update' || data.photos.length > 0) && (
          <section className="card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg text-forest-900"><ShieldAlert size={17} className="text-gold-600" /> Photos ({data.photos.length})</h2>
              {pendingPhotos.length > 0 && !decisionLocked && (
                <span className="text-xs text-ink-500">{pendingPhotos.length} awaiting decision, {rejectedPhotoCount > 0 ? `${rejectedPhotoCount} to decline` : 'all set to publish'}</span>
              )}
            </div>
            {data.photos.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-forest-900/15 px-4 py-8 text-center text-xs text-ink-500">
                <ImageOff size={20} /> No photos were attached to this submission.
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.photos.map((p) => {
                    const outcome = photoOutcome(p);
                    const pending = p.status === 'pending';
                    return (
                      <figure key={p.id} className={clsx('overflow-hidden rounded-2xl border bg-ivory-50/70', pending && !decisionLocked && outcome === 'reject' ? 'border-terracotta-500/50' : 'border-forest-900/10')}>
                        <a href={p.full} target="_blank" rel="noreferrer" className="group relative block aspect-[4/3] overflow-hidden bg-ivory-200" title="Open full size in a new tab">
                          <img src={p.medium} alt={p.original_name ?? 'Submitted photo'} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" loading="lazy" />
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-forest-950/70 px-2 py-0.5 text-xs font-semibold text-ivory-50"><ExternalLink size={11} /> Full size</span>
                        </a>
                        <figcaption className="space-y-2 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-ink-700">{p.original_name ?? 'photo'}</span>
                            <span className={clsx('rounded-full border px-2 py-0.5 text-xs font-bold',
                              p.status === 'approved' ? 'border-forest-500/30 bg-forest-100 text-forest-700' : p.status === 'rejected' ? 'border-terracotta-500/30 bg-terracotta-100 text-terracotta-700' : 'border-gold-500/30 bg-gold-100 text-gold-700')}>
                              {p.status === 'approved' ? 'Published' : p.status === 'rejected' ? 'Not published' : 'Pending'}
                            </span>
                          </div>
                          <p className="font-sans text-xs text-ink-400">{p.width ?? '?'}×{p.height ?? '?'}, {fmtBytes(p.size_bytes)}, {p.mime.replace('image/', '').toUpperCase()}</p>
                          {pending && !decisionLocked && (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button type="button" onClick={() => setPhotoDecisions((m) => ({ ...m, [p.id]: 'approve' }))} aria-pressed={outcome === 'approve'} className={clsx('rounded-lg border px-2 py-1.5 text-xs font-bold transition', outcome === 'approve' ? 'border-forest-700 bg-forest-700 text-ivory-50' : 'border-forest-900/12 text-ink-600 hover:border-forest-700/40')}>
                                Publish photo
                              </button>
                              <button type="button" onClick={() => setPhotoDecisions((m) => ({ ...m, [p.id]: 'reject' }))} aria-pressed={outcome === 'reject'} className={clsx('rounded-lg border px-2 py-1.5 text-xs font-bold transition', outcome === 'reject' ? 'border-terracotta-600 bg-terracotta-600 text-ivory-50' : 'border-forest-900/12 text-ink-600 hover:border-terracotta-500/50')}>
                                Do not publish
                              </button>
                            </div>
                          )}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-ink-500">
                  Photos are re-encoded to WebP with EXIF/location metadata stripped. Declined photos are deleted with the submission; published photos appear on the festival page with a community-contribution credit.
                </p>
              </>
            )}
          </section>
          )}
        </div>

        {/* Right: decision column */}
        <div className="min-w-0 space-y-5">
          {/* Decision */}
          <section className="card overflow-hidden border-forest-800/25">
            <div className="border-b border-forest-900/[0.08] bg-forest-950 px-5 py-3.5 text-ivory-50">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold-300">Moderator decision</p>
              <p className="mt-1 text-xs text-ivory-100/75">
                {decisionLocked ? 'This submission has been approved and applied.' : sub.status === 'pending' ? 'Check the details and sources, then publish or respond.' : 'This submission was previously marked. You can still re-review it.'}
              </p>
            </div>

            {decisionLocked ? (
              <div className="space-y-3 p-5 text-sm text-ink-600">
                <p className="flex items-center gap-2 font-bold text-forest-900"><CheckCircle2 size={17} className="text-forest-700" /> Approved {sub.reviewed_at ? fmtDateTime(sub.reviewed_at) : ''}</p>
                {sub.review_note && <p className="rounded-xl bg-ivory-100 px-3.5 py-2.5">Note: “{sub.review_note}”</p>}
                <div className="flex flex-wrap gap-2">
                  {sub.result_institution_id && <Link to={`/admin/institutions/${sub.result_institution_id}`} className="btn-primary btn-sm no-underline">Institution record</Link>}
                  {sub.result_festival_id && <Link to={`/admin/festivals/${sub.result_festival_id}`} className="btn-primary btn-sm no-underline">Festival record</Link>}
                </div>
              </div>
            ) : (
              <div className="space-y-4 p-5">
                {alreadyReviewed && (
                  <Notice tone={sub.status === 'needs_info' ? 'info' : 'danger'}>
                    Previously {sub.status === 'needs_info' ? 'marked as needing more information' : 'rejected'}{sub.review_note ? <> with note: “{sub.review_note}”</> : ''}.
                  </Notice>
                )}

                {/* Overrides / merge */}
                {kind === 'institution' && data.duplicate_matches.filter((m) => m.kind === 'institution').length > 0 && (
                  <div className="rounded-xl border border-gold-500/30 bg-gold-100/40 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-gold-700"><Copy size={14} /> Looks like an existing institution?</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-600">Instead of creating a duplicate, approve the submission to merge it into an existing record (its name and details are left untouched).</p>
                    <select value={mergeInto} onChange={(e) => setMergeInto(e.target.value)} className="input mt-2.5 !py-2 !text-xs">
                      <option value="">No, create a new institution</option>
                      {data.duplicate_matches.filter((m) => m.kind === 'institution').map((m) => (
                        <option key={m.id} value={m.id}>Merge into: {m.name}{m.district_name ? ` (${m.district_name})` : ''}, {Math.round(m.score * 100)}%</option>
                      ))}
                    </select>
                  </div>
                )}

                {!isMerging && (kind === 'institution' || kind === 'festival') && (
                  <details className="group rounded-xl border border-forest-900/10 bg-ivory-50 open:bg-ivory-50/70" open={hasOverrides || undefined}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-forest-900">
                      <span>Adjust before publishing {hasOverrides && <span className="ml-1 rounded-full bg-gold-100 px-2 py-0.5 text-xs text-gold-700">{Object.keys(overridePayload).length} edited</span>}</span>
                      <span className="text-xs font-semibold text-ink-400 group-open:hidden">Optional</span>
                    </summary>
                    <div className="space-y-3 border-t border-forest-900/[0.07] p-3.5">
                      <AField label={kind === 'festival' ? 'Ulsavam name' : 'Name'}><input value={overrides.name ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, name: e.target.value }))} className="input !py-2 !text-xs" maxLength={140} /></AField>
                      {kind === 'institution' && (
                        <>
                          <AField label="Address / locality"><input value={overrides.address ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, address: e.target.value }))} className="input !py-2 !text-xs" maxLength={300} /></AField>
                          <div className="grid grid-cols-2 gap-2.5">
                            <AField label="Latitude"><input value={overrides.latitude ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, latitude: e.target.value }))} className="input !py-2 font-sans !text-xs" inputMode="decimal" /></AField>
                            <AField label="Longitude"><input value={overrides.longitude ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, longitude: e.target.value }))} className="input !py-2 font-sans !text-xs" inputMode="decimal" /></AField>
                          </div>
                          <AField label="Description"><textarea value={overrides.description ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, description: e.target.value }))} className="input min-h-[90px] !text-xs" maxLength={3000} /></AField>
                        </>
                      )}
                      {kind === 'festival' && payload.place && (
                        <>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <AField label="Place name"><input value={overrides['place.name'] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, 'place.name': e.target.value }))} className="input !py-2 !text-xs" maxLength={120} /></AField>
                            <AField label="Address / locality"><input value={overrides['place.address'] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, 'place.address': e.target.value }))} className="input !py-2 !text-xs" maxLength={300} /></AField>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <AField label="Latitude"><input value={overrides['place.latitude'] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, 'place.latitude': e.target.value }))} className="input !py-2 font-sans !text-xs" inputMode="decimal" /></AField>
                            <AField label="Longitude"><input value={overrides['place.longitude'] ?? ''} onChange={(e) => setOverrides((o) => ({ ...o, 'place.longitude': e.target.value }))} className="input !py-2 font-sans !text-xs" inputMode="decimal" /></AField>
                          </div>
                        </>
                      )}
                      <p className="text-xs leading-relaxed text-ink-500">Edited values replace what the contributor sent when this submission is approved.</p>
                    </div>
                  </details>
                )}

                {isMerging && (
                  <Notice tone="gold">Approving will not create a new institution. The existing record is kept as it is.</Notice>
                )}

                <AField label="Note (shown to the contributor on the status page)" error={undefined}>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="input min-h-[92px] !text-xs"
                    maxLength={1000}
                    placeholder="Optional for approval or rejection. Required when asking for more information. Say exactly what is missing."
                  />
                </AField>

                {actionError && <FormError message={actionError} />}

                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => runReview('approve')} disabled={acting !== null} className="btn-primary w-full !py-3">
                    {acting === 'approve' ? <Spinner /> : <CheckCircle2 size={17} />}
                    {acting === 'approve' ? 'Publishing…' : isMerging ? 'Approve & merge into existing' : pendingPhotos.length > 0 ? `Approve & publish (${pendingPhotos.length - rejectedPhotoCount}/${pendingPhotos.length} photos)` : 'Approve & publish'}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => runReview('needs_info')} disabled={acting !== null} className="btn-outline !py-2.5 !text-xs">
                      {acting === 'needs_info' ? <Spinner /> : <HelpCircle size={15} />} Needs more info
                    </button>
                    <button type="button" onClick={() => runReview('reject')} disabled={acting !== null} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-terracotta-500/40 bg-ivory-50/70 px-3 py-2.5 text-xs font-bold text-terracotta-700 transition hover:bg-terracotta-100 disabled:opacity-60">
                      {acting === 'reject' ? <Spinner /> : <XCircle size={15} />} Reject
                    </button>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-ink-500">
                  Approving publishes immediately and is recorded in the audit log with your account. Rejecting discards staged photos. Asking for more info keeps the submission in the queue until re-reviewed.
                </p>
              </div>
            )}
          </section>

          {/* Duplicate matches */}
          <section className="card p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-base text-forest-900">Duplicate check</h2>
              {sub.duplicate_score !== null && (
                <span className={clsx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold', duplicateFlagged ? 'border-gold-500/35 bg-gold-100 text-gold-700' : 'border-forest-900/10 bg-ivory-100 text-ink-600')}>
                  {duplicateFlagged && <AlertTriangle size={11} />} {Math.round(sub.duplicate_score * 100)}% top match
                </span>
              )}
            </div>
            {data.duplicate_matches.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-500">No similar published or hidden record was found near this name or location.</p>
            ) : (
              <ul className="space-y-2">
                {data.duplicate_matches.map((m) => (
                  <li key={`${m.kind}-${m.id}`} className="rounded-xl border border-forest-900/10 bg-ivory-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-forest-900">{m.name}</p>
                        <p className="mt-0.5 text-xs text-ink-500">
                          {m.kind === 'institution' ? 'Temple / church' : 'Festival'}
                          {m.kind === 'institution' ? (m.district_name ? `, ${m.district_name}` : '') : (m.institution_name ? `, ${m.institution_name}` : '')}
                          {typeof m.distance_m === 'number' ? `, ${m.distance_m < 1000 ? `${m.distance_m} m` : `${(m.distance_m / 1000).toFixed(1)} km`} away` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-ivory-200 px-2 py-0.5 font-sans text-xs font-bold text-ink-700">{Math.round(m.score * 100)}%</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={`/${m.kind === 'institution' ? 'institutions' : 'festivals'}/${m.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-forest-700 underline">
                        View public page <ExternalLink size={11} />
                      </a>
                      <Link to={`/admin/${m.kind === 'institution' ? 'institutions' : 'festivals'}/${m.id}`} className="inline-flex items-center gap-1 text-xs font-bold text-forest-700 underline">
                        Open in admin <ArrowUpRight size={11} />
                      </Link>
                      {m.kind === 'institution' && typeof m.latitude === 'number' && typeof m.longitude === 'number' && (
                        <a href={googleMapsPlaceUrl(m.latitude, m.longitude)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-forest-700 underline">
                          <MapPin size={11} /> Maps
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {kind === 'festival' && data.duplicate_matches.length > 0 && (
              <p className="mt-3 text-xs leading-relaxed text-ink-500">If the festival already exists, reject this submission and add the year&apos;s edition to the existing festival instead (or ask the contributor to send a date update).</p>
            )}
            {kind === 'institution' && data.duplicate_matches.length > 0 && (
              <p className="mt-3 text-xs leading-relaxed text-ink-500">If it is truly the same place, choose “Merge into…” above before approving so the submission is applied to the existing record.</p>
            )}
          </section>

          {/* Meta */}
          <section className="card p-5 text-xs text-ink-600">
            <p className="eyebrow mb-2">Record</p>
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-3"><dt>Reference</dt><dd className="font-sans font-semibold text-forest-900">{sub.reference_code}</dd></div>
              <div className="flex justify-between gap-3"><dt>Received</dt><dd>{fmtDateTime(sub.created_at)}</dd></div>
              {sub.reviewed_at && <div className="flex justify-between gap-3"><dt>Last reviewed</dt><dd>{fmtDateTime(sub.reviewed_at)}</dd></div>}
              <div className="flex justify-between gap-3"><dt>Category</dt><dd>{CATEGORY_META[payload.category as keyof typeof CATEGORY_META]?.label ?? (kind === 'correction' ? `${payload.target_type} correction` : KIND_LABELS[kind] ?? kind)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
