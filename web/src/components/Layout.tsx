import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { useMe, useUpdateProfile } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { IconChevronLeft, IconCompass, IconHome, IconPlus, IconUser, IconWallet } from '@/components/Icons';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { NicknamePrompt } from '@/components/NicknamePrompt';
import { profileLocale, setLocale, useLocale, useT, type UiLocale } from '@/i18n';

/** One-tap language switch: shows the language you would switch TO. zh-TW stays selectable in Profile. */
function LanguageToggle() {
  const t = useT();
  const locale = useLocale();
  const { session } = useSession();
  const me = useMe();
  const update = useUpdateProfile();
  const next: UiLocale = locale === 'en' ? 'zh-CN' : 'en';
  const toggle = () => {
    setLocale(next);
    if (session.status === 'signedIn' && me.data) update.mutate({ displayName: me.data.displayName, locale: profileLocale(next) });
  };
  return (
    <button type="button" className="btn ghost sm lang-toggle" aria-label={t.nav.language} onClick={toggle}>
      {locale === 'en' ? '中文' : 'EN'}
    </button>
  );
}

/** App frame: top bar + bottom tab bar on phones, left rail from 900px. Pushed screens (session pages) hide the tab bar. */
export function Layout() {
  const t = useT();
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const signedIn = session.status === 'signedIn';
  const pushed = /^\/(e\/|events\/new)/.test(location.pathname);
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(signedIn ? '/' : '/explore'));

  const item = (to: string, label: string, Icon: typeof IconHome, opts: { end?: boolean; railOnly?: boolean } = {}) => (
    <NavLink to={to} end={opts.end} className={({ isActive }) => `${isActive ? 'active' : ''} ${opts.railOnly ? 'rail-only' : ''}`.trim()}>
      <Icon />
      <span>{label}</span>
    </NavLink>
  );

  return (
    <div className={`app ${pushed ? 'no-tabbar' : ''}`}>
      <header className="topbar">
        {pushed ? (
          <button type="button" className="icon-btn" aria-label={t.nav.back} onClick={back}>
            <IconChevronLeft />
          </button>
        ) : null}
        <Link to="/" className="brand">
          <img src="/favicon.svg" alt="" />
          {t.appName}
        </Link>
        <span className="spacer" />
        <LanguageToggle />
        {!signedIn ? (
          <Link to="/sign-in" className="btn ghost sm">
            {t.nav.signIn}
          </Link>
        ) : null}
      </header>
      <main className="container">
        <NicknamePrompt />
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <nav className="tabbar" aria-label="main">
        <Link to="/" className="brand">
          <img src="/favicon.svg" alt="" />
          {t.appName}
        </Link>
        {item('/', t.nav.home, IconHome, { end: true })}
        {item('/explore', t.nav.explore, IconCompass)}
        {signedIn ? item('/money', t.nav.money, IconWallet) : null}
        {item('/profile', t.nav.profile, IconUser)}
        {signedIn ? item('/events/new', t.home.newEvent, IconPlus, { railOnly: true }) : null}
        <LanguageToggle />
      </nav>
    </div>
  );
}
