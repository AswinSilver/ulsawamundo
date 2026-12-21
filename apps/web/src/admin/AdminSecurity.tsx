import { useRef, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  AlertTriangle, CheckCircle2, Copy, Fingerprint, History, KeyRound, Laptop, Lock, MonitorSmartphone, Network, RefreshCw, ShieldCheck, ShieldOff, Smartphone, Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { aGet, aSend, errorDetails, errorMessage } from './api';
import { useAsync } from '@/lib/hooks';
import { fmtDateTime, fmtRelative } from '@/lib/format';
import { useAdminStore } from '@/lib/store';
import { EmptyState, ErrorBlock, FormError, LoadingBlock, Notice, Spinner } from '@/components/ui';
import { AField, AdminHeader } from './shared';

interface Overview {
  session: { ttl_hours: number; idle_minutes: number; cookie_secure: boolean; cookie_path: string };
  hardening: { allowed_cidrs: string[]; network_gate_enabled: boolean; same_origin_check: boolean; max_failed_logins: number; lockout_minutes: number; webauthn_rp_id: string; webauthn_origins: string[] };
  totp_enabled: boolean;
  passkeys: number;
  active_sessions: { id: string; created_at: string; last_seen_at: string; expires_at: string; user_agent: string | null; current: boolean }[];
  recent_failed_logins: { hour: string; failed: number }[];
}
interface Passkey { id: string; label: string | null; device_type: string | null; backed_up: boolean; created_at: string; last_used_at: string | null }
interface SetupResult { secret: string; otpauth_uri: string; qr_data_url: string }

function refreshAdminFlag(totpEnabled: boolean) {
  const st = useAdminStore.getState();
  if (st.admin) st.setSession({ ...st.admin, totp_enabled: totpEnabled }, st.csrf);
}

function shortUa(ua: string | null): string {
  if (!ua) return 'Unknown device';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone / iPad';
  if (/android/i.test(ua)) return 'Android device';
  if (/edg\//i.test(ua)) return 'Microsoft Edge';
  if (/chrome\//i.test(ua) && !/chromium/i.test(ua)) return 'Google Chrome';
  if (/firefox\//i.test(ua)) return 'Mozilla Firefox';
  if (/safari\//i.test(ua)) return 'Safari';
  return ua.slice(0, 60);
}

export default function AdminSecurity() {
  const { data, loading, error, reload } = useAsync(() => aGet<Overview>('/security/overview'), []);

  if (loading && !data) return <LoadingBlock label="Loading security overview…" />;
  if (error || !data) return <ErrorBlock error={error ?? new Error('Security overview unavailable')} onRetry={reload} />;

  return (
    <div>
      <AdminHeader
        kicker="Owner account"
        title="Security"
        body="Sign-in protection for the single owner account: second factors, passkeys, the password, active sessions and the network controls applied by the server."
        actions={<button type="button" onClick={reload} className="btn-outline btn-sm" disabled={loading}>{loading ? <Spinner /> : <RefreshCw size={14} />} Refresh</button>}
      />

      {/* Summary strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className={clsx('rounded-2xl border p-4', data.totp_enabled ? 'border-forest-500/30 bg-forest-100/50' : 'border-gold-500/35 bg-gold-100/50')}>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-ink-500"><Smartphone size={13} /> Authenticator app</p>
          <p className="mt-1.5 font-display text-lg leading-none text-forest-900">{data.totp_enabled ? 'Active' : 'Not set up'}</p>
          <p className="mt-1.5 text-xs text-ink-600">{data.totp_enabled ? 'A 6-digit code is requested at every sign-in.' : 'Set it up below for a strong second factor.'}</p>
        </div>
        <div className={clsx('rounded-2xl border p-4', data.passkeys > 0 ? 'border-forest-500/30 bg-forest-100/50' : 'border-forest-900/10 bg-ivory-50')}>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-ink-500"><Fingerprint size={13} /> Device passkeys</p>
          <p className="mt-1.5 font-display text-lg leading-none text-forest-900">{data.passkeys}</p>
          <p className="mt-1.5 text-xs text-ink-600">{data.passkeys > 0 ? 'Registered. Usable instead of a code.' : 'Optional: add one on a device with a screen lock.'}</p>
        </div>
        <div className={clsx('rounded-2xl border p-4', data.hardening.network_gate_enabled ? 'border-forest-500/30 bg-forest-100/50' : 'border-forest-900/10 bg-ivory-50')}>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-ink-500"><Network size={13} /> Network gate</p>
          <p className="mt-1.5 font-display text-lg leading-none text-forest-900">{data.hardening.network_gate_enabled ? 'Restricted' : 'Open to internet'}</p>
          <p className="mt-1.5 text-xs text-ink-600">{data.hardening.network_gate_enabled ? `${data.hardening.allowed_cidrs.length} allowed network range${data.hardening.allowed_cidrs.length === 1 ? '' : 's'} (ADMIN_ALLOWED_CIDRS).` : 'Set ADMIN_ALLOWED_CIDRS on the server to restrict the admin panel to a VPN or private network.'}</p>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* TOTP */}
        <TotpPanel enabled={data.totp_enabled} onChanged={() => { refreshAdminFlag(!data.totp_enabled); reload(); }} />

        {/* Passkeys */}
        <PasskeysPanel onChanged={reload} />

        {/* Password */}
        <PasswordPanel onChanged={reload} />

        {/* Sessions */}
        <SessionsPanel sessions={data.active_sessions} onChanged={reload} />

        {/* Failed logins */}
        <section className="card p-5">
          <h2 className="flex items-center gap-2 text-lg text-forest-900"><History size={17} className="text-gold-600" /> Failed sign-ins (last 48 hours)</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            After {data.hardening.max_failed_logins} wrong passwords the account locks for {data.hardening.lockout_minutes} minutes. Passwords are hashed with Argon2id and never stored or logged in plain text.
          </p>
          {data.recent_failed_logins.length === 0 ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-forest-500/25 bg-forest-100/40 px-3.5 py-3 text-xs font-semibold text-forest-800">
              <CheckCircle2 size={16} /> No failed sign-in attempts recorded.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-forest-900/[0.07] rounded-xl border border-forest-900/10">
              {data.recent_failed_logins.map((f) => (
                <li key={f.hour} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-ink-700">{fmtDateTime(f.hour)}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-terracotta-500/25 bg-terracotta-100 px-2.5 py-0.5 text-xs font-bold text-terracotta-700">
                    <AlertTriangle size={11} /> {f.failed} failed
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Hardening */}
        <section className="card p-5">
          <h2 className="flex items-center gap-2 text-lg text-forest-900"><ShieldCheck size={17} className="text-gold-600" /> Server-side hardening</h2>
          <dl className="mt-3 divide-y divide-forest-900/[0.07] text-xs">
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-500">Session lifetime</dt><dd className="text-right font-semibold text-forest-900">{data.session.ttl_hours} hours max, signed out after {data.session.idle_minutes} min idle</dd></div>
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-500">Session cookie</dt><dd className="text-right font-semibold text-forest-900">HttpOnly, SameSite=Strict{data.session.cookie_secure ? ', Secure' : ''}, scoped to <code className="font-sans text-xs">{data.session.cookie_path}</code></dd></div>
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-500">CSRF protection</dt><dd className="text-right font-semibold text-forest-900">Per-session token header + same-origin check on every mutation</dd></div>
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-500">Account lockout</dt><dd className="font-semibold text-forest-900">{data.hardening.max_failed_logins} attempts → {data.hardening.lockout_minutes} min</dd></div>
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-ink-500">Passkey domain (RP ID)</dt><dd className="font-sans text-xs font-semibold text-forest-900">{data.hardening.webauthn_rp_id}</dd></div>
            <div className="py-2.5">
              <dt className="text-ink-500">Allowed passkey origins</dt>
              <dd className="mt-1 space-y-1">
                {data.hardening.webauthn_origins.map((o) => <span key={o} className="block break-all font-sans text-xs text-forest-900">{o}</span>)}
              </dd>
            </div>
            <div className="py-2.5">
              <dt className="text-ink-500">Allowed admin networks (ADMIN_ALLOWED_CIDRS)</dt>
              <dd className="mt-1">
                {data.hardening.allowed_cidrs.length === 0 ? (
                  <span className="text-ink-600">Not set. Any internet address can reach the sign-in page. Use a VPN or reverse-proxy access control in production.</span>
                ) : (
                  <span className="flex flex-wrap gap-1.5">{data.hardening.allowed_cidrs.map((c) => <code key={c} className="rounded bg-ivory-200 px-1.5 py-0.5 font-sans text-xs text-forest-900">{c}</code>)}</span>
                )}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-ink-500">
            Only the trusted proxy address (TRUST_PROXY) is allowed to supply the client IP used for network checks. Ensure your VPN or proxy sets the forwarding header and blocks direct access to the API port.
          </p>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TOTP
// ---------------------------------------------------------------------------
function TotpPanel({ enabled, onChanged }: { enabled: boolean; onChanged: () => void }) {
  const [setup, setSetup] = useState<SetupResult | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // disable form
  const [showDisable, setShowDisable] = useState(false);
  const [password, setPassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const begin = async () => {
    setBusy('setup'); setError(null); setNotice(null); setFieldErrors({});
    try {
      const res = await aSend<SetupResult>('POST', '/auth/2fa/setup');
      setSetup(res); setCode('');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const enable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setFieldErrors({});
    if (code.replace(/\s/g, '').length < 6) { setFieldErrors({ code: 'Enter the 6-digit code shown by your app.' }); return; }
    setBusy('enable');
    try {
      await aSend('POST', '/auth/2fa/enable', { code: code.trim() });
      setSetup(null); setCode('');
      setNotice('Authenticator two-factor is now active. You will be asked for a code each time you sign in.');
      onChanged();
    } catch (err) { setFieldErrors(errorDetails(err)); setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const disable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setFieldErrors({});
    if (!password || disableCode.replace(/\s/g, '').length < 6) {
      setFieldErrors({ ...(password ? {} : { password: 'Enter your current password' }), ...(disableCode.replace(/\s/g, '').length >= 6 ? {} : { code: 'Enter a current authenticator code' }) });
      return;
    }
    if (!window.confirm('Turn off authenticator two-factor? Sign-in will then rely on your password only (and any passkeys you have registered).')) return;
    setBusy('disable');
    try {
      await aSend('POST', '/auth/2fa/disable', { password, code: disableCode.trim() });
      setShowDisable(false); setPassword(''); setDisableCode('');
      setNotice('Authenticator two-factor has been turned off.');
      onChanged();
    } catch (err) { setFieldErrors(errorDetails(err)); setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const copySecret = async () => {
    if (!setup) return;
    try { await navigator.clipboard.writeText(setup.secret); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard may be blocked */ }
  };

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg text-forest-900"><Smartphone size={17} className="text-gold-600" /> Authenticator two-factor</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">A time-based 6-digit code from an app such as Google Authenticator, Microsoft Authenticator, 1Password or Aegis. Codes are single-use.</p>
        </div>
        <span className={clsx('shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold', enabled ? 'border-forest-500/30 bg-forest-100 text-forest-700' : 'border-gold-500/35 bg-gold-100 text-gold-700')}>{enabled ? 'Active' : 'Off'}</span>
      </div>

      {notice && <div className="mt-3"><Notice tone="forest">{notice}</Notice></div>}
      {error && <div className="mt-3"><FormError message={error} /></div>}

      {!enabled && !setup && (
        <div className="mt-4">
          <button type="button" onClick={begin} disabled={busy !== null} className="btn-primary btn-sm">{busy === 'setup' ? <Spinner /> : <KeyRound size={14} />} {busy === 'setup' ? 'Preparing…' : 'Set up authenticator'}</button>
        </div>
      )}

      {!enabled && setup && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <img src={setup.qr_data_url} alt="QR code for authenticator app" width={168} height={168} className="rounded-xl border border-forest-900/10 bg-ivory-50 p-2" />
            <div className="min-w-0 space-y-2.5 text-xs leading-relaxed text-ink-600">
              <p><strong className="text-forest-900">1.</strong> Open your authenticator app and scan this QR code.</p>
              <p><strong className="text-forest-900">2.</strong> Can&apos;t scan? Enter this key manually (time-based):</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-forest-950 px-3 py-2 font-sans text-xs tracking-wider text-gold-300">{setup.secret}</code>
                <button type="button" onClick={copySecret} className="btn-outline btn-sm shrink-0">{copied ? <CheckCircle2 size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}</button>
              </div>
              <p><strong className="text-forest-900">3.</strong> Enter the 6-digit code the app shows for ULSAVAM KERALA to confirm.</p>
            </div>
          </div>
          <form onSubmit={enable} className="flex flex-wrap items-end gap-2.5" noValidate>
            <AField label="Code from your app" error={fieldErrors.code || fieldErrors._form} className="min-w-[180px] flex-1">
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 12))} className="input text-center font-sans !text-lg tracking-[0.28em]" inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" maxLength={12} />
            </AField>
            <button type="submit" disabled={busy !== null} className="btn-primary !py-2.5">{busy === 'enable' ? <Spinner /> : <ShieldCheck size={15} />} {busy === 'enable' ? 'Verifying…' : 'Turn on two-factor'}</button>
            <button type="button" onClick={() => { setSetup(null); setCode(''); setFieldErrors({}); setError(null); }} className="btn-ghost btn-sm" disabled={busy !== null}>Cancel</button>
          </form>
          <p className="text-xs leading-relaxed text-ink-500">Two-factor is not active until a valid code is confirmed. The secret is stored encrypted on the server.</p>
        </div>
      )}

      {enabled && (
        <div className="mt-4 space-y-3">
          {notice && !showDisable && null}
          {!showDisable ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => { setShowDisable(true); setError(null); setNotice(null); }} className="btn-sm inline-flex items-center gap-1.5 rounded-xl border border-terracotta-500/35 bg-ivory-50/70 px-3 py-2 font-bold text-terracotta-700 transition hover:bg-terracotta-100">
                <ShieldOff size={14} /> Turn off two-factor
              </button>
              <span className="text-xs text-ink-500">Requires your password and a current code. Only do this if you are replacing your device.</span>
            </div>
          ) : (
            <form onSubmit={disable} className="space-y-3 rounded-xl border border-terracotta-500/25 bg-terracotta-100/25 p-4" noValidate>
              <p className="text-xs font-semibold text-ink-700">Confirm with your password and a current authenticator code.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <AField label="Current password" error={fieldErrors.password}><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input !py-2 !text-xs" autoComplete="current-password" /></AField>
                <AField label="Authenticator code" error={fieldErrors.code}><input value={disableCode} onChange={(e) => setDisableCode(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 12))} className="input !py-2 font-sans !text-sm tracking-[0.2em]" inputMode="numeric" autoComplete="one-time-code" maxLength={12} placeholder="••••••" /></AField>
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta-600 px-3.5 py-2 text-xs font-bold text-ivory-50 transition hover:bg-terracotta-700 disabled:opacity-60">{busy === 'disable' ? <Spinner /> : <ShieldOff size={14} />} {busy === 'disable' ? 'Turning off…' : 'Turn off two-factor'}</button>
                <button type="button" onClick={() => { setShowDisable(false); setPassword(''); setDisableCode(''); setFieldErrors({}); setError(null); }} className="btn-ghost btn-sm">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Passkeys
// ---------------------------------------------------------------------------
function PasskeysPanel({ onChanged }: { onChanged: () => void }) {
  const { data, loading, error, reload } = useAsync(() => aGet<{ items: Passkey[] }>('/auth/passkeys'), []);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  const register = async () => {
    setPanelError(null); setNotice(null); setBusy('register');
    let optionsRes: { options: any; token: string };
    try {
      optionsRes = await aSend<{ options: any; token: string }>('POST', '/auth/passkeys/options');
    } catch (err) { setPanelError(errorMessage(err)); setBusy(null); return; }

    let attestation: unknown;
    try {
      attestation = await startRegistration({ optionsJSON: optionsRes.options });
    } catch (err: any) {
      setBusy(null);
      const name = err?.name ?? '';
      if (name === 'InvalidStateError') setPanelError('This device already has a passkey registered for this account.');
      else if (name === 'NotAllowedError' || name === 'AbortError') setPanelError('Passkey creation was cancelled or timed out. Try again, or use a different device.');
      else if (name === 'SecurityError') setPanelError('This browser refused to create a passkey for this domain. Check that you are on the configured secure origin.');
      else setPanelError(err?.message ?? 'This browser could not create a passkey.');
      return;
    }

    try {
      await aSend('POST', '/auth/passkeys/verify', { token: optionsRes.token, response: attestation, label: label.trim() });
      setLabel(''); setNotice('Passkey registered. You can now use this device to sign in on the second step.');
      reload(); onChanged();
    } catch (err) { setPanelError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const remove = async (p: Passkey) => {
    if (!window.confirm(`Remove the passkey “${p.label || 'Passkey'}”? It will no longer work for signing in.`)) return;
    setBusy(`del-${p.id}`); setPanelError(null); setNotice(null);
    try { await aSend('DELETE', `/auth/passkeys/${p.id}`); setNotice('Passkey removed.'); reload(); onChanged(); }
    catch (err) { setPanelError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  const items = data?.items ?? [];

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-lg text-forest-900"><Fingerprint size={17} className="text-gold-600" /> Device passkeys</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-600">
        A passkey lets you confirm the second step with your device&apos;s fingerprint, face or screen lock instead of a code. Optional. The authenticator app on its own is fully supported.
      </p>

      {notice && <div className="mt-3"><Notice tone="forest">{notice}</Notice></div>}
      {panelError && <div className="mt-3"><FormError message={panelError} /></div>}

      {loading && !data && <p className="mt-3 flex items-center gap-2 text-xs text-ink-500"><Spinner className="text-forest-700" /> Loading passkeys…</p>}
      {error && !data && <div className="mt-3"><FormError message={errorMessage(error)} /></div>}

      {data && (
        items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-forest-900/15 px-3.5 py-3 text-xs text-ink-500">No passkeys registered yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-forest-900/10 bg-ivory-50/70 px-3.5 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-forest-100 text-forest-700"><Fingerprint size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-forest-900">{p.label || 'Passkey'}</p>
                  <p className="text-xs text-ink-500">
                    {p.device_type === 'multiDevice' || p.backed_up ? 'Synced passkey' : 'Single-device passkey'}, added {fmtDateTime(p.created_at)}, {p.last_used_at ? `last used ${fmtRelative(p.last_used_at)}` : 'never used'}
                  </p>
                </div>
                <button type="button" onClick={() => remove(p)} disabled={busy !== null} className="btn-sm inline-flex items-center gap-1 rounded-lg border border-terracotta-500/30 px-2.5 py-1.5 text-xs font-bold text-terracotta-700 transition hover:bg-terracotta-100 disabled:opacity-60">
                  {busy === `del-${p.id}` ? <Spinner /> : <Trash2 size={13} />} Remove
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      <div className="mt-4 rounded-2xl border border-forest-900/10 bg-ivory-100/50 p-4">
        <p className="text-xs font-bold text-forest-900">Add a passkey on this device</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-500">Your browser will ask you to confirm with the device&apos;s screen lock. Works on phones, laptops with Windows Hello / Touch ID, and hardware security keys.</p>
        <div className="mt-3 flex flex-wrap items-end gap-2.5">
          <AField label="Label for this device" optional className="min-w-[200px] flex-1">
            <input ref={labelRef} value={label} onChange={(e) => setLabel(e.target.value)} className="input !py-2 !text-xs" maxLength={60} placeholder="e.g. Owner's laptop" />
          </AField>
          <button type="button" onClick={register} disabled={busy !== null} className="btn-primary btn-sm">
            {busy === 'register' ? <Spinner /> : <Fingerprint size={14} />} {busy === 'register' ? 'Waiting for your device…' : 'Create a passkey'}
          </button>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Password
// ---------------------------------------------------------------------------
function PasswordPanel({ onChanged }: { onChanged: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const checks = [
    { ok: next.length >= 12, label: 'At least 12 characters' },
    { ok: [next].some((s) => /[a-z]/.test(s) && /[A-Z]/.test(s)), label: 'Upper and lower case letters' },
    { ok: /[0-9]/.test(next), label: 'At least one number' },
    { ok: /[^A-Za-z0-9]/.test(next), label: 'At least one symbol' },
  ];
  const strong = checks.filter((c) => c.ok).length >= 3;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setNotice(null); setFieldErrors({});
    if (!current) { setFieldErrors({ current_password: 'Enter your current password' }); return; }
    if (!strong) { setError('Choose a new password that meets at least three of the four rules below.'); return; }
    if (next !== confirm) { setFieldErrors({ confirm: 'The two new passwords do not match' }); return; }
    if (next === current) { setFieldErrors({ new_password: 'Choose a password different from the current one' }); return; }
    setBusy(true);
    try {
      await aSend('POST', '/auth/password', { current_password: current, new_password: next });
      setCurrent(''); setNext(''); setConfirm('');
      setNotice('Password changed. Every other active session was signed out.');
      onChanged();
    } catch (err) {
      setFieldErrors(errorDetails(err)); setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-lg text-forest-900"><Lock size={17} className="text-gold-600" /> Change password</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-600">Changing your password signs out every other device. You will stay signed in here.</p>
      {notice && <div className="mt-3"><Notice tone="forest">{notice}</Notice></div>}
      {error && <div className="mt-3"><FormError message={error} /></div>}
      <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
        <AField label="Current password" error={fieldErrors.current_password}>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className="input !py-2 !text-sm" autoComplete="current-password" maxLength={200} />
        </AField>
        <div className="grid gap-3 sm:grid-cols-2">
          <AField label="New password" error={fieldErrors.new_password}>
            <input type="password" value={next} onChange={(e) => setNext(e.target.value)} className="input !py-2 !text-sm" autoComplete="new-password" maxLength={200} />
          </AField>
          <AField label="Confirm new password" error={fieldErrors.confirm}>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input !py-2 !text-sm" autoComplete="new-password" maxLength={200} />
          </AField>
        </div>
        <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className={clsx('flex items-center gap-1.5', c.ok ? 'font-semibold text-forest-700' : 'text-ink-500')}>
              <span className={clsx('grid h-4 w-4 place-items-center rounded-full text-xs', c.ok ? 'bg-forest-700 text-ivory-50' : 'border border-ink-500/30')}>{c.ok ? '✓' : ''}</span>
              {c.label}
            </li>
          ))}
        </ul>
        <button type="submit" disabled={busy} className="btn-primary btn-sm">{busy ? <Spinner /> : <KeyRound size={14} />} {busy ? 'Changing…' : 'Change password'}</button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
function SessionsPanel({ sessions, onChanged }: { sessions: Overview['active_sessions']; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const revoke = async (s: Overview['active_sessions'][number]) => {
    if (s.current && !window.confirm('Sign out this session? You will be returned to the sign-in screen immediately.')) return;
    setBusy(s.id); setError(null);
    try {
      await aSend('DELETE', `/security/sessions/${s.id}`);
      if (s.current) {
        useAdminStore.getState().clear();
        return;
      }
      onChanged();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  };

  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-lg text-forest-900"><MonitorSmartphone size={17} className="text-gold-600" /> Active sessions</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-600">Devices currently signed in to the owner panel. Revoking a session signs that device out immediately.</p>
      {error && <div className="mt-3"><FormError message={error} /></div>}
      {sessions.length === 0 ? (
        <div className="mt-3"><EmptyState icon={<Laptop size={18} />} title="No active sessions" /></div>
      ) : (
        <ul className="mt-3 space-y-2">
          {sessions.map((s) => (
            <li key={s.id} className={clsx('flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-3', s.current ? 'border-forest-500/35 bg-forest-100/40' : 'border-forest-900/10 bg-ivory-50/70')}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ivory-200 text-forest-800">{/iphone|ipad|android/i.test(s.user_agent ?? '') ? <Smartphone size={16} /> : <Laptop size={16} />}</span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-forest-900">
                  {shortUa(s.user_agent)}
                  {s.current && <span className="rounded-full bg-forest-800 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.1em] text-ivory-50">This device</span>}
                </p>
                <p className="text-xs text-ink-500">Signed in {fmtDateTime(s.created_at)}, last active {fmtRelative(s.last_seen_at)}, expires {fmtDateTime(s.expires_at)}</p>
              </div>
              <button type="button" onClick={() => revoke(s)} disabled={busy !== null} className="btn-outline btn-sm">
                {busy === s.id ? <Spinner /> : null} {s.current ? 'Sign out' : 'Revoke'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
