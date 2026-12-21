import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { CalendarDays, ExternalLink, Inbox, Landmark, LayoutDashboard, LogOut, ScrollText, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';
import { ADMIN_SESSION_EVENT, adminGet, adminSend, setCsrfToken } from '@/lib/api';
import { useAdminStore, type AdminUser } from '@/lib/store';
import { LogoMark } from '@/components/Logo';
import { Spinner } from '@/components/ui';
import AdminLogin from './AdminLogin';
import AdminDashboard from './AdminDashboard';
import AdminSubmissions from './AdminSubmissions';
import AdminSubmissionDetail from './AdminSubmissionDetail';
import AdminInstitutions from './AdminInstitutions';
import AdminInstitutionDetail from './AdminInstitutionDetail';
import AdminFestivals from './AdminFestivals';
import AdminFestivalDetail from './AdminFestivalDetail';
import AdminAudit from './AdminAudit';
import AdminSecurity from './AdminSecurity';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/submissions', label: 'Moderation', icon: Inbox },
  { to: '/admin/institutions', label: 'Institutions', icon: Landmark },
  { to: '/admin/festivals', label: 'Festivals', icon: CalendarDays },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
  { to: '/admin/security', label: 'Security', icon: ShieldCheck },
];

function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow, noarchive';
    meta.dataset.adminNoindex = 'true';
    document.head.appendChild(meta);
    return () => { meta.remove(); };
  }, []);
}

function AdminShell() {
  const admin = useAdminStore((s) => s.admin)!;
  const clear = useAdminStore((s) => s.clear);
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await adminSend('POST', '/auth/logout');
    } catch {
      /* the session is cleared locally regardless */
    }
    setCsrfToken(null);
    clear();
    setLoggingOut(false);
    navigate('/admin', { replace: true });
  };

  const navLinks = (mobile: boolean) =>
    NAV.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) =>
          clsx(
            'flex items-center gap-2.5 rounded-xl font-semibold no-underline transition',
            mobile ? 'shrink-0 px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm',
            isActive
              ? mobile
                ? 'bg-forest-800 text-ivory-50'
                : 'bg-ivory-50/[0.09] text-ivory-50 shadow-[inset_2px_0_0_0_rgb(var(--c-gold-400))]'
              : mobile
                ? 'text-ink-600 hover:bg-forest-900/[0.06]'
                : 'text-ivory-100/75 hover:bg-ivory-50/[0.06] hover:text-ivory-50',
          )
        }
      >
        <item.icon size={mobile ? 15 : 17} className={clsx('shrink-0', mobile ? 'opacity-90' : 'text-gold-400')} />
        {item.label}
      </NavLink>
    ));

  return (
    <div className="flex min-h-screen flex-col bg-ivory-100 text-ink-900 lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col bg-[linear-gradient(180deg,rgb(var(--c-admin-shell-1))_0%,rgb(var(--c-admin-shell-2))_55%,rgb(var(--c-admin-shell-3))_100%)] text-ivory-50 lg:flex">
        <div className="px-5 pb-5 pt-6">
          <Link to="/admin" className="flex items-center gap-2.5 text-ivory-50 no-underline">
            <LogoMark className="h-9 w-9" />
            <span>
              <span className="block font-display text-base font-semibold leading-none tracking-tight">ULSAVAM</span>
              <span className="mt-1 block text-xs font-bold uppercase tracking-[0.32em] text-gold-300">Kerala, Admin</span>
            </span>
          </Link>
        </div>
        <div className="mx-5 h-px bg-ivory-50/10" />
        <nav className="flex flex-1 flex-col gap-1 px-3 py-5" aria-label="Admin sections">
          {navLinks(false)}
        </nav>
        <div className="space-y-3 px-4 pb-5">
          <div className="rounded-xl border border-ivory-50/10 bg-ivory-50/[0.04] px-3.5 py-3">
            <p className="truncate text-xs font-bold text-ivory-50">{admin.display_name || admin.username}</p>
            <p className="truncate text-xs text-ivory-100/75">@{admin.username}, Owner</p>
          </div>
          <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-2 px-2 text-xs font-semibold text-ivory-100/75 no-underline transition hover:text-ivory-50">
            <ExternalLink size={14} /> View public atlas
          </a>
          <button
            type="button"
            onClick={logout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-ivory-50/15 px-3 py-2.5 text-xs font-bold text-ivory-50 transition hover:bg-ivory-50/10 disabled:opacity-60"
          >
            {loggingOut ? <Spinner /> : <LogOut size={15} />} Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 border-b border-forest-900/10 bg-ivory-50/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link to="/admin" className="flex items-center gap-2 text-forest-900 no-underline">
              <LogoMark className="h-7 w-7" />
              <span className="font-display text-base font-semibold leading-none tracking-tight">ULSAVAM <span className="text-xs font-sans font-bold uppercase tracking-[0.2em] text-gold-600">Admin</span></span>
            </Link>
            <button type="button" onClick={logout} disabled={loggingOut} className="inline-flex items-center gap-1.5 rounded-lg border border-forest-900/12 px-2.5 py-1.5 text-xs font-bold text-forest-800" aria-label="Sign out">
              {loggingOut ? <Spinner /> : <LogOut size={14} />} Sign out
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2.5" aria-label="Admin sections">
            {navLinks(true)}
          </nav>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-7 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
        <footer className="border-t border-forest-900/[0.07] px-4 py-4 text-center text-xs text-ink-500 sm:px-7">
          ULSAVAM KERALA owner panel, private &amp; not indexed, every action is written to the audit log
        </footer>
      </div>
    </div>
  );
}

function AdminBoot() {
  return (
    <div className="grid min-h-screen place-items-center bg-forest-950 text-ivory-100">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="h-12 w-12" />
        <div className="flex items-center gap-2 text-xs font-medium text-ivory-100/70">
          <Spinner className="text-gold-400" /> Checking your session…
        </div>
      </div>
    </div>
  );
}

export default function AdminApp() {
  useNoIndex();
  const admin = useAdminStore((s) => s.admin);
  const checked = useAdminStore((s) => s.checked);
  const [bootFailed, setBootFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const onUnauthorized = () => {
      setCsrfToken(null);
      useAdminStore.getState().clear();
    };
    window.addEventListener(ADMIN_SESSION_EVENT, onUnauthorized);
    adminGet<{ admin: AdminUser; csrf_token: string }>('/auth/me')
      .then((res) => {
        if (!alive) return;
        setCsrfToken(res.csrf_token);
        useAdminStore.getState().setSession(res.admin, res.csrf_token);
      })
      .catch(() => {
        if (alive) useAdminStore.getState().setChecked(true);
      });
    return () => {
      alive = false;
      window.removeEventListener(ADMIN_SESSION_EVENT, onUnauthorized);
    };
  }, []);

  if (!checked) return <AdminBoot />;
  if (!admin) return <AdminLogin />;

  return (
    <Routes>
      <Route element={<AdminShell />}>
        <Route index element={<AdminDashboard />} />
        <Route path="submissions" element={<AdminSubmissions />} />
        <Route path="submissions/:id" element={<AdminSubmissionDetail />} />
        <Route path="institutions" element={<AdminInstitutions />} />
        <Route path="institutions/new" element={<AdminInstitutionDetail />} />
        <Route path="institutions/:id" element={<AdminInstitutionDetail />} />
        <Route path="festivals" element={<AdminFestivals />} />
        <Route path="festivals/new" element={<AdminFestivalDetail />} />
        <Route path="festivals/:id" element={<AdminFestivalDetail />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="security" element={<AdminSecurity />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
