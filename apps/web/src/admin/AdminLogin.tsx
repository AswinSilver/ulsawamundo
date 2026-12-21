import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { startAuthentication } from '@simplewebauthn/browser';
import { ArrowLeft, Eye, EyeOff, Fingerprint, KeyRound, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import clsx from 'clsx';
import { ApiError, adminSend, setCsrfToken } from '@/lib/api';
import { usePageTitle } from '@/lib/hooks';
import { useAdminStore, type AdminUser } from '@/lib/store';
import { LogoMark } from '@/components/Logo';
import { FormError, Spinner } from '@/components/ui';
import { aGet, errorDetails } from './api';

type DoneResponse = { next: 'done'; csrf_token: string; admin: AdminUser };
type SecondFactorResponse = { next: 'second_factor'; challenge_token: string; methods: string[] };
type StatusResponse = { configured: boolean; authenticated: boolean; factors: string[] };

export default function AdminLogin() {
  usePageTitle('Owner sign-in');
  const setSession = useAdminStore((s) => s.setSession);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);

  const [step, setStep] = useState<'password' | 'second'>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [methods, setMethods] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'password' | 'totp' | 'passkey' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const usernameRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    aGet<StatusResponse>('/auth/status')
      .then((s) => { if (alive) setStatus(s); })
      .catch(() => { if (alive) setStatusFailed(true); });
    return () => { alive = false; };
  }, []);

  const finish = (res: DoneResponse) => {
    setCsrfToken(res.csrf_token);
    setSession(res.admin, res.csrf_token);
  };

  const backToPassword = (message?: string) => {
    setStep('password');
    setChallengeToken('');
    setMethods([]);
    setCode('');
    setBusy(null);
    setFieldErrors({});
    if (message) { setError(null); setInfo(message); }
    window.setTimeout(() => usernameRef.current?.focus(), 30);
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setFieldErrors({});
    if (!username.trim() || !password) {
      setFieldErrors({ username: username.trim() ? '' : 'Enter your username', password: password ? '' : 'Enter your password' });
      return;
    }
    setBusy('password');
    try {
      const res = await adminSend<DoneResponse | SecondFactorResponse>('POST', '/auth/login/password', { username: username.trim(), password });
      if (res.next === 'done') {
        finish(res);
        return;
      }
      setChallengeToken(res.challenge_token);
      setMethods(res.methods);
      setStep('second');
      setCode('');
      setPassword('');
      setBusy(null);
      window.setTimeout(() => codeRef.current?.focus(), 40);
    } catch (err) {
      setBusy(null);
      if (err instanceof ApiError) {
        if (err.code === 'validation_error') setFieldErrors(errorDetails(err));
        setError(err.message);
      } else setError('Sign-in failed. Please try again.');
    }
  };

  const submitTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setFieldErrors({});
    if (code.replace(/\s/g, '').length < 6) {
      setFieldErrors({ code: 'Enter the 6-digit code from your authenticator app.' });
      return;
    }
    setBusy('totp');
    try {
      const res = await adminSend<DoneResponse>('POST', '/auth/login/totp', { challenge_token: challengeToken, code: code.trim() });
      finish(res);
    } catch (err) {
      setBusy(null);
      if (err instanceof ApiError) {
        if (err.code === 'challenge_expired' || err.code === 'rate_limited' || err.code === 'bad_challenge') {
          backToPassword(err.message);
          return;
        }
        const details = errorDetails(err);
        if (details.attempts_left) {
          setError(`${err.message} (${details.attempts_left} attempt${details.attempts_left === '1' ? '' : 's'} left before you must start again.)`);
        } else setError(err.message);
        setCode('');
        codeRef.current?.focus();
      } else setError('Verification failed. Please try again.');
    }
  };

  const usePasskey = async () => {
    setError(null);
    setInfo(null);
    setBusy('passkey');
    try {
      const optRes = await adminSend<{ options: any }>('POST', '/auth/login/webauthn/options', { challenge_token: challengeToken });
      let assertion: unknown;
      try {
        assertion = await startAuthentication({ optionsJSON: optRes.options });
      } catch (browserErr: any) {
        const name = browserErr?.name ?? '';
        setBusy(null);
        if (name === 'NotAllowedError' || name === 'AbortError') setError('The passkey prompt was cancelled or timed out. Try again, or use the sign-in code.');
        else setError(browserErr?.message ?? 'This browser could not use the passkey.');
        return;
      }
      const res = await adminSend<DoneResponse>('POST', '/auth/login/webauthn/verify', { challenge_token: challengeToken, response: assertion });
      finish(res);
    } catch (err) {
      setBusy(null);
      if (err instanceof ApiError) {
        if (err.code === 'challenge_expired' || err.code === 'bad_challenge') {
          backToPassword(err.message);
          return;
        }
        setError(err.message);
      } else setError('Passkey sign-in failed. Please try again.');
    }
  };

  const factors = status?.factors ?? [];
  const notConfigured = status && !status.configured;

  return (
    <div className="grid min-h-screen bg-ivory-100 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Editorial panel */}
      <div className="relative hidden overflow-hidden bg-[linear-gradient(150deg,rgb(var(--c-admin-shell-1))_0%,rgb(var(--c-admin-shell-2))_45%,rgb(var(--c-admin-shell-3))_100%)] p-10 text-ivory-50 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="paper-grain absolute inset-0 opacity-[0.14]" />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-3 text-ivory-50 no-underline">
            <LogoMark className="h-11 w-11" />
            <span>
              <span className="block font-display text-lg font-semibold leading-none tracking-tight">ULSAVAM</span>
              <span className="mt-1 block text-xs font-bold uppercase tracking-[0.34em] text-gold-300">Kerala</span>
            </span>
          </Link>
        </div>
        <div className="relative max-w-lg">
          <p className="kicker !text-gold-400">Private area, owner only</p>
          <h1 className="mt-4 font-display text-2xl leading-[1.06] tracking-tight text-ivory-50 xl:text-3xl">
            Tending the atlas, one verified festival at a time.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-ivory-100/70">
            This panel is for the single site owner. Community contributions are reviewed here by hand before anything is published. Nothing goes live automatically.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-ivory-100/80">
            {[
              'Password + authenticator code or device passkey',
              'Short-lived HttpOnly sessions with CSRF protection',
              'Every action recorded in the audit log',
            ].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <ShieldCheck size={16} className="shrink-0 text-gold-400" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-ivory-100/75">No public registration. No default credentials.</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col px-5 py-8 sm:px-10 lg:justify-center lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/" className="inline-flex items-center gap-2.5 text-forest-900 no-underline">
              <LogoMark className="h-9 w-9" />
              <span className="font-display text-lg font-semibold leading-none tracking-tight">ULSAVAM <span className="text-gold-600">KERALA</span></span>
            </Link>
          </div>
          <Link to="/" className="mb-8 hidden items-center gap-1.5 text-xs font-semibold text-forest-700 no-underline hover:underline lg:inline-flex">
            <ArrowLeft size={15} /> Back to the public atlas
          </Link>

          {notConfigured ? (
            <div className="card p-6 sm:p-7">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-gold-100 text-gold-700"><Lock size={20} /></span>
              <h2 className="mt-4 text-lg leading-tight text-forest-900">No owner account yet</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">
                The admin panel has no account configured. On the server, run the interactive owner setup to create one with a strong password of your choice:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-forest-950 px-4 py-3 font-sans text-xs text-ivory-100">npm run admin:create</pre>
              <p className="mt-3 text-xs leading-relaxed text-ink-600">
                There are no default credentials, and none will ever be generated automatically. If you believe an account should already exist, check the API server&apos;s <code className="font-sans text-xs">DATABASE_URL</code>.
              </p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="border-b border-forest-900/[0.08] px-6 py-5 sm:px-7">
                <p className="kicker">Owner sign-in</p>
                <h2 className="mt-1.5 text-xl leading-tight text-forest-900">
                  {step === 'password' ? 'Welcome back' : 'One more step'}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">
                  {step === 'password'
                    ? 'Enter your owner credentials to open the moderation desk.'
                    : methods.includes('totp') && methods.includes('webauthn')
                      ? 'Confirm it is you with your authenticator code or a registered passkey.'
                      : methods.includes('totp')
                        ? 'Enter the 6-digit code from your authenticator app.'
                        : 'Use the passkey registered on this device.'}
                </p>
              </div>

              <div className="px-6 py-6 sm:px-7">
                {info && (
                  <div className="mb-5 rounded-xl border border-indigo-500/25 bg-indigo-100/70 px-3.5 py-2.5 text-xs font-medium text-indigo-700">{info}</div>
                )}
                {error && <div className="mb-5"><FormError message={error} /></div>}

                {step === 'password' && (
                  <form onSubmit={submitPassword} className="space-y-4" noValidate>
                    <label className="block">
                      <span className="label">Username</span>
                      <input
                        ref={usernameRef}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className={clsx('input', fieldErrors.username && '!border-terracotta-500')}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={80}
                        placeholder="Your owner username"
                        autoFocus
                      />
                      {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
                    </label>
                    <label className="block">
                      <span className="label">Password</span>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={clsx('input !pr-11', fieldErrors.password && '!border-terracotta-500')}
                          autoComplete="current-password"
                          maxLength={200}
                          placeholder="Your password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink-500 transition hover:bg-ivory-200 hover:text-forest-900"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
                    </label>
                    <button type="submit" className="btn-primary w-full !py-3" disabled={busy !== null}>
                      {busy === 'password' ? <Spinner /> : <Lock size={16} />} {busy === 'password' ? 'Checking…' : 'Continue'}
                    </button>
                  </form>
                )}

                {step === 'second' && (
                  <div className="space-y-4">
                    {methods.includes('totp') && (
                      <form onSubmit={submitTotp} className="space-y-3" noValidate>
                        <div className="flex items-center gap-2 text-xs font-bold text-forest-900">
                          <Smartphone size={16} className="text-gold-600" /> Authenticator code
                        </div>
                        <label className="block">
                          <span className="sr-only">Six-digit code</span>
                          <input
                            ref={codeRef}
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 12))}
                            className={clsx('input text-center font-sans !text-xl tracking-[0.32em]', fieldErrors.code && '!border-terracotta-500')}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="••••••"
                            aria-label="Six-digit authenticator code"
                            maxLength={12}
                            disabled={busy !== null}
                          />
                          {fieldErrors.code && <span className="field-error">{fieldErrors.code}</span>}
                        </label>
                        <button type="submit" className="btn-primary w-full !py-3" disabled={busy !== null}>
                          {busy === 'totp' ? <Spinner /> : <KeyRound size={16} />} {busy === 'totp' ? 'Verifying…' : 'Verify and sign in'}
                        </button>
                      </form>
                    )}

                    {methods.includes('totp') && methods.includes('webauthn') && (
                      <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-ink-400">
                        <span className="h-px flex-1 bg-forest-900/10" /> or <span className="h-px flex-1 bg-forest-900/10" />
                      </div>
                    )}

                    {methods.includes('webauthn') && (
                      <div className="space-y-2">
                        {!methods.includes('totp') && <div className="flex items-center gap-2 text-xs font-bold text-forest-900"><Fingerprint size={16} className="text-gold-600" /> Device passkey</div>}
                        <button type="button" onClick={usePasskey} className={clsx(methods.includes('totp') ? 'btn-outline w-full !py-3' : 'btn-primary w-full !py-3')} disabled={busy !== null}>
                          {busy === 'passkey' ? <Spinner /> : <Fingerprint size={17} />} {busy === 'passkey' ? 'Waiting for your device…' : 'Sign in with a passkey'}
                        </button>
                        <p className="text-center text-xs leading-relaxed text-ink-500">Uses the fingerprint, face or screen lock on the device where you registered the passkey.</p>
                      </div>
                    )}

                    <button type="button" onClick={() => backToPassword()} className="btn-ghost btn-sm mx-auto flex" disabled={busy !== null}>
                      <ArrowLeft size={14} /> Use a different account or password
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-start gap-2 border-t border-forest-900/[0.08] bg-ivory-100/60 px-6 py-3.5 text-xs leading-relaxed text-ink-500 sm:px-7">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-forest-600" />
                <span>
                  Repeated failed attempts are throttled and temporarily lock the account. This area is for the site owner only. There is no public sign-up.
                </span>
              </div>
            </div>
          )}

          {statusFailed && !notConfigured && (
            <p className="mt-4 text-center text-xs text-ink-500">Could not reach the server to check the sign-in methods. You can still try signing in.</p>
          )}
        </div>
      </div>
    </div>
  );
}
