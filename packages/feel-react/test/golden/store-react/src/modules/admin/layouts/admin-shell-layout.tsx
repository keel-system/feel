import { Link, Outlet } from '@tanstack/react-router';
import { useBreadcrumbs } from '../../../common/breadcrumbs.gen';
import { messages } from '../../../common/messages';
import { APP_TITLE, NAVIGATION } from '../../../common/navigation.gen';
import { OfflineBanner } from '../../../common/components/offline-banner/offline-banner';
import { LocaleSelect } from '../../../common/components/locale-select/locale-select';
import { useSignOut } from '../../../common/hooks/use-sign-out';
import { canAccess, useSessionStore } from '../../../common/stores/session.store';

/**
 * Layout "admin-shell".
 * Design: https://www.figma.com/design/fixture/store?node-id=1-2
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
export function AdminShellLayout() {
  const user = useSessionStore((state) => state.user);
  const signOut = useSignOut();
  const crumbs = useBreadcrumbs();
  const items = NAVIGATION.filter((item) => !item.authenticated || (user !== null && canAccess(user, item)));
  return (
    <div className="flex min-h-screen flex-col" data-feel-layout="admin/admin-shell">
      <header data-feel-region="header" className="navbar bg-base-100 shadow-sm">
        <div className="flex-1">
          <Link to="/" className="btn btn-ghost text-xl">
            {APP_TITLE}
          </Link>
        </div>
        <nav className="flex-none" aria-label="Main">
          <ul className="menu menu-horizontal px-1">
            {items.map((item) => (
              <li key={item.module}>
                <Link to={item.to} activeProps={{ className: 'menu-active' }}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <LocaleSelect />
        {user ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void signOut()}>
            {messages.signOut}
          </button>
        ) : null}
      </header>
      <div className="contents" data-feel-region="notices">
        <OfflineBanner />
      </div>
      <nav data-feel-region="breadcrumbs" aria-label={messages.breadcrumbs} className="breadcrumbs px-4 text-sm">
        <ul>
          {crumbs.map((crumb) => (
            <li key={crumb.to}>
              {crumb.current ? (
                <span aria-current="page">{crumb.label}</span>
              ) : (
                <Link to={crumb.to} params={crumb.params as never}>
                  {crumb.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-1">
        <main data-feel-region="content" className="min-w-0 flex-1 p-4">
          <Outlet />
        </main>
      </div>

    </div>
  );
}
