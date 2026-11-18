import { Link, Outlet } from '@tanstack/react-router';
import { messages } from '../../../common/messages';
import { APP_TITLE, NAVIGATION } from '../../../common/navigation.gen';
import { useSessionStore } from '../../../common/stores/session.store';

/**
 * Layout "admin-shell".
 * Design: https://www.figma.com/design/fixture/store?node-id=1-2
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
export function AdminShellLayout() {
  const user = useSessionStore((state) => state.user);
  const signOut = useSessionStore((state) => state.signOut);
  const items = NAVIGATION.filter(
    (item) =>
      !item.authenticated ||
      (user !== null && (item.roles.length === 0 || item.roles.some((role) => user.roles.includes(role)))),
  );
  return (
    <div className="flex min-h-screen flex-col">
      <header className="navbar bg-base-100 shadow-sm">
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
        {user ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
            {messages.signOut}
          </button>
        ) : null}
      </header>
      <div className="breadcrumbs px-4 text-sm">
        {/* TODO(feel): breadcrumbs from the current route matches */}
      </div>
      <div className="flex flex-1">
        <main className="min-w-0 flex-1 p-4">
          <Outlet />
        </main>
      </div>

    </div>
  );
}
