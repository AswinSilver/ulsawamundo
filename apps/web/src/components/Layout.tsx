import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Search, Sun } from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Logo } from './Logo';
import { HeaderCalendar } from './HeaderCalendar';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, search]);
  return null;
}

export function Header() {
  const { t, lang, toggleLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const desktopNav = [
    { to: '/', label: t('Map', 'മാപ്പ്'), end: true },
    { to: '/upcoming', label: t('Upcoming', 'വരാനിരിക്കുന്നവ') },
    { to: '/explore', label: t('Explore', 'അന്വേഷിക്കുക') },
    { to: '/calendar', label: t('Calendar', 'കലണ്ടർ') },
  ];
  return (
    <header className="sticky top-0 z-50 bg-paper">
      <div className="container-x flex h-16 items-center justify-between gap-3">
        <Logo />
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
          {desktopNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'py-1.5 text-[15px] font-medium no-underline transition-colors',
                  isActive ? 'font-semibold text-flame' : 'text-ink-700 hover:text-ink-900 hover:underline',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <HeaderCalendar />
          <Link
            to="/search"
            className="grid h-10 w-10 place-items-center rounded-[4px] text-ink-700 transition-colors hover:bg-sunk hover:text-ink-900 lg:hidden"
            aria-label={t('Search', 'തിരയുക')}
            title={t('Search', 'തിരയുക')}
          >
            <Search size={18} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex h-10 items-center rounded-[4px] border border-rule px-2.5 font-ml text-sm font-medium text-ink-700 transition-colors hover:border-ink-700 hover:text-ink-900"
            aria-label={t('Switch to Malayalam', 'Switch to English')}
            title={t('Switch to Malayalam', 'Switch to English')}
          >
            {lang === 'en' ? 'മലയാളം' : 'English'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="grid h-10 w-10 place-items-center rounded-[4px] text-ink-700 transition-colors hover:bg-sunk hover:text-ink-900"
            aria-label={
              theme === 'dark'
                ? t('Switch to light mode', 'ലൈറ്റ് മോഡിലേക്ക് മാറുക')
                : t('Switch to dark mode', 'ഡാർക്ക് മോഡിലേക്ക് മാറുക')
            }
            title={theme === 'dark' ? t('Light mode', 'ലൈറ്റ് മോഡ്') : t('Dark mode', 'ഡാർക്ക് മോഡ്')}
          >
            {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
          <Link to="/contribute" className="btn-primary btn-sm ml-1 hidden no-underline lg:inline-flex">
            {t('Add a festival', 'ഉത്സവം ചേർക്കുക')}
          </Link>
        </div>
      </div>
      <div className="kasavu" aria-hidden />
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  const linkCls = 'text-sm text-ink-600 no-underline transition-colors hover:text-ink-900 hover:underline';
  // On phones the bottom nav already carries Map, Upcoming and Add, so the footer
  // keeps only the links that live nowhere else on a small screen.
  const links = [
    { to: '/', label: t('District map', 'ജില്ലാ മാപ്പ്'), className: 'hidden sm:inline' },
    { to: '/upcoming', label: t('Upcoming', 'വരാനിരിക്കുന്നവ'), className: 'hidden sm:inline' },
    { to: '/explore', label: t('Districts', 'ജില്ലകൾ'), className: '' },
    { to: '/calendar', label: t('Calendar', 'കലണ്ടർ'), className: '' },
    { to: '/contribute', label: t('Add a festival', 'ഉത്സവം ചേർക്കുക'), className: 'hidden sm:inline' },
    { to: '/about', label: t('About the project', 'പ്രോജക്ടിനെക്കുറിച്ച്'), className: '' },
    { to: '/search', label: t('Search', 'തിരയുക'), className: 'hidden lg:inline' },
  ];
  return (
    <footer className="border-t border-rule bg-paper">
      <div className="container-x flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <div className="flex flex-col gap-2">
          <Logo />
          <p className="max-w-md text-[13px] leading-snug text-ink-600">
            {t(
              'Temple and church festival dates, checked by hand before publishing.',
              'കേരളത്തിലെ ക്ഷേത്ര-പള്ളി ഉത്സവ തീയതികൾ, പരിശോധിച്ചതിന് ശേഷം പ്രസിദ്ധീകരിക്കുന്നു.',
            )}
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Footer">
          {links.map((item) => (
            <Link key={item.to} to={item.to} className={clsx(linkCls, item.className)}>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

function MobileNav() {
  const { t } = useI18n();
  const mobileNav = [
    { to: '/', label: t('Map', 'മാപ്പ്'), end: true },
    { to: '/upcoming', label: t('Upcoming', 'വരുന്നവ') },
    { to: '/contribute', label: t('Add', 'ചേർക്കുക') },
  ];
  return (
    <nav
      className="pub-bottom-nav fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-paper lg:hidden"
      aria-label="Primary mobile"
    >
      <div className="mx-auto grid max-w-md grid-cols-3">
        {mobileNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              clsx(
                'flex min-h-[48px] items-center justify-center px-1 text-center text-sm no-underline transition-colors',
                isActive ? 'font-semibold text-flame' : 'font-medium text-ink-700 hover:text-ink-900',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function Layout() {
  const { t } = useI18n();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(location.pathname);

  // Move keyboard and screen-reader focus to the new page's main landmark after
  // client-side navigation, so focus never stays behind on a header link.
  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  const skipToMain = (event: MouseEvent<HTMLAnchorElement>) => {
    const main = document.getElementById('main-content');
    if (!main) return;
    event.preventDefault();
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="pub flex min-h-screen flex-col overflow-x-hidden bg-paper text-ink-900">
      <a href="#main-content" className="skip-link" onClick={skipToMain}>
        {t('Skip to main content', 'പ്രധാന ഉള്ളടക്കത്തിലേക്ക് പോകുക')}
      </a>
      <ScrollToTop />
      <Header />
      <main id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 scroll-mt-24 focus:outline-none">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <div className="pb-[49px] lg:pb-0">
        <Footer />
      </div>
      <MobileNav />
    </div>
  );
}
