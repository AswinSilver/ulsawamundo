import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Archive, ExternalLink, MapPin, Save } from 'lucide-react';
import clsx from 'clsx';
import { aGet, aSend, errorDetails, errorMessage } from './api';
import { publicGet } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { fmtDateShort, fmtDateTime } from '@/lib/format';
import type { Division, TalukDivision } from '@/lib/types';
import { CategoryBadge, EmptyState, ErrorBlock, FormError, LoadingBlock, Notice, Spinner } from '@/components/ui';
import { PinPickerMap } from '@/components/PlacesMap';
import { AField, AdminHeader, EntityStatusPill } from './shared';

interface InstitutionDetail {
  institution: {
    id: string; slug: string; name: string; name_local: string | null; type: 'temple' | 'church'; denomination: string | null;
    district: { id: number; slug: string; name: string }; taluk: { id: number; slug: string; name: string } | null;
    address: string | null; latitude: number; longitude: number; description: string | null; history: string | null; website: string | null; phone: string | null;
    source: string; source_url: string | null; osm_id: string | null; wikidata_qid: string | null; status: string; verified_at: string | null; created_at: string; updated_at: string;
  };
  festivals: { id: string; slug: string; name: string; category: string; status: string; edition_count: number; next_start: string | null }[];
}

const EMPTY = {
  name: '', name_local: '', type: 'temple' as 'temple' | 'church', denomination: '', district_id: '', taluk_id: '', address: '',
  latitude: '', longitude: '', description: '', history: '', website: '', phone: '', status: 'published',
};

export default function AdminInstitutionDetail() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const divisions = useAsync(() => publicGet<{ districts: Division[]; taluks: TalukDivision[] }>('/geo/divisions'), []);
  const detail = useAsync(() => (id && id !== 'new' ? aGet<InstitutionDetail>(`/institutions/${id}`) : Promise.resolve(null)), [id]);

  const [form, setForm] = useState({ ...EMPTY });
  const [baseline, setBaseline] = useState({ ...EMPTY });
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    const inst = detail.data?.institution;
    if (!inst || loadedId === inst.id) return;
    const next = {
      name: inst.name, name_local: inst.name_local ?? '', type: inst.type, denomination: inst.denomination ?? '',
      district_id: String(inst.district.id), taluk_id: inst.taluk ? String(inst.taluk.id) : '', address: inst.address ?? '',
      latitude: String(inst.latitude), longitude: String(inst.longitude), description: inst.description ?? '', history: inst.history ?? '',
      website: inst.website ?? '', phone: inst.phone ?? '', status: inst.status,
    };
    setForm(next);
    setBaseline(next);
    setLoadedId(inst.id);
  }, [detail.data, loadedId]);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));
  const taluks = useMemo(
    () => (divisions.data?.taluks ?? []).filter((t) => String(t.district_id) === form.district_id).sort((a, b) => a.name.localeCompare(b.name)),
    [divisions.data, form.district_id],
  );
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const numLat = form.latitude.trim() === '' ? null : Number(form.latitude);
  const numLng = form.longitude.trim() === '' ? null : Number(form.longitude);
  const pinValid = numLat !== null && numLng !== null && Number.isFinite(numLat) && Number.isFinite(numLng);
  const onPin = useCallback((la: number, ln: number) => setForm((f) => ({ ...f, latitude: String(la), longitude: String(ln) })), []);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrors({}); setFormError(null); setNotice(null);
    if (!pinValid) { setFormError('Place the pin on the map or enter valid coordinates inside Kerala.'); return; }
    if (!form.district_id) { setErrors({ district_id: 'Choose a district' }); return; }
    const payload = {
      name: form.name, name_local: form.name_local || null, type: form.type, denomination: form.denomination || null,
      district_id: Number(form.district_id), taluk_id: form.taluk_id ? Number(form.taluk_id) : null, address: form.address || null,
      latitude: numLat, longitude: numLng, description: form.description || null, history: form.history || null,
      website: form.website || null, phone: form.phone || null, status: form.status as 'published' | 'hidden' | 'archived',
    };
    setSaving(true);
    try {
      if (isNew) {
        const res = await aSend<{ id: string; slug: string }>('POST', '/institutions', payload);
        navigate(`/admin/institutions/${res.id}`, { replace: true });
        return;
      }
      await aSend('PATCH', `/institutions/${id}`, payload);
      setNotice('Institution saved.');
      setBaseline(form);
      detail.reload();
    } catch (err) {
      const d = errorDetails(err);
      setErrors(d);
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const archive = async () => {
    if (!id) return;
    if (!window.confirm('Archive this institution? It will disappear from the public atlas and admin lists (the record is kept and can be restored by changing its status to published).')) return;
    setArchiving(true); setFormError(null); setNotice(null);
    try {
      await aSend('DELETE', `/institutions/${id}`);
      setNotice('Institution archived.');
      detail.reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setArchiving(false);
    }
  };

  if (!isNew && detail.loading && !detail.data) return <LoadingBlock label="Opening institution…" />;
  if (!isNew && detail.error) return <div><Link to="/admin/institutions" className="btn-ghost btn-sm mb-4 no-underline"><ArrowLeft size={15} /> Back to institutions</Link><ErrorBlock error={detail.error} onRetry={detail.reload} /></div>;

  const inst = detail.data?.institution;
  const publicHref = inst ? `/institutions/${inst.slug}` : null;

  return (
    <div>
      <Link to="/admin/institutions" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700 no-underline hover:underline">
        <ArrowLeft size={15} /> Back to institutions
      </Link>

      <AdminHeader
        kicker={isNew ? 'New record' : `Institution, ${inst?.source ?? ''}`}
        title={isNew ? 'Add an institution' : form.name || inst?.name || 'Institution'}
        body={isNew
          ? 'Create a temple or church directly. A pin inside the chosen district is required; the taluk is derived from the pin when left blank.'
          : (
            <span className="flex flex-wrap items-center gap-2">
              <EntityStatusPill status={inst?.status ?? form.status} />
              <span className="font-sans text-xs text-ink-500">/{inst?.slug}</span>
              {inst?.source && <span className="text-xs">source: {inst.source}{inst.wikidata_qid ? `, ${inst.wikidata_qid}` : ''}</span>}
              {inst?.verified_at && <span className="text-xs">verified {fmtDateShort(inst.verified_at)}</span>}
            </span>
          )}
        actions={publicHref ? <a href={publicHref} target="_blank" rel="noreferrer" className="btn-outline btn-sm no-underline">Public page <ExternalLink size={13} /></a> : undefined}
      />

      {notice && <div className="mb-4"><Notice tone="forest">{notice}</Notice></div>}
      {formError && <div className="mb-4"><FormError message={formError} /></div>}

      <form onSubmit={save} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-lg text-forest-900">Identity &amp; location</h2>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <AField label="Name" required error={errors.name}><input value={form.name} onChange={(e) => set({ name: e.target.value })} className="input" maxLength={140} /></AField>
                <AField label="Name in Malayalam" optional error={errors.name_local}><input value={form.name_local} onChange={(e) => set({ name_local: e.target.value })} className="input font-ml" maxLength={160} /></AField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="label">Type <span className="text-terracotta-600">*</span></span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['temple', 'church'] as const).map((t) => (
                      <button key={t} type="button" onClick={() => set({ type: t })} aria-pressed={form.type === t} className={clsx('rounded-xl border px-3.5 py-2.5 text-sm font-bold transition', form.type === t ? 'border-forest-800 bg-forest-800 text-ivory-50' : 'border-forest-900/12 bg-ivory-50/70 text-ink-700 hover:border-forest-800/40')}>
                        {t === 'church' ? 'Church' : 'Temple'}
                      </button>
                    ))}
                  </div>
                  {errors.type && <span className="field-error">{errors.type}</span>}
                </div>
                <AField label={form.type === 'church' ? 'Denomination / rite' : 'Tradition'} optional error={errors.denomination}>
                  <input value={form.denomination} onChange={(e) => set({ denomination: e.target.value })} className="input" maxLength={80} disabled={form.type === 'temple'} placeholder={form.type === 'temple' ? 'Not used for temples' : 'e.g. Syro-Malabar Catholic'} />
                </AField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <AField label="District" required error={errors.district_id}>
                  <select value={form.district_id} onChange={(e) => set({ district_id: e.target.value, taluk_id: '' })} className="input">
                    <option value="">Choose a district…</option>
                    {(divisions.data?.districts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </AField>
                <AField label="Taluk" optional error={errors.taluk_id} hint={form.district_id ? 'Leave blank to derive from the pin.' : 'Choose a district first.'}>
                  <select value={form.taluk_id} onChange={(e) => set({ taluk_id: e.target.value })} className="input" disabled={!form.district_id}>
                    <option value="">Derive from pin</option>
                    {taluks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </AField>
              </div>
              <AField label="Address / locality" optional error={errors.address}>
                <input value={form.address} onChange={(e) => set({ address: e.target.value })} className="input" maxLength={300} />
              </AField>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="label !mb-0">Location pin <span className="text-terracotta-600">*</span></span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-500"><MapPin size={13} className="text-gold-600" /> Click the map or drag the pin</span>
                </div>
                <PinPickerMap latitude={pinValid ? numLat : null} longitude={pinValid ? numLng : null} onChange={onPin} height={320} />
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <AField label="Latitude" error={errors.latitude}>
                    <input value={form.latitude} onChange={(e) => set({ latitude: e.target.value })} className="input font-sans !text-xs" inputMode="decimal" />
                  </AField>
                  <AField label="Longitude" error={errors.longitude}>
                    <input value={form.longitude} onChange={(e) => set({ longitude: e.target.value })} className="input font-sans !text-xs" inputMode="decimal" />
                  </AField>
                </div>
                <p className="mt-1.5 text-xs text-ink-500">Coordinates must lie inside Kerala (lat 8–13°N, lng 74.5–77.8°E). Moving the pin outside the selected district without choosing a new one will re-derive district and taluk from the boundary polygons.</p>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="mb-4 text-lg text-forest-900">Description &amp; contact</h2>
            <div className="space-y-4">
              <AField label="Description" optional error={errors.description}><textarea value={form.description} onChange={(e) => set({ description: e.target.value })} className="input min-h-[130px]" maxLength={5000} /></AField>
              <AField label="History &amp; tradition" optional error={errors.history}><textarea value={form.history} onChange={(e) => set({ history: e.target.value })} className="input min-h-[100px]" maxLength={5000} /></AField>
              <div className="grid gap-4 sm:grid-cols-2">
                <AField label="Website" optional error={errors.website}><input value={form.website} onChange={(e) => set({ website: e.target.value })} className="input" maxLength={300} placeholder="https://…" /></AField>
                <AField label="Phone" optional error={errors.phone}><input value={form.phone} onChange={(e) => set({ phone: e.target.value })} className="input" maxLength={30} inputMode="tel" /></AField>
              </div>
            </div>
          </section>

          {/* Festivals */}
          {!isNew && inst && (
            <section className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg text-forest-900">Festivals at this institution</h2>
                <Link to={`/admin/festivals/new?institution=${inst.id}`} className="btn-outline btn-sm no-underline">Add a festival</Link>
              </div>
              {(detail.data?.festivals.length ?? 0) === 0 ? (
                <EmptyState title="No festivals recorded yet" body="Festivals are added separately with year-by-year editions so dates are never assumed." />
              ) : (
                <ul className="divide-y divide-forest-900/[0.07]">
                  {detail.data!.festivals.map((f) => (
                    <li key={f.id}>
                      <Link to={`/admin/festivals/${f.id}`} className="flex flex-wrap items-center gap-2.5 py-2.5 no-underline transition hover:bg-ivory-100/60">
                        <CategoryBadge category={f.category} size="xs" />
                        <span className="text-sm font-bold text-forest-900">{f.name}</span>
                        {f.status !== 'published' && <EntityStatusPill status={f.status} />}
                        <span className="ml-auto text-xs text-ink-500">
                          {f.edition_count} edition{f.edition_count === 1 ? '' : 's'}
                          {f.next_start ? `, next ${fmtDateShort(f.next_start)}` : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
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
            {!isNew && (
              <div className="mt-3 space-y-1 text-xs text-ink-500">
                {inst?.verified_at && <p>Verified {fmtDateTime(inst.verified_at)}</p>}
                {inst?.created_at && <p>Created {fmtDateTime(inst.created_at)}</p>}
                {inst?.updated_at && <p>Updated {fmtDateTime(inst.updated_at)}</p>}
              </div>
            )}
            <button type="submit" className="btn-primary mt-4 w-full" disabled={saving || (!isNew && !dirty)}>
              {saving ? <Spinner /> : <Save size={16} />} {saving ? 'Saving…' : isNew ? 'Create institution' : dirty ? 'Save changes' : 'No unsaved changes'}
            </button>
            {dirty && !isNew && (
              <button type="button" onClick={() => { setForm(baseline); setErrors({}); setFormError(null); }} className="btn-ghost btn-sm mt-2 w-full">Discard unsaved edits</button>
            )}
            {!isNew && <p className="mt-2 text-center text-xs text-ink-500">Changes are logged to the audit trail.</p>}
          </section>

          {!isNew && inst && inst.status !== 'archived' && (
            <section className="card border-terracotta-500/25 p-5">
              <h2 className="flex items-center gap-1.5 text-base text-forest-900"><Archive size={15} className="text-terracotta-600" /> Danger zone</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-600">Archiving withdraws the record from the public atlas. The row is kept so it can be restored by setting status back to published.</p>
              <button type="button" onClick={archive} disabled={archiving} className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-terracotta-500/40 bg-ivory-50/70 px-3 py-2.5 text-xs font-bold text-terracotta-700 transition hover:bg-terracotta-100 disabled:opacity-60">
                {archiving ? <Spinner /> : <Archive size={15} />} Archive institution
              </button>
            </section>
          )}

          {!isNew && inst && (
            <section className="card p-5 text-xs leading-relaxed text-ink-600">
              <p className="eyebrow mb-2">Source record</p>
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-2"><dt>Source</dt><dd className="font-semibold text-forest-900">{inst.source}</dd></div>
                {inst.osm_id && <div className="flex justify-between gap-2"><dt>OSM</dt><dd className="font-sans">{inst.osm_id}</dd></div>}
                {inst.wikidata_qid && <div className="flex justify-between gap-2"><dt>Wikidata</dt><dd className="font-sans"><a href={`https://www.wikidata.org/wiki/${inst.wikidata_qid}`} target="_blank" rel="noreferrer" className="text-forest-700 underline">{inst.wikidata_qid}</a></dd></div>}
                {inst.source_url && <div className="break-all"><dt className="inline">Source URL </dt><dd className="inline"><a href={inst.source_url} target="_blank" rel="noreferrer" className="text-forest-700 underline">{inst.source_url}</a></dd></div>}
              </dl>
            </section>
          )}
        </aside>
      </form>
    </div>
  );
}
