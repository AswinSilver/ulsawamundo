import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowUpRight, CalendarDays, CheckCircle2, Clock, Images, Inbox, Landmark, ShieldAlert } from 'lucide-react';
import { aGet } from './api';
import { useAsync } from '@/lib/hooks';
import { KIND_LABELS, categoryMeta, fmtDateShort, fmtRange, fmtRelative, statusMeta } from '@/lib/format';
import type { Category } from '@/lib/types';
import { tokenColor, tokenRgba } from '@/lib/tokens';
import { CategoryBadge, EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui';
import { AdminHeader } from './shared';

interface DashboardData {
  today: string;
  totals: {
    institutions: number; temples: number; churches: number; hidden_institutions: number;
    festivals: number; editions: number; upcoming_editions: number; districts: number; taluks: number;
    institution_photos: number; festival_photos: number; pending_submissions: number; failed_admin_logins_24h: number;
  };
  submissions: { total: number; pending: number; approved: number; rejected: number; needs_info: number; approved_30d: number };
  queue: { kind: string; status: string; n: number }[];
  recent_submissions: { id: string; reference_code: string; kind: string; status: string; created_at: string; duplicate_score: number | null; title: string; subtitle: string; photo_count: number }[];
  upcoming: { edition_id: string; year: number; start_date: string; end_date: string; main_day: string | null; festival_slug: string; festival_name: string; category: Category; institution_slug: string; institution_name: string; institution_type: string; district_name: string }[];
  by_district: { name: string; slug: string; institutions: number; temples: number; churches: number }[];
  by_category: { category: Category; festivals: number; upcoming_editions: number }[];
  trend: { day: string; received: number; approved: number }[];
}

function chartColors() {
  return {
    tooltip: {
      borderRadius: 12,
      border: `1px solid ${tokenRgba('--c-line', 0.12)}`,
      background: tokenColor('--c-night-900'),
      fontSize: 12,
      boxShadow: 'var(--shadow-card)',
    } as React.CSSProperties,
    grid: tokenRgba('--c-line', 0.07),
    cursor: tokenRgba('--c-line', 0.04),
    tick: tokenColor('--c-ink-500'),
    strong: tokenColor('--c-ink-900'),
    ink: tokenColor('--c-ink-700'),
    neutral: tokenColor('--c-ink-600'),
    flame: tokenColor('--c-gold-600'),
  };
}

function Metric({ label, value, sub, icon, tone = 'plain', to }: { label: string; value: string | number; sub?: string; icon?: React.ReactNode; tone?: 'plain' | 'gold' | 'danger'; to?: string }) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.13em] text-ink-500">{label}</p>
        {icon && <span className={tone === 'gold' ? 'text-gold-600' : tone === 'danger' ? 'text-terracotta-600' : 'text-forest-600'}>{icon}</span>}
      </div>
      <p className="mt-2 font-display text-xl leading-none tracking-tight text-forest-900">{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</p>
      {sub && <p className="mt-2 text-xs leading-snug text-ink-500">{sub}</p>}
    </>
  );
  const cls = `block rounded-2xl border p-4 no-underline transition ${tone === 'gold' ? 'border-gold-500/35 bg-gold-100/50' : tone === 'danger' ? 'border-terracotta-500/30 bg-terracotta-100/45' : 'border-forest-900/10 bg-ivory-50'} ${to ? 'hover:-translate-y-0.5 hover:shadow-card' : ''}`;
  return to ? <Link to={to} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export default function AdminDashboard() {
  const { data, loading, error, reload } = useAsync(() => aGet<DashboardData>('/dashboard'), []);
  if (loading && !data) return <LoadingBlock label="Loading the moderation desk…" />;
  if (error || !data) return <ErrorBlock error={error ?? new Error('Dashboard unavailable')} onRetry={reload} />;

  const t = data.totals;
  const queueByKind = new Map<string, { pending: number; needs_info: number }>();
  for (const q of data.queue) {
    const cur = queueByKind.get(q.kind) ?? { pending: 0, needs_info: 0 };
    if (q.status === 'pending') cur.pending = q.n;
    if (q.status === 'needs_info') cur.needs_info = q.n;
    queueByKind.set(q.kind, cur);
  }
  const trend = data.trend.map((d) => ({ ...d, label: `${d.day.slice(8)}/${d.day.slice(5, 7)}` }));
  const maxCategory = Math.max(1, ...data.by_category.map((c) => c.festivals));
  const pendingCount = t.pending_submissions;
  const queueEmpty = data.queue.length === 0;
  const chart = chartColors();

  return (
    <div>
      <AdminHeader
        kicker={`Owner dashboard, ${fmtDateShort(data.today)}`}
        title="Good day. Here is the state of the atlas"
        body="Pending contributions, upcoming editions and the health of the dataset at a glance. Everything published has passed a manual review."
        actions={
          <Link to="/admin/submissions" className="btn-primary btn-sm no-underline">
            <Inbox size={15} /> Open moderation queue
          </Link>
        }
      />

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <Metric label="Institutions" value={t.institutions} sub={`${t.temples.toLocaleString('en-IN')} temples, ${t.churches.toLocaleString('en-IN')} churches`} icon={<Landmark size={17} />} to="/admin/institutions" />
        <Metric label="Festivals" value={t.festivals} sub={`${t.editions.toLocaleString('en-IN')} editions on record`} icon={<CalendarDays size={17} />} to="/admin/festivals" />
        <Metric label="Awaiting review" value={pendingCount} sub="Pending or waiting on more information" icon={<Clock size={17} />} tone={pendingCount > 0 ? 'gold' : 'plain'} to="/admin/submissions" />
        <Metric label="Failed owner logins (24h)" value={t.failed_admin_logins_24h} sub="Throttled and logged automatically" icon={<ShieldAlert size={17} />} tone={t.failed_admin_logins_24h > 0 ? 'danger' : 'plain'} to="/admin/security" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Upcoming editions" value={t.upcoming_editions} tone="gold" />
        <Metric label="Approved (30 days)" value={data.submissions.approved_30d} />
        <Metric label="Institution photos" value={t.institution_photos} icon={<Images size={16} />} />
        <Metric label="Festival photos" value={t.festival_photos} icon={<Images size={16} />} />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Trend */}
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="eyebrow">Community contributions, last 14 days</p>
              <h2 className="mt-1 text-lg text-forest-900">Received vs approved</h2>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-ink-600">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold-500" /> Received</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-700" /> Approved</span>
            </div>
          </div>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 6, right: 8, bottom: 0, left: -22 }}>
                <defs>
                  <linearGradient id="dashReceived" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chart.flame} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={chart.flame} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="dashApproved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chart.ink} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={chart.ink} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: chart.tick }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: chart.tick }} tickLine={false} axisLine={false} width={46} />
                <Tooltip contentStyle={chart.tooltip} labelFormatter={(l) => `Day ${l}`} formatter={(v, n) => [v, n === 'received' ? 'Received' : 'Approved']} />
                <Area type="monotone" dataKey="received" stroke={chart.flame} strokeWidth={2} fill="url(#dashReceived)" />
                <Area type="monotone" dataKey="approved" stroke={chart.ink} strokeWidth={2} fill="url(#dashApproved)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Queue */}
        <section className="card p-5">
          <p className="eyebrow">Moderation queue</p>
          <h2 className="mt-1 text-lg text-forest-900">Waiting by contribution type</h2>
          {queueEmpty ? (
            <div className="mt-4">
              <EmptyState icon={<CheckCircle2 size={20} />} title="Queue is clear" body="There are no pending or follow-up submissions right now." />
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {(['institution', 'festival', 'festival_update', 'correction'] as const).map((kind) => {
                const q = queueByKind.get(kind);
                if (!q) return null;
                const total = q.pending + q.needs_info;
                return (
                  <li key={kind}>
                    <Link to={`/admin/submissions?kind=${kind}`} className="flex items-center justify-between gap-3 rounded-xl border border-forest-900/10 bg-ivory-50 px-3.5 py-3 no-underline transition hover:border-forest-800/35 hover:bg-ivory-100">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-forest-900">{KIND_LABELS[kind] ?? kind}</p>
                        <p className="text-xs text-ink-500">
                          {q.pending > 0 && `${q.pending} pending`}
                          {q.pending > 0 && q.needs_info > 0 && ', '}
                          {q.needs_info > 0 && `${q.needs_info} awaiting contributor`}
                        </p>
                      </div>
                      <span className="grid h-8 min-w-8 place-items-center rounded-full bg-forest-800 px-2 font-sans text-xs font-bold text-ivory-50">{total}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-forest-900/[0.08] pt-4 text-center">
            {[
              ['Approved', data.submissions.approved],
              ['Rejected', data.submissions.rejected],
              ['Needs info', data.submissions.needs_info],
            ].map(([l, n]) => (
              <div key={l as string}>
                <p className="font-display text-lg leading-none text-forest-900">{(n as number).toLocaleString('en-IN')}</p>
                <p className="mt-1 text-xs font-bold uppercase tracking-[0.1em] text-ink-500">{l}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent + upcoming */}
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-forest-900/[0.08] px-5 py-4">
            <div>
              <p className="eyebrow">Latest activity</p>
              <h2 className="mt-0.5 text-lg text-forest-900">Recent submissions</h2>
            </div>
            <Link to="/admin/submissions?status=all" className="text-xs font-bold text-forest-700 no-underline hover:underline">View all</Link>
          </div>
          {data.recent_submissions.length === 0 ? (
            <div className="p-5"><EmptyState icon={<Inbox size={20} />} title="No submissions yet" body="Community contributions will appear here as soon as they arrive." /></div>
          ) : (
            <ul className="divide-y divide-forest-900/[0.07]">
              {data.recent_submissions.map((s) => {
                const sm = statusMeta(s.status);
                return (
                  <li key={s.id}>
                    <Link to={`/admin/submissions/${s.id}`} className="flex items-center gap-3 px-5 py-3 no-underline transition hover:bg-ivory-100/70">
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-forest-900">{s.title}</span>
                          {s.duplicate_score !== null && s.duplicate_score >= 0.62 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-gold-100 px-1.5 py-0.5 text-xs font-bold text-gold-700"><AlertTriangle size={10} /> {Math.round(s.duplicate_score * 100)}%</span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-ink-500">
                          {KIND_LABELS[s.kind] ?? s.kind}{s.subtitle ? `, ${s.subtitle}` : ''}, {fmtRelative(s.created_at)}
                          {s.photo_count > 0 ? `, ${s.photo_count} photo${s.photo_count === 1 ? '' : 's'}` : ''}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${sm.className}`}>{sm.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-forest-900/[0.08] px-5 py-4">
            <div>
              <p className="eyebrow">On the horizon</p>
              <h2 className="mt-0.5 text-lg text-forest-900">Upcoming published editions</h2>
            </div>
            <Link to="/admin/festivals" className="text-xs font-bold text-forest-700 no-underline hover:underline">Festivals</Link>
          </div>
          {data.upcoming.length === 0 ? (
            <div className="p-5"><EmptyState icon={<CalendarDays size={20} />} title="No upcoming editions" body="Add editions to published festivals and they will show here." /></div>
          ) : (
            <ul className="divide-y divide-forest-900/[0.07]">
              {data.upcoming.map((u) => (
                <li key={u.edition_id}>
                  <Link to={`/admin/festivals?q=${encodeURIComponent(u.festival_name)}`} className="flex items-center gap-3 px-5 py-3 no-underline transition hover:bg-ivory-100/70">
                    <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-forest-800 py-1.5 text-ivory-50">
                      <span className="text-xs font-bold uppercase tracking-[0.12em] text-ivory-50">{fmtDateShort(u.start_date).split(' ')[1]}</span>
                      <span className="font-display text-lg leading-none">{fmtDateShort(u.start_date).split(' ')[0]}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-forest-900">{u.festival_name}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-500">{u.institution_name}, {u.district_name}, {fmtRange(u.start_date, u.end_date)}</span>
                      <span className="mt-1 inline-block"><CategoryBadge category={u.category} size="xs" /></span>
                    </span>
                    <ArrowUpRight size={15} className="shrink-0 text-ink-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* District + category */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="card p-5">
          <p className="eyebrow">Coverage</p>
          <h2 className="mt-1 text-lg text-forest-900">Published institutions by district</h2>
          <div className="mt-3 h-[380px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_district} layout="vertical" margin={{ top: 0, right: 18, bottom: 0, left: 8 }} barSize={13}>
                <CartesianGrid stroke={chart.grid} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12, fill: chart.tick }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={118} tick={{ fontSize: 12, fill: chart.strong }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [Number(v).toLocaleString('en-IN'), n === 'temples' ? 'Temples' : n === 'churches' ? 'Churches' : 'Total']} cursor={{ fill: chart.cursor }} />
                <Bar dataKey="temples" stackId="a" fill={chart.flame} radius={[0, 0, 0, 0]} />
                <Bar dataKey="churches" stackId="a" fill={chart.neutral} radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center gap-4 text-xs font-semibold text-ink-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold-500" /> Temples</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-600" /> Churches</span>
          </div>
        </section>

        <section className="card p-5">
          <p className="eyebrow">Editorial coverage</p>
          <h2 className="mt-1 text-lg text-forest-900">Festivals by tradition</h2>
          {data.by_category.length === 0 ? (
            <div className="mt-4"><EmptyState icon={<CalendarDays size={20} />} title="No published festivals yet" /></div>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.by_category.map((c) => {
                const meta = categoryMeta(c.category);
                return (
                  <li key={c.category}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-forest-900">{meta.label}</span>
                      <span className="text-ink-500">
                        <span className="font-bold text-forest-900">{c.festivals}</span> festival{c.festivals === 1 ? '' : 's'}, <span className="font-bold text-forest-900">{c.upcoming_editions}</span> upcoming
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ivory-200">
                      <div className="h-full rounded-full bg-forest-700" style={{ width: `${Math.max(4, (c.festivals / maxCategory) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-5 rounded-xl border border-forest-900/[0.08] bg-ivory-100/60 px-3.5 py-3 text-xs leading-relaxed text-ink-600">
            <p className="font-bold text-forest-900">A note on dates</p>
            Editions are stored per year. Never copy last year&apos;s dates forward. Add a new edition only when dates are announced or verified.
          </div>
        </section>
      </div>
    </div>
  );
}
