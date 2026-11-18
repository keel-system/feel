import { Link, Outlet } from '@tanstack/react-router';
import { messages } from '../messages';
import { APP_TITLE, NAVIGATION } from '../navigation.gen';
import { useSessionStore } from '../stores/session.store';

/**
 * Layout "main".
 * Design: https://www.figma.com/design/fixture/store?node-id=1-1
 * Compose it with @feel-system/ui and the tokens of src/app/theme/theme.css.
 */
export function MainLayout() {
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
        {user ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
            {messages.signOut}
          </button>
        ) : null}
      </header>
      <div className="flex flex-1">
        <aside className="w-64 shrink-0 bg-base-200">
          <nav aria-label="Sections">
            <ul className="menu w-full">
              {items.map((item) => (
                <li key={item.module}>
                  <Link to={item.to} activeProps={{ className: 'menu-active' }}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4">
          <Outlet />
        </main>
      </div>
      <footer className="footer footer-center bg-base-200 p-4 text-base-content">
        <p>{APP_TITLE}</p>
      </footer>
    </div>
  );
}
