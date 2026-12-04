// Tests de Jest del shell y de common (jest-expo + Testing Library). Los de las pantallas son del agente.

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

/** Los componentes de common: formulario ligado a React Hook Form, variantes, formato, colección vacía, orden y stores. */
function commonTest(model) {
  return generated(
    'src/test/common.test.tsx',
    `${HEADER(model.name)}import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import { Button } from '../common/components/button/button';
import { buttonTextVariants, buttonVariants } from '../common/components/button/button.variants';
import { DataTable } from '../common/components/data-table/data-table';
import { formatValue } from '../common/lib/format';
import { fieldValue } from '../common/lib/record';
import { FormSection } from '../common/sections/form-section';
import { confirm, useConfirmStore } from '../common/stores/confirm.store';
import { useToastStore } from '../common/stores/toast.store';

interface Contact {
  name: string;
  topic: string;
  news: boolean;
}

function ContactForm({ onSubmit }: { onSubmit: (values: Contact) => void }) {
  const form = useForm<Contact>({ defaultValues: { name: '', topic: 'sales', news: false } });
  return (
    <FormSection
      title="Contact"
      form={form}
      fields={[
        { name: 'name', label: 'Name', widget: 'input', required: true },
        { name: 'topic', label: 'Topic', widget: 'select', options: [{ value: 'sales', label: 'Sales' }, { value: 'support', label: 'Support' }] },
        { name: 'news', label: 'News', widget: 'toggle' },
      ]}
      onSubmit={onSubmit}
      actions={(submit) => <Button onPress={submit}>Send</Button>}
    />
  );
}

test('a form section binds every control to the form, named by its label', async () => {
  const sent: Contact[] = [];
  await render(<ContactForm onSubmit={(values) => sent.push(values)} />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Ada');
  await fireEvent.press(screen.getByRole('combobox', { name: 'Topic' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Support' }));
  await fireEvent.press(screen.getByRole('switch', { name: 'News' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(sent).toEqual([{ name: 'Ada', topic: 'support', news: true }]));
});

test('variants are literal theme classes, the text styled apart from its box', () => {
  expect(buttonVariants({ variant: 'primary', appearance: 'solid' })).toContain('bg-primary');
  expect(buttonTextVariants({ variant: 'primary', appearance: 'solid' })).toContain('text-primary-content');
  expect(buttonTextVariants({ variant: 'primary', appearance: 'outline' })).toContain('text-primary');
});

test('reads nested fields and formats values', () => {
  expect(fieldValue({ category: { name: 'Lamps' } }, 'category.name')).toBe('Lamps');
  expect(formatValue(true, 'boolean')).toBe('✓');
  expect(formatValue('not a date', 'date')).toBe('not a date');
});

test('shows the empty state of a collection', async () => {
  await render(<DataTable columns={[{ field: 'name', label: 'Name' }]} rows={[]} rowKey={() => ''} empty="Nothing yet" />);
  expect(screen.getByText('Nothing yet')).toBeOnTheScreen();
});

test('a table is a card per row, sorted from its bar', async () => {
  const changes: unknown[] = [];
  await render(
    <DataTable
      columns={[
        { field: 'name', label: 'Name', sortable: true },
        { field: 'stock', label: 'Stock', format: 'number' },
      ]}
      rows={[{ id: '1', name: 'Desk', stock: 3 }]}
      rowKey={(row) => row.id}
      onSortChange={(sort) => changes.push(sort)}
    />,
  );
  expect(screen.getByText('Desk')).toBeOnTheScreen();
  expect(screen.getByText('Stock')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Name' }));
  expect(changes).toEqual([{ field: 'name', direction: 'asc' }]);
});

test('resolves a confirmation with the answer', async () => {
  const answer = confirm('Delete?');
  expect(useConfirmStore.getState().request?.message).toBe('Delete?');
  useConfirmStore.getState().answer(true);
  await expect(answer).resolves.toBe(true);
});

test('queues and dismisses toasts', () => {
  jest.useFakeTimers();
  useToastStore.getState().show('Saved');
  const [toast] = useToastStore.getState().toasts;
  expect(toast?.message).toBe('Saved');
  useToastStore.getState().dismiss(toast?.id ?? 0);
  expect(useToastStore.getState().toasts).toHaveLength(0);
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});
`
  );
}

export const TEST_SETUP_FILE = 'src/test/setup.ts';

export function testFiles(model) {
  return [setupFile(model), guardTest(model), commonTest(model)];
}
