// Tests de Jest del shell (jest-expo + Testing Library). Los de las pantallas son del agente.

import { HEADER, generated } from './render.js';

function guardTest(model) {
  const login = model.routing.login ? model.page(model.routing.login)?.path : null;
  const forbidden = model.routing.forbidden ? model.page(model.routing.forbidden)?.path : null;
  const anonymous = login
    ? `expect(screen.getByText('redirect:${login}?redirect=%2Fprivate')).toBeOnTheScreen();`
    : `expect(screen.queryByText('secret')).toBeNull();`;
  const noRole = forbidden ? `expect(screen.getByText('redirect:${forbidden}')).toBeOnTheScreen();` : `expect(screen.queryByText('secret')).toBeNull();`;
  return generated(
    'src/test/guard.test.tsx',
    `${HEADER(model.name)}import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Guard } from '../common/navigation/guard';
import { useSessionStore } from '../common/stores/session.store';

jest.mock('expo-router', () => {
  const { Text: Shown } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <Shown>{\`redirect:\${href}\`}</Shown>,
    Link: ({ children }: { children: unknown }) => children,
    usePathname: () => '/private',
  };
});

const page = (roles: string[] = []) => ({ authenticated: true, roles, permissions: [] });
const secret = <Text>secret</Text>;

afterEach(() => useSessionStore.getState().signOut());

test('a public page is shown to anyone', async () => {
  await render(<Guard access={{ authenticated: false, roles: [], permissions: [] }}>{secret}</Guard>);
  expect(screen.getByText('secret')).toBeOnTheScreen();
});

test('an anonymous user is sent to sign in', async () => {
  await render(<Guard access={page()}>{secret}</Guard>);
  ${anonymous}
});

test('a user without the role does not see the page', async () => {
  useSessionStore.getState().signIn({ id: '1', name: 'Ada', roles: ['editor'], permissions: [] }, 'token');
  await render(<Guard access={page(['admin'])}>{secret}</Guard>);
  ${noRole}
});

test('a user with the role sees the page', async () => {
  useSessionStore.getState().signIn({ id: '1', name: 'Ada', roles: ['admin'], permissions: [] }, 'token');
  await render(<Guard access={page(['admin'])}>{secret}</Guard>);
  expect(screen.getByText('secret')).toBeOnTheScreen();
});
`
  );
}

/**
 * Lo que los tests de Jest no pueden cargar: MMKV es un módulo nativo (Nitro) que solo existe en el móvil. Se
 * sustituye por un almacenamiento en memoria con la misma API (la que usa src/common/lib/storage.ts).
 */
function setupFile(model) {
  return generated(
    'src/test/setup.ts',
    `${HEADER(model.name)}// Runs before every test file (jest.setupFiles in package.json).

// MMKV is native code (Nitro): tests get an in-memory store with the same API.
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string>>();
  return {
    createMMKV: ({ id }: { id: string }) => {
      const store = stores.get(id) ?? new Map<string, string>();
      stores.set(id, store);
      return {
        getString: (key: string) => store.get(key),
        set: (key: string, value: string | number | boolean) => store.set(key, String(value)),
        remove: (key: string) => store.delete(key),
        clearAll: () => store.clear(),
      };
    },
  };
});
`
  );
}

export const TEST_SETUP_FILE = 'src/test/setup.ts';

export function testFiles(model) {
  return [setupFile(model), guardTest(model)];
}
