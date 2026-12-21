import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ScrollText, User } from 'lucide-react';
import clsx from 'clsx';
import { aGet, errorMessage } from './api';
import { useAsync } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import { EmptyState, ErrorBlock, FormError, LoadingBlock, Spinner } from '@/components/ui';
import { AdminHeader, Pager } from './shared';

interface AuditItem {
  id: number; action: string; entity_type: string | null; entity_id: string | null;
  details: Record<string, unknown> | null; created_at: string; admin_username: string | null; user_agent: string | null;
}

const ACTION_LABELS: Record<string, string> = {
  'admin.login': 'Signed in',
  'admin.login_password_only': 'Signed in (password only)',
  'admin.login_failed': 'Failed sign-in attempt',
  'admin.login_blocked_locked': 'Sign-in blocked: account locked',
  'admin.login_totp_failed': 'Incorrect authenticator code entered',
  'admin.login_totp_replay': 'Reused authenticator code blocked',
  'admin.passkey_login_failed': 'Passkey sign-in failed',
  'admin.logout': 'Signed out',
  'admin.password_changed': 'Password changed',
  'admin.2fa_setup_started': 'Authenticator setup started',
  'admin.2fa_enabled': 'Authenticator two-factor enabled',
  'admin.2fa_disabled': 'Authenticator two-factor disabled',
  'admin.passkey_registered': 'Passkey registered',
  'admin.passkey_removed': 'Passkey removed',
  'admin.session_revoked': 'Session revoked',
  'submission.approved': 'Submission approved',
  'submission.rejected': 'Submission rejected',
  'submission.needs_info': 'More information requested',
  'submission.approved_merged': 'Submission approved & merged',
  'institution.created': 'Institution created',
  'institution.updated': 'Institution edited',
  'institution.archived': 'Institution archived',
  'institution.photo.uploaded': 'Institution photo uploaded',
  'institution.photo.updated': 'Institution photo edited',
  'institution.photo.deleted': 'Institution photo deleted',
  'festival.created': 'Festival created',
  'festival.updated': 'Festival edited',
  'festival.archived': 'Festival archived',
  'festival.photo.uploaded': 'Festival photo uploaded',
  'festival.photo.updated': 'Festival photo edited',
  'festival.photo.deleted': 'Festival photo deleted',
  'edition.created': 'Edition added',
  'edition.updated': 'Edition edited',
  'edition.deleted': 'Edition deleted',
};

const ACTION_GROUPS: { value: string; label: string }[] = [
  { value: '', label: 'All actions' },
  { value: 'admin.login', label: 'Sign-in events' },
  { value: 'admin.', label: 'All account & session events' },
  { value: 'submission.', label: 'Moderation decisions' },
  { value: 'institution.', label: 'Institution changes' },
  { value: 'festival.', label: 'Festival changes' },
  { value: 'edition.', label: 'Edition changes' },
];

const ENTITY_TYPES: { value: string; label: string }[] = [
  { value: '', label: 'All record types' },
  { value: 'submission', label: 'Submission' },
  { value: 'institution', label: 'Institution' },
  { value: 'festival', label: 'Festival' },
  { value: 'edition', label: 'Edition' },
  { value: 'institution_photo', label: 'Institution photo' },
  { value: 'festival_photo', label: 'Festival photo' },
  { value: 'admin_user', label: 'Admin account' },
  { value: 'admin_session', label: 'Admin session' },
  { value: 'admin_webauthn_credential', label: 'Passkey' },
];

const LIMIT = 50;

function actionTone(action: string): string {
  if (action.includes('failed') || action.includes('blocked') || action.includes('replay')) return 'bg-terracotta-100 text-terracotta-700 border-terracotta-500/25';
  if (action === 'submission.approved' || action === 'submission.approved_merged') return 'bg-forest-100 text-forest-700 border-forest-500/25';
  if (action === 'submission.rejected') return 'bg-ivory-200 text-ink-700 border-ink-500/20';
  if (action === 'submission.needs_info') return 'bg-gold-100 text-gold-700 border-gold-500/30';
  if (action.endsWith('deleted') || action.endsWith('archived') || action.endsWith('revoked') || action.endsWith('removed')) return 'bg-gold-100 text-gold-700 border-gold-500/30';
  return 'bg-ivory-200 text-ink-700 border-ink-500/20';
}

function displayAction(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action.replace(/^admin\./, '').replace(/^submission\./, 'submission: ').replace(/[._]/g, ' ');
}

function entityLink(item: AuditItem): { to: string; label: string } | null {
  if (!item.entity_id) return null;
  switch (item.entity_type) {
    case 'submission': return { to: `/admin/submissions/${item.entity_id}`, label: 'Open submission' };
    case 'institution': return { to: `/admin/institutions/${item.entity_id}`, label: 'Open institution' };
    case 'festival': return { to: `/admin/festivals/${item.entity_id}`, label: 'Open festival' };
    default: return null;
  }
}

function renderValue(v: unknown): ReactNode {
  if (v === null || v === undefined) return <span className="text-ink-400">null</span>;
  if (typeof v === 'boolean') return <span className="font-semibold">{v ? 'yes' : 'no'}</span>;
  if (typeof v === 'string' || typeof v === 'number') return <span className="break-words">{String(v)}</span>;
  return <span className="break-words font-sans text-xs">{JSON.stringify(v)}</span>;
}

export default function AdminAudit() {
  const [params, setParams] = useSearchParams();
  const action = params.get('action') ?? '';
  const entityType = params.get('entity_type') ?? '';
  const offset = Math.max(0, Number(params.get('offset') ?? 0) || 0);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const { data, loading, error, reload } = useAsync(
    () => aGet<{ total: number; limit: number; offset: number; items: AuditItem[] }>('/audit', {
      action: action || undefined, entity_type: entityType || undefined, limit: LIMIT, offset,
    }),
    [action, entityType, offset],
  );

  const patch = (next: Record<string, string | null>, keepOffset = false) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) { if (v === null || v === '') p.delete(k); else p.set(k, v); }
      if (!keepOffset) p.delete('offset');
      return p;
    }, { replace: true });
  };

  const hasFilters = Boolean(action || entityType);

  return (
    <div>
      <AdminHeader
        kicker="Accountability"
        title="Audit log"
        body="An append-only trail of every sign-in, moderation decision and dataset change, with who did it and when. Failed sign-in attempts are recorded even when nobody was signed in."
      />

      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <select value={action} onChange={(e) => patch({ action: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by action">
          {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        <select value={entityType} onChange={(e) => patch({ entity_type: e.target.value || null })} className="input !w-auto !py-2 !text-xs" aria-label="Filter by record type">
          {ENTITY_TYPES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        {hasFilters && <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="btn-ghost btn-sm">Reset</button>}
        <button type="button" onClick={reload} className="btn-ghost btn-sm ml-auto" disabled={loading}>{loading ? <Spinner className="!size-3.5" /> : null} Refresh</button>
      </div>

      {error && <div className="mb-4"><FormError message={errorMessage(error)} /></div>}
      {loading && !data && <LoadingBlock label="Loading audit trail…" />}

      {data && data.items.length === 0 && (
        <EmptyState icon={<ScrollText size={20} />} title="No recorded events" body={hasFilters ? 'No events match these filters.' : 'Actions taken in the admin panel will be listed here.'} />
      )}

      {data && data.items.length > 0 && (
        <>
          <div className={clsx('card overflow-hidden transition', loading && 'opacity-60')}>
            <ul className="divide-y divide-forest-900/[0.07]">
              {data.items.map((item) => {
                const d = item.details && typeof item.details === 'object' ? Object.entries(item.details).filter(([, v]) => v !== null && v !== undefined) : [];
                const link = entityLink(item);
                const open = expanded[item.id];
                return (
                  <li key={item.id} className="px-4 py-3 sm:px-5">
                    <div className="flex flex-wrap items-start gap-x-4 gap-y-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={clsx('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold', actionTone(item.action))}>{displayAction(item.action)}</span>
                          <span className="font-sans text-xs text-ink-400">{item.action}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                          <span className="inline-flex items-center gap-1"><User size={12} /> {item.admin_username ? <strong className="text-forest-900">{item.admin_username}</strong> : <em>unauthenticated</em>}</span>
                          <span>{fmtDateTime(item.created_at)}</span>
                          {item.entity_type && (
                            <span>
                              target: <span className="font-semibold text-ink-700">{item.entity_type.replace(/_/g, ' ')}</span>
                              {item.entity_id && !link ? <> <span className="font-sans text-xs">{item.entity_id.slice(0, 8)}</span></> : null}
                            </span>
                          )}
                          {link && <Link to={link.to} className="font-bold text-forest-700 underline">{link.label}</Link>}
                        </div>
                        {d.length > 0 && (
                          <div className="mt-1.5">
                            <button type="button" onClick={() => setExpanded((m) => ({ ...m, [item.id]: !open }))} className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700">
                              <ChevronDown size={13} className={clsx('transition', open && 'rotate-180')} /> {open ? 'Hide' : 'Show'} details ({d.length})
                            </button>
                            {open && (
                              <dl className="mt-1.5 grid gap-x-4 gap-y-1 rounded-xl border border-forest-900/[0.08] bg-ivory-100/70 px-3.5 py-2.5 text-xs sm:grid-cols-[150px_minmax(0,1fr)]">
                                {d.map(([k, v]) => (
                                  <div key={k} className="contents">
                                    <dt className="font-sans text-xs text-ink-500 sm:pt-px">{k}</dt>
                                    <dd className="min-w-0 text-ink-800">{renderValue(v)}</dd>
                                  </div>
                                ))}
                                {item.user_agent && (
                                  <>
                                    <dt className="font-sans text-xs text-ink-500">user_agent</dt>
                                    <dd className="break-all text-xs text-ink-600">{item.user_agent}</dd>
                                  </>
                                )}
                              </dl>
                            )}
                          </div>
                        )}
                        {d.length === 0 && item.user_agent && (
                          <p className="mt-1 truncate text-xs text-ink-400" title={item.user_agent}>{item.user_agent}</p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <Pager total={data.total} limit={LIMIT} offset={offset} onChange={(next) => { patch({ offset: next > 0 ? String(next) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
          <p className="mt-3 text-xs text-ink-500">Newest first, {data.total.toLocaleString('en-IN')} events on record.</p>
        </>
      )}
    </div>
  );
}
