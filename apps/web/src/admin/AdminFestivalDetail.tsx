import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive, ArrowLeft, CalendarDays, CheckCircle2, Copy, ExternalLink, ImagePlus, PencilLine, Plus, Save, Search, ShieldCheck, Trash2, X,
} from 'lucide-react';
import clsx from 'clsx';
import { aGet, aPostForm, aSend, errorDetails, errorMessage } from './api';
import { useAsync, useDebounced } from '@/lib/hooks';
import { CATEGORY_META, CATEGORY_OPTIONS, fmtDateShort, fmtDateTime, fmtRange, parseDate, todayISO } from '@/lib/format';
import type { Category, Programme } from '@/lib/types';
import { CategoryBadge, CategorySymbol, EmptyState, ErrorBlock, FormError, LoadingBlock, Notice, Spinner } from '@/components/ui';
import { AField, AdminHeader, EntityStatusPill } from './shared';

interface AdminPhoto {
  id?: string; caption: string | null; attribution: string | null; license: string | null; source_url: string | null;
  width: number | null; height: number | null; thumb: string; medium: string; full: string;
  edition_id?: string | null; status?: string; created_at?: string;
}
interface EditionRow {
  id: string; festival_id: string; year: number; start_date: string; end_date: string; main_day: string | null;
  programmes: Programme[]; notes: string | null; source: string | null; source_url: string | null; last_verified_at: string | null;
}
interface FestivalDetail {
  festival: {
    id: string; slug: string; name: string; name_local: string | null; category: Category; description: string | null;
    main_day_rule: string | null; programmes: Programme[]; status: string; last_verified_at: string | null;
    institution: { id: string; name: string; slug: string; type: string }; district_name: string; created_at: string; updated_at: string;
  };
  editions: EditionRow[];
  photos: AdminPhoto[];
  institutions: { id: string; name: string; type: string }[];
}

interface InstChoice { id: string; name: string; type: string; district_name: string | null; status?: string }

const EMPTY_FEST = { name: '', name_local: '', category: 'ulsavam' as Category, description: '', main_day_rule: '', status: 'published' };

// ---------------------------------------------------------------------------
// Programmes editor (shared by festival & edition forms)
// ---------------------------------------------------------------------------
function ProgrammesEditor({ items, onChange, minDate, maxDate }: { items: Programme[]; onChange: (p: Programme[]) => void; minDate?: string; maxDate?: string }) {
  const set = (i: number, patch: Partial<Programme>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="label !mb-0">Programmes / highlights</span>
        <button type="button" onClick={() => onChange([...items, { date: '', time: '', title: '', description: '' }])} disabled={items.length >= 20} className="btn-outline btn-sm"><Plus size={13} /> Add row</button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-forest-900/15 px-3.5 py-3 text-xs text-ink-500">No programmes listed. Rows with a title are kept; date and time are optional.</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((p, i) => (
            <div key={i} className="rounded-xl border border-forest-900/10 bg-ivory-50/70 p-3">
              <div className="grid gap-2 sm:grid-cols-[138px_100px_minmax(0,1fr)_auto]">
                <input type="date" value={p.date ?? ''} min={minDate || undefined} max={maxDate || undefined} onChange={(e) => set(i, { date: e.target.value })} className="input !py-2 !text-xs" aria-label={`Programme ${i + 1} date`} />
                <input value={p.time ?? ''} onChange={(e) => set(i, { time: e.target.value })} className="input !py-2 !text-xs" maxLength={40} placeholder="Time" aria-label={`Programme ${i + 1} time`} />
                <input value={p.title} onChange={(e) => set(i, { title: e.target.value })} className="input !py-2 !text-xs" maxLength={120} placeholder="Title (required)" aria-label={`Programme ${i + 1} title`} />
                <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 transition hover:bg-terracotta-100 hover:text-terracotta-700" aria-label={`Remove programme ${i + 1}`}><Trash2 size={15} /></button>
              </div>
              <input value={p.description ?? ''} onChange={(e) => set(i, { description: e.target.value })} className="input mt-2.5 !py-2 !text-xs" maxLength={500} placeholder="Short description (optional)" aria-label={`Programme ${i + 1} description`} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Institution chooser (new festival)
// ---------------------------------------------------------------------------
function InstitutionChooser({ selected, onSelect, prefillId }: { selected: InstChoice | null; onSelect: (c: InstChoice | null) => void; prefillId: string | null }) {
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 300);
  const [prefillLoading, setPrefillLoading] = useState(Boolean(prefillId));
  const [prefillFailed, setPrefillFailed] = useState(false);

  useEffect(() => {
    if (!prefillId || selected) { setPrefillLoading(false); return; }
    let alive = true;
    setPrefillLoading(true);
    aGet<{ institution: { id: string; name: string; type: string; district: { name: string }; status: string } }>(`/institutions/${prefillId}`)
      .then((d) => { if (alive) onSelect({ id: d.institution.id, name: d.institution.name, type: d.institution.type, district_name: d.institution.district.name, status: d.institution.status }); })
      .catch(() => { if (alive) { setPrefillFailed(true); setPrefillLoading(false); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillId]);

  const results = useAsync(
    () => (q.length >= 2 ? aGet<{ items: { id: string; name: string; type: string; status: string; district: { name: string }; taluk: { name: string } | null }[] }>('/institutions', { q, limit: 8 }) : Promise.resolve(null)),
    [q],
  );

  if (selected) {
    return (
      <div>
        <span className="label">Institution <span className="text-terracotta-600">*</span></span>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-forest-800/30 bg-forest-100/50 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-forest-900">{selected.name}</p>
            <p className="text-xs text-ink-600">{selected.type === 'church' ? 'Church' : 'Temple'}{selected.district_name ? `, ${selected.district_name}` : ''}{selected.status && selected.status !== 'published' ? `, ${selected.status}` : ''}</p>
          </div>
          <button type="button" onClick={() => onSelect(null)} className="btn-ghost btn-sm shrink-0">Change</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <span className="label">Institution <span className="text-terracotta-600">*</span></span>
      {prefillLoading ? (
        <div className="flex items-center gap-2 rounded-xl border border-forest-900/10 bg-ivory-100/50 px-4 py-3 text-xs text-ink-500"><Spinner className="text-forest-700" /> Loading the institution…</div>
      ) : (
        <>
          {prefillFailed && <div className="mb-2"><Notice tone="gold">The linked institution could not be loaded. Search for it below.</Notice></div>}
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} className="input !pl-9" placeholder="Search by temple or church name (at least 2 letters)…" />
          </label>
          {q.length >= 2 && (
            <div className="mt-2 overflow-hidden rounded-xl border border-forest-900/10 bg-ivory-50">
              {results.loading && !results.data ? (
                <p className="flex items-center gap-2 px-4 py-3 text-xs text-ink-500"><Spinner className="text-forest-700" /> Searching…</p>
              ) : results.data?.items.length ? (
                <ul className="divide-y divide-forest-900/[0.07]">
                  {results.data.items.map((i) => (
                    <li key={i.id}>
                      <button type="button" onClick={() => onSelect({ id: i.id, name: i.name, type: i.type, district_name: i.district.name, status: i.status })} className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition hover:bg-ivory-100">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-forest-900">{i.name}</span>
                          <span className="block truncate text-xs text-ink-500">{i.taluk ? `${i.taluk.name}, ` : ''}{i.district.name}{i.status !== 'published' ? `, ${i.status}` : ''}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3 text-xs text-ink-600">No institution matches “{q}”. <Link to="/admin/institutions/new" className="font-semibold text-forest-700 underline">Create it first</Link>.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function AdminFestivalDetail() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const prefillInstitution = params.get('institution');

  const detail = useAsync(() => (id && id !== 'new' ? aGet<FestivalDetail>(`/festivals/${id}`) : Promise.resolve(null)), [id]);

  const [inst, setInst] = useState<InstChoice | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FEST });
  const [baseline, setBaseline] = useState({ ...EMPTY_FEST });
  const [baseProgrammes, setBaseProgrammes] = useState<Programme[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const f = detail.data?.festival;
    if (!f || loadedId === f.id) return;
    const next = { name: f.name, name_local: f.name_local ?? '', category: f.category, description: f.description ?? '', main_day_rule: f.main_day_rule ?? '', status: f.status };
    setForm(next); setBaseline(next);
    setBaseProgrammes(f.programmes ?? []);
    setProgrammes(f.programmes ?? []);
    setInst({ id: f.institution.id, name: f.institution.name, type: f.institution.type, district_name: f.district_name });
    setLoadedId(f.id);
  }, [detail.data, loadedId]);

  const dirty = JSON.stringify({ ...form, programmes: cleanProgrammes(programmes) }) !== JSON.stringify({ ...baseline, programmes: cleanProgrammes(baseProgrammes) });

  const set = (patch: Partial<typeof EMPTY_FEST>) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrors({}); setFormError(null); setNotice(null);
    if (!inst) { setFormError('Choose the institution that hosts this festival.'); return; }
    const payload = {
      name: form.name, name_local: form.name_local || null, category: form.category, description: form.description || null,
      main_day_rule: form.main_day_rule || null, status: form.status as 'published' | 'hidden' | 'archived',
      programmes: cleanProgrammes(programmes),
    };
    setSaving(true);
    try {
      if (isNew) {
        const res = await aSend<{ id: string; slug: string }>('POST', '/festivals', { ...payload, institution_id: inst.id });
        navigate(`/admin/festivals/${res.id}`, { replace: true });
        return;
      }
      await aSend('PATCH', `/festivals/${id}`, payload);
      setNotice('Festival saved.');
      setBaseline(form); setBaseProgrammes(programmes);
      detail.reload();
    } catch (err) {
      setErrors(errorDetails(err)); setFormError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const markVerified = async () => {
    if (!id) return;
    setVerifying(true); setFormError(null); setNotice(null);
    try { await aSend('PATCH', `/festivals/${id}`, { verified: true }); setNotice('Verification date refreshed to now.'); detail.reload(); }
    catch (err) { setFormError(errorMessage(err)); }
    finally { setVerifying(false); }
  };

  const archive = async () => {
    if (!id) return;
    if (!window.confirm('Archive this festival? It will be removed from the public site. Editions and photos are kept.')) return;
    setArchiving(true); setFormError(null); setNotice(null);
    try { await aSend('DELETE', `/festivals/${id}`); setNotice('Festival archived.'); detail.reload(); }
    catch (err) { setFormError(errorMessage(err)); }
    finally { setArchiving(false); }
  };

  if (!isNew && detail.loading && !detail.data) return <LoadingBlock label="Opening festival…" />;
  if (!isNew && detail.error) return <div><Link to="/admin/festivals" className="btn-ghost btn-sm mb-4 no-underline"><ArrowLeft size={15} /> Back to festivals</Link><ErrorBlock error={detail.error} onRetry={detail.reload} /></div>;

  const f = detail.data?.festival;
  const editions = detail.data?.editions ?? [];
  const photos = detail.data?.photos ?? [];
  const publicHref = f ? `/festivals/${f.slug}` : null;

  return (
    <div>
      <Link to="/admin/festivals" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700 no-underline hover:underline">
        <ArrowLeft size={15} /> Back to festivals
      </Link>

      <AdminHeader
        kicker={isNew ? 'New record' : `Festival, ${CATEGORY_META[form.category]?.label ?? form.category}`}
        title={isNew ? 'Add a festival' : form.name || f?.name || 'Festival'}
        body={isNew
          ? 'A festival belongs to an existing institution. After creating it, add its first year-specific edition with announced dates and a source.'
          : (
            <span className="flex flex-wrap items-center gap-2">
              <CategoryBadge category={form.category} size="xs" />
              <EntityStatusPill status={f?.status ?? form.status} />
              <span className="font-sans text-xs text-ink-500">/{f?.slug}</span>
              <span className="text-xs">{f?.institution.name}, {f?.district_name}</span>
            </span>
          )}
        actions={publicHref ? <a href={publicHref} target="_blank" rel="noreferrer" className="btn-outline btn-sm no-underline">Public page <ExternalLink size={13} /></a> : undefined}
      />

      {notice && <div className="mb-4"><Notice tone="forest">{notice}</Notice></div>}
      {formError && <div className="mb-4"><FormError message={formError} /></div>}

      <form onSubmit={save} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-lg text-forest-900">Festival details</h2>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <AField label="Festival name" required error={errors.name}><input value={form.name} onChange={(e) => set({ name: e.target.value })} className="input" maxLength={140} /></AField>
                <AField label="Name in Malayalam" optional error={errors.name_local}><input value={form.name_local} onChange={(e) => set({ name_local: e.target.value })} className="input font-ml" maxLength={160} /></AField>
              </div>

              {isNew ? (
                <InstitutionChooser selected={inst} onSelect={setInst} prefillId={prefillInstitution} />
              ) : f ? (
                <div>
                  <span className="label">Institution</span>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-forest-900/10 bg-ivory-100/60 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-forest-900">{f.institution.name}</p>
                      <p className="text-xs text-ink-600">{f.institution.type === 'church' ? 'Church' : 'Temple'}, {f.district_name}</p>
                    </div>
                    <Link to={`/admin/institutions/${f.institution.id}`} className="btn-ghost btn-sm shrink-0 no-underline">Open institution</Link>
                  </div>
                  <p className="mt-1 text-xs text-ink-500">The hosting institution is fixed after creation. Move the festival by creating it under the correct institution and archiving this one.</p>
                </div>
              ) : null}

              <div>
                <span className="label">Tradition / category <span className="text-terracotta-600">*</span></span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_OPTIONS.map((c) => {
                    const on = form.category === c.value;
                    return (
                      <button key={c.value} type="button" onClick={() => set({ category: c.value })} aria-pressed={on} className={clsx('chip transition', on && 'chip-active')}>
                        <CategorySymbol category={c.value} size={12} /> {c.label}
                      </button>
                    );
                  })}
                </div>
                {errors.category && <span className="field-error">{errors.category}</span>}
              </div>

              <AField label="Description" optional error={errors.description} hint="What happens, who takes part, and what makes the festival distinctive. Leave blank only if unknown. Better to add a sourced description.">
                <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} className="input min-h-[130px]" maxLength={6000} />
              </AField>
              <AField label="How the main day is fixed" optional error={errors.main_day_rule} hint="e.g. 'Thiruvonam in the Malayalam month of Chingam'. The rule stays the same each year even though the Gregorian date moves.">
                <input value={form.main_day_rule} onChange={(e) => set({ main_day_rule: e.target.value })} className="input" maxLength={240} />
              </AField>
              <ProgrammesEditor items={programmes} onChange={setProgrammes} />
            </div>
          </section>

          {!isNew && f && (
            <EditionsSection festivalId={f.id} editions={editions} defaultProgrammes={f.programmes ?? []} onChanged={detail.reload} />
          )}

          {!isNew && f && (
            <FestivalPhotosSection festivalId={f.id} photos={photos} editions={editions} onChanged={detail.reload} />
          )}
        </div>

        {/* Right rail */}
        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <section className="card p-5">
            <h2 className="mb-3 text-base text-forest-900">Publishing</h2>
            <AField label="Status" error={errors.status}>
              <select value={form.status} onChange={(e) => set({ status: e.target.value })} className="input">
                <option value="published">Published (visible publicly)</option>
                <option value="hidden">Hidden (admin only)</option>
                <option value="archived">Archived (withdrawn)</option>
              </select>
            </AField>
            {!isNew && f && (
              <p className="mt-3 text-xs text-ink-500">
                {f.last_verified_at ? `Last verified ${fmtDateTime(f.last_verified_at)}` : 'Dates have not been verified yet.'}, {editions.length} edition{editions.length === 1 ? '' : 's'}
              </p>
            )}
            <button type="submit" className="btn-primary mt-4 w-full" disabled={saving || (!isNew && !dirty)}>
              {saving ? <Spinner /> : <Save size={16} />} {saving ? 'Saving…' : isNew ? 'Create festival' : dirty ? 'Save changes' : 'No unsaved changes'}
            </button>
            {dirty && !isNew && (
              <button type="button" onClick={() => { setForm(baseline); setProgrammes(baseProgrammes); setErrors({}); setFormError(null); }} className="btn-ghost btn-sm mt-2 w-full">Discard unsaved edits</button>
            )}
            {!isNew && (
              <button type="button" onClick={markVerified} disabled={verifying} className="btn-outline btn-sm mt-2 w-full">
                {verifying ? <Spinner /> : <ShieldCheck size={14} />} Mark festival details verified now
              </button>
            )}
          </section>

          {!isNew && f && f.status !== 'archived' && (
            <section className="card border-terracotta-500/25 p-5">
              <h2 className="flex items-center gap-1.5 text-base text-forest-900"><Archive size={15} className="text-terracotta-600" /> Danger zone</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-600">Archiving removes the festival and all its editions from the public site. Records and photos are kept.</p>
              <button type="button" onClick={archive} disabled={archiving} className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-terracotta-500/40 bg-ivory-50/70 px-3 py-2.5 text-xs font-bold text-terracotta-700 transition hover:bg-terracotta-100 disabled:opacity-60">
                {archiving ? <Spinner /> : <Archive size={15} />} Archive festival
              </button>
            </section>
          )}

          <section className="card p-5 text-xs leading-relaxed text-ink-600">
            <p className="font-bold text-forest-900">Dates are never carried forward</p>
            <p className="mt-1.5">Each year gets its own edition with its own start date, end date, main day and source. If the next year has not been announced, leave it empty. The public page says “Dates awaited”.</p>
          </section>
        </aside>
      </form>
    </div>
  );
}

function cleanProgrammes(list: Programme[]): Programme[] {
  return list
    .filter((p) => (p.title ?? '').trim().length >= 2)
    .map((p) => ({ date: p.date || null, time: (p.time ?? '').trim(), title: p.title.trim(), description: (p.description ?? '').trim() }));
}

// ---------------------------------------------------------------------------
// Editions
// ---------------------------------------------------------------------------
interface EditionFormState { year: string; start_date: string; end_date: string; main_day: string; notes: string; source: string; source_url: string; programmes: Programme[] }
const EMPTY_EDITION: EditionFormState = { year: '', start_date: '', end_date: '', main_day: '', notes: '', source: '', source_url: '', programmes: [] };

function EditionsSection({ festivalId, editions, defaultProgrammes, onChanged }: { festivalId: string; editions: EditionRow[]; defaultProgrammes: Programme[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<EditionFormState>({ ...EMPTY_EDITION });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const sorted = useMemo(() => [...editions].sort((a, b) => b.start_date.localeCompare(a.start_date)), [editions]);
  const set = (patch: Partial<EditionFormState>) => setForm((f) => ({ ...f, ...patch }));

  const startNew = () => {
    setEditing('new'); setErrors({}); setFormError(null);
    setForm({ ...EMPTY_EDITION, programmes: defaultProgrammes.map((p) => ({ ...p })) });
    window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };
  const startEdit = (e: EditionRow) => {
    setEditing(e.id); setErrors({}); setFormError(null);
    setForm({ year: String(e.year), start_date: e.start_date, end_date: e.end_date, main_day: e.main_day ?? '', notes: e.notes ?? '', source: e.source ?? '', source_url: e.source_url ?? '', programmes: (e.programmes ?? []).map((p) => ({ ...p })) });
    window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
  };

  const save = async () => {
    setErrors({}); setFormError(null); setSaving(true);
    const payload = {
      year: Number(form.year), start_date: form.start_date, end_date: form.end_date, main_day: form.main_day || null,
      notes: form.notes || null, source: form.source || null, source_url: form.source_url || null, programmes: cleanProgrammes(form.programmes),
    };
    try {
      if (editing === 'new') await aSend('POST', `/festivals/${festivalId}/editions`, payload);
      else await aSend('PATCH', `/editions/${editing}`, payload);
      setEditing(null); setForm({ ...EMPTY_EDITION });
      onChanged();
    } catch (err) { setErrors(errorDetails(err)); setFormError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  const remove = async (e: EditionRow) => {
    if (!window.confirm(`Delete the ${e.year} edition (${fmtRange(e.start_date, e.end_date)})? This cannot be undone.`)) return;
    setDeleting(e.id); setFormError(null);
    try { await aSend('DELETE', `/editions/${e.id}`); if (editing === e.id) setEditing(null); onChanged(); }
    catch (err) { setFormError(errorMessage(err)); }
    finally { setDeleting(null); }
  };

  // Keep year in sync with the start date so the edition always matches its year.
  useEffect(() => {
    if (form.start_date && form.start_date.slice(0, 4) !== form.year) setForm((f) => ({ ...f, year: f.start_date.slice(0, 4) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.start_date]);

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg text-forest-900"><CalendarDays size={17} className="text-gold-600" /> Editions by year ({editions.length})</h2>
          <p className="mt-0.5 text-xs text-ink-500">One row per year with that year&apos;s real dates and the source they were checked against.</p>
        </div>
        <button type="button" onClick={startNew} className="btn-primary btn-sm" disabled={editing === 'new'}><Plus size={14} /> Add edition</button>
      </div>

      {formError && <div className="mb-3"><FormError message={formError} /></div>}

      {/* Editor */}
      {editing !== null && (
        <div ref={panelRef} className="mb-4 scroll-mt-6 rounded-2xl border border-gold-500/35 bg-gold-100/25 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-bold text-forest-900"><PencilLine size={15} className="text-gold-600" /> {editing === 'new' ? 'New edition' : `Edit ${form.year} edition`}</p>
            <button type="button" onClick={() => { setEditing(null); setErrors({}); setFormError(null); }} className="btn-ghost btn-sm"><X size={14} /> Close</button>
          </div>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <AField label="Year" required error={errors.year} hint="Auto-set from the start date">
                <input type="number" value={form.year} onChange={(e) => set({ year: e.target.value })} className="input !py-2 !text-sm" min={1900} max={2200} />
              </AField>
              <AField label="Start date" required error={errors.start_date}>
                <input type="date" value={form.start_date} onChange={(e) => set({ start_date: e.target.value })} className="input !py-2 !text-sm" />
              </AField>
              <AField label="End date" required error={errors.end_date}>
                <input type="date" value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} className="input !py-2 !text-sm" min={form.start_date || undefined} />
              </AField>
              <AField label="Main day" optional error={errors.main_day}>
                <input type="date" value={form.main_day} onChange={(e) => set({ main_day: e.target.value })} className="input !py-2 !text-sm" min={form.start_date || undefined} max={form.end_date || undefined} />
              </AField>
            </div>
            {form.start_date && form.end_date && form.end_date >= form.start_date && (
              <p className="text-xs font-semibold text-forest-800">
                {fmtRange(form.start_date, form.end_date)} ({Math.round(((parseDate(form.end_date)?.getTime() ?? 0) - (parseDate(form.start_date)?.getTime() ?? 0)) / 86400000) + 1} days){form.main_day ? `, main day ${fmtDateShort(form.main_day)}` : ''}
                {startAndEndYears(form.start_date, form.end_date)}
              </p>
            )}
            {errors._form && <span className="field-error">{errors._form}</span>}
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)]">
              <AField label="Notes about this edition" optional error={errors.notes} hint="e.g. 'Dates announced by the temple committee'; changes from previous years.">
                <textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} className="input min-h-[74px] !text-xs" maxLength={1500} />
              </AField>
              <div className="space-y-3">
                <AField label="Source" optional error={errors.source} hint="Where the dates were verified.">
                  <input value={form.source} onChange={(e) => set({ source: e.target.value })} className="input !py-2 !text-xs" maxLength={200} placeholder="e.g. Temple committee notice" />
                </AField>
                <AField label="Source URL" optional error={errors.source_url}>
                  <input value={form.source_url} onChange={(e) => set({ source_url: e.target.value })} className="input !py-2 !text-xs" maxLength={400} placeholder="https://…" />
                </AField>
              </div>
            </div>
            <ProgrammesEditor items={form.programmes} onChange={(p) => set({ programmes: p })} minDate={form.start_date || undefined} maxDate={form.end_date || undefined} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              {defaultProgrammes.length > 0 && (
                <button type="button" onClick={() => set({ programmes: defaultProgrammes.map((p) => ({ ...p })) })} className="btn-ghost btn-sm"><Copy size={13} /> Copy the festival&apos;s default programmes</button>
              )}
              <button type="button" onClick={save} disabled={saving} className="btn-primary btn-sm ml-auto">
                {saving ? <Spinner /> : <Save size={14} />} {saving ? 'Saving…' : editing === 'new' ? 'Create edition' : 'Save edition'}
              </button>
            </div>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyState icon={<CalendarDays size={20} />} title="No editions recorded" body="Until a year-specific edition is added, the public page shows “Dates awaited” rather than guessing." action={<button type="button" onClick={startNew} className="btn-primary btn-sm"><Plus size={14} /> Add the first edition</button>} />
      ) : (
        <ul className="space-y-2.5">
          {sorted.map((e) => {
            const past = e.end_date < todayISO();
            return (
              <li key={e.id} className={clsx('rounded-2xl border p-3.5 sm:p-4', editing === e.id ? 'border-gold-500/50 bg-gold-100/20' : 'border-forest-900/10 bg-ivory-50/60', past && editing !== e.id && 'bg-ivory-100/50')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={clsx('grid h-12 w-12 shrink-0 place-items-center rounded-xl font-sans text-xs font-bold', past ? 'bg-ivory-200 text-ink-600' : 'bg-forest-800 text-ivory-50')}>{e.year}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug text-forest-900">
                        {fmtRange(e.start_date, e.end_date)}
                        {e.main_day && <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-xs font-bold text-gold-700">Main day {fmtDateShort(e.main_day)}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-500">
                        {past ? 'Past edition' : 'Upcoming edition'}
                        {e.source ? `, Source: ${e.source}` : ', No source recorded'}
                        {e.source_url && <>, <a href={e.source_url} target="_blank" rel="noreferrer" className="font-semibold text-forest-700 underline">link</a></>}
                      </p>
                      {e.notes && <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-ink-600">{e.notes}</p>}
                      {Array.isArray(e.programmes) && e.programmes.length > 0 && (
                        <p className="mt-1 text-xs text-ink-500">{e.programmes.length} programme{e.programmes.length === 1 ? '' : 's'} listed{e.last_verified_at ? `, verified ${fmtDateShort(e.last_verified_at)}` : ''}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => startEdit(e)} className="btn-outline btn-sm"><PencilLine size={13} /> Edit</button>
                    <button type="button" onClick={() => remove(e)} disabled={deleting !== null} className="inline-flex items-center gap-1 rounded-xl border border-terracotta-500/35 bg-ivory-50/70 px-2.5 py-1.5 text-xs font-bold text-terracotta-700 transition hover:bg-terracotta-100 disabled:opacity-60" aria-label={`Delete ${e.year} edition`}>
                      {deleting === e.id ? <Spinner /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function startAndEndYears(start: string, end: string): string {
  const a = start.slice(0, 4); const b = end.slice(0, 4);
  return a !== b ? `, spans ${a}–${b} (kept under ${a})` : '';
}

// ---------------------------------------------------------------------------
// Festival photos
// ---------------------------------------------------------------------------
function FestivalPhotosSection({ festivalId, photos, editions, onChanged }: { festivalId: string; photos: AdminPhoto[]; editions: EditionRow[]; onChanged: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState('');
  const [attribution, setAttribution] = useState('');
  const [license, setLicense] = useState('');
  const [editionId, setEditionId] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sortedEditions = useMemo(() => [...editions].sort((a, b) => b.year - a.year), [editions]);

  const upload = async () => {
    if (!files.length) { setError('Choose at least one JPEG, PNG or WebP image (max 8 MB each).'); return; }
    setBusy('upload'); setError(null);
    try {
      const fd = new FormData();
      for (const f of files) fd.append('photos', f, f.name);
      fd.set('caption', caption); fd.set('attribution', attribution); fd.set('license', license);
      if (editionId) fd.set('edition_id', editionId);
      await aPostForm(`/festivals/${festivalId}/photos`, fd);
      setFiles([]); setCaption(''); setAttribution(''); setLicense(''); setEditionId('');
      if (fileRef.current) fileRef.current.value = '';
      onChanged();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const patchPhoto = async (photoId: string, body: Record<string, unknown>, key: string) => {
    setBusy(key); setError(null);
    try { await aSend('PATCH', `/festival-photos/${photoId}`, body); onChanged(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  };
  const removePhoto = async (photo: AdminPhoto) => {
    if (!photo.id) return;
    if (!window.confirm('Delete this photo permanently? Its stored files are removed too.')) return;
    setBusy(`del-${photo.id}`); setError(null);
    try { await aSend('DELETE', `/festival-photos/${photo.id}`); onChanged(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg text-forest-900"><ImagePlus size={17} className="text-gold-600" /> Festival photos ({photos.length})</h2>
      {error && <div className="mb-3"><FormError message={error} /></div>}
      <div className="rounded-2xl border border-forest-900/10 bg-ivory-100/50 p-4">
        <p className="text-xs font-bold text-forest-900">Upload photos</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-500">JPEG, PNG or WebP, up to 6 files and 8 MB each. Re-encoded to WebP with thumbnails and metadata stripped.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <AField label="Caption" optional><input value={caption} onChange={(e) => setCaption(e.target.value)} className="input !py-2 !text-xs" maxLength={200} /></AField>
          <AField label="Attribution"><input value={attribution} onChange={(e) => setAttribution(e.target.value)} className="input !py-2 !text-xs" maxLength={200} placeholder="ULSAVAM KERALA" /></AField>
          <AField label="Licence" optional><input value={license} onChange={(e) => setLicense(e.target.value)} className="input !py-2 !text-xs" maxLength={80} /></AField>
          <AField label="Edition" optional>
            <select value={editionId} onChange={(e) => setEditionId(e.target.value)} className="input !py-2 !text-xs">
              <option value="">Any / general</option>
              {sortedEditions.map((e) => <option key={e.id} value={e.id}>{e.year}, {fmtRange(e.start_date, e.end_date)}</option>)}
            </select>
          </AField>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="block w-full max-w-xs text-xs text-ink-600 file:mr-2 file:rounded-lg file:border-0 file:bg-forest-800 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-ivory-50" />
          <button type="button" onClick={upload} disabled={busy !== null} className="btn-primary btn-sm ml-auto">
            {busy === 'upload' ? <Spinner /> : <ImagePlus size={15} />} {busy === 'upload' ? 'Uploading…' : `Upload${files.length ? ` ${files.length}` : ''}`}
          </button>
        </div>
      </div>

      {photos.length === 0 ? (
        <p className="mt-4 text-xs text-ink-500">No festival photos yet.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {photos.map((p) => (
            <FestivalPhotoRow key={p.id} photo={p} editions={sortedEditions} busy={busy} onPatch={patchPhoto} onDelete={() => removePhoto(p)} />
          ))}
        </div>
      )}
    </section>
  );
}

function FestivalPhotoRow({ photo, editions, busy, onPatch, onDelete }: { photo: AdminPhoto; editions: EditionRow[]; busy: string | null; onPatch: (id: string, body: Record<string, unknown>, key: string) => void; onDelete: () => void }) {
  const id = photo.id ?? '';
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [attribution, setAttribution] = useState(photo.attribution ?? '');
  const [license, setLicense] = useState(photo.license ?? '');
  const [editionId, setEditionId] = useState(photo.edition_id ?? '');
  useEffect(() => {
    setCaption(photo.caption ?? ''); setAttribution(photo.attribution ?? ''); setLicense(photo.license ?? ''); setEditionId(photo.edition_id ?? '');
  }, [photo.caption, photo.attribution, photo.license, photo.edition_id]);
  const dirty = caption !== (photo.caption ?? '') || attribution !== (photo.attribution ?? '') || license !== (photo.license ?? '') || editionId !== (photo.edition_id ?? '');
  const hidden = photo.status === 'hidden';

  return (
    <div className={clsx('rounded-2xl border p-3', hidden ? 'border-gold-500/35 bg-gold-100/25' : 'border-forest-900/10 bg-ivory-50/70')}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <a href={photo.full} target="_blank" rel="noreferrer" className="block h-[120px] w-full shrink-0 overflow-hidden rounded-xl bg-ivory-200 sm:w-[170px]" title="Open full size">
          <img src={photo.medium} alt={photo.caption ?? ''} className="h-full w-full object-cover" loading="lazy" />
        </a>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {hidden ? <span className="rounded-full border border-gold-500/35 bg-gold-100 px-2 py-0.5 text-xs font-bold text-gold-700">Hidden</span> : <span className="rounded-full border border-forest-500/25 bg-forest-100 px-2 py-0.5 text-xs font-bold text-forest-700">Published</span>}
            <span className="font-sans text-xs text-ink-400">{photo.width ?? '?'}×{photo.height ?? '?'}{photo.created_at ? `, ${new Date(photo.created_at).toLocaleDateString('en-IN')}` : ''}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_110px_150px]">
            <input value={caption} onChange={(e) => setCaption(e.target.value)} className="input !py-1.5 !text-xs" placeholder="Caption" maxLength={200} aria-label="Photo caption" />
            <input value={attribution} onChange={(e) => setAttribution(e.target.value)} className="input !py-1.5 !text-xs" placeholder="Attribution" maxLength={200} aria-label="Photo attribution" />
            <input value={license} onChange={(e) => setLicense(e.target.value)} className="input !py-1.5 !text-xs" placeholder="Licence" maxLength={80} aria-label="Photo licence" />
            <select value={editionId} onChange={(e) => setEditionId(e.target.value)} className="input !py-1.5 !text-xs" aria-label="Photo edition">
              <option value="">Any / general</option>
              {editions.map((e) => <option key={e.id} value={e.id}>{e.year} edition</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {dirty && (
              <button type="button" disabled={busy !== null} onClick={() => onPatch(id, { caption: caption || null, attribution: attribution || 'ULSAVAM KERALA', license: license || null, edition_id: editionId || null }, `save-${id}`)} className="btn-primary btn-sm">
                {busy === `save-${id}` ? <Spinner /> : <Save size={13} />} Save details
              </button>
            )}
            <button type="button" disabled={busy !== null} onClick={() => onPatch(id, { status: hidden ? 'published' : 'hidden' }, `hide-${id}`)} className="btn-outline btn-sm">
              {busy === `hide-${id}` ? <Spinner /> : <X size={13} />} {hidden ? 'Show publicly' : 'Hide'}
            </button>
            <button type="button" disabled={busy !== null} onClick={onDelete} className="btn-sm ml-auto inline-flex items-center gap-1.5 rounded-xl border border-terracotta-500/35 bg-ivory-50/70 px-3 py-1.5 font-bold text-terracotta-700 transition hover:bg-terracotta-100">
              {busy === `del-${id}` ? <Spinner /> : <Trash2 size={13} />} Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
