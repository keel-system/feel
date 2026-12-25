// Los tests que se emiten: las guardas, las piezas comunes y un humo de las páginas públicas, con la app de verdad (sus rutas, su
// configuración) contra los handlers de MSW. `renderAt` también es la base de los tests que escriba el agente.

import { words } from '@feel-system/feel-core/gen';
import { pageReads, pageSearch } from '@feel-system/feel-core/gen/code';
import { ANGULAR } from './platform.js';
import { HEADER, generated, str } from './render.js';

const humanize = (name) => {
  const text = words(name).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function renderRoute(header) {
  return `${header}import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query';
import { App } from '../app/app';
import { appConfig } from '../app/app.config';
import { type SessionUser, SessionStore } from '../common/stores/session.store';

/**
 * Renders the real app at \`path\` with a fresh cache, against the mocked backend. Pass \`user\` to enter
 * authenticated pages (\`{ id: '1', name: 'Ada', roles: ['admin'], permissions: [] }\`).
 */
export async function renderAt(path: string, { user = null }: { user?: SessionUser | null } = {}) {
  TestBed.configureTestingModule({
    providers: [
      ...appConfig.providers,
      { provide: QueryClient, useFactory: () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }) },
    ],
  });
  const session = TestBed.inject(SessionStore);
  if (user) session.signIn(user, 'test-token');
  else session.signOut();
  const router = TestBed.inject(Router);
  const fixture = TestBed.createComponent(App);
  await router.navigateByUrl(path);
  await fixture.whenStable();
  return { fixture, router, queryClient: TestBed.inject(QueryClient) };
}
`;
}

function guardsTest(model, header) {
  const pathOf = (ref) => (ref ? (model.page(ref)?.path ?? null) : null);
  const login = pathOf(model.routing.login);
  const forbidden = pathOf(model.routing.forbidden);
  return `${header}import { TestBed } from '@angular/core/testing';
import { type ActivatedRouteSnapshot, RedirectCommand, type RouterStateSnapshot, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { requireAccess } from '../app/guards';
import { type SessionUser, SessionStore } from '../common/stores/session.store';

const page = (roles: string[], permissions: string[] = []) => ({ authenticated: true, roles, permissions });

/** What the guard answers to a user: true, or where it sends them. */
function enter(user: SessionUser | null, access: Parameters<typeof requireAccess>[0]): unknown {
  const session = TestBed.inject(SessionStore);
  if (user) session.signIn(user, 'token');
  else session.signOut();
  const answer = TestBed.runInInjectionContext(() => requireAccess(access)({} as ActivatedRouteSnapshot, { url: '/private' } as RouterStateSnapshot));
  return answer instanceof RedirectCommand ? answer.redirectTo.toString() : answer === true ? true : String(answer);
}

describe('requireAccess', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('lets anyone into a public page', () => {
    expect(enter(null, { ...page([]), authenticated: false })).toBe(true);
  });

  it('stops an anonymous user at an authenticated page', () => {
    expect(enter(null, page([]))).toBe(${str(login ? `${login}?redirect=%2Fprivate` : '/__not-found')});
  });

  it('requires one of the roles and all the permissions', () => {
    const user = { id: '1', name: 'Ada', roles: ['editor'], permissions: ['orders:read'] };
    expect(enter(user, page(['admin']))).toBe(${str(forbidden ?? '/__not-found')});
    expect(enter(user, page(['editor']))).toBe(true);
    expect(enter(user, page([], ['orders:read', 'orders:write']))).not.toBe(true);
    expect(enter(user, page(['editor'], ['orders:read']))).toBe(true);
  });
});
`;
}

const commonTest = (header) => `${header}import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { screen } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ConfirmDialog } from '../common/components/confirm-dialog/confirm-dialog';
import { DataTable } from '../common/components/data-table/data-table';
import { injectForm } from '../common/lib/form';
import { messages } from '../common/messages';
import { FormSection } from '../common/sections/form-section';
import { ConfirmStore } from '../common/stores/confirm.store';
import { ToastStore } from '../common/stores/toast.store';

const sent = vi.fn();

@Component({
  selector: 'app-contact-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormSection],
  template: \`
    <app-form-section heading="Contact" [form]="form" [fields]="fields" [send]="send">
      <ng-template #actions><button type="submit">Send</button></ng-template>
    </app-form-section>
  \`,
})
class ContactForm {
  protected readonly form = injectForm({ schema: z.object({ name: z.string().min(1, 'Name is required') }), defaults: () => ({ name: '' }) });
  protected readonly fields = [{ name: 'name', label: 'Name', widget: 'input', required: true }] as const;
  protected readonly send = sent;
}

@Component({
  selector: 'app-people',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable],
  template: \`<app-data-table [columns]="columns" [rows]="rows()" [rowKey]="key" [sort]="null" (sortChange)="sorted($event)" />\`,
})
class People {
  readonly rows = signal<{ id: string; name: string }[]>([]);
  protected readonly columns = [{ field: 'name', label: 'Name', sortable: true }] as const;
  protected readonly key = (row: { id: string }) => row.id;
  protected readonly sorted = sent;
}

describe('common', () => {
  it('validates a form with its schema before sending it', async () => {
    sent.mockClear();
    await TestBed.createComponent(ContactForm).whenStable();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(sent).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Name/), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await vi.waitFor(() => expect(sent).toHaveBeenCalledWith({ name: 'Ada' }));
    expect(screen.queryByText('Name is required')).not.toBeInTheDocument();
  });

  it('shows rows, their empty state and sorts by a header', async () => {
    sent.mockClear();
    const fixture = TestBed.createComponent(People);
    await fixture.whenStable();
    expect(screen.getByText(messages.empty)).toBeInTheDocument();
    fixture.componentInstance.rows.set([{ id: '1', name: 'Ada' }]);
    await fixture.whenStable();
    expect(screen.getByRole('cell', { name: 'Ada' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Name' }));
    expect(sent).toHaveBeenCalledWith({ field: 'name', direction: 'asc' });
  });

  it('resolves a confirmation with the button pressed', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const answer = TestBed.inject(ConfirmStore).ask('Delete it?', 'error');
    await fixture.whenStable();
    // jsdom does not open a <dialog>: its content is there, hidden.
    await userEvent.setup().click(screen.getByRole('button', { name: messages.confirm, hidden: true }));
    await expect(answer).resolves.toBe(true);
  });

  it('queues and dismisses toasts', () => {
    const store = TestBed.inject(ToastStore);
    store.show('Saved');
    const [toast] = store.toasts();
    expect(toast?.message).toBe('Saved');
    store.dismiss(toast?.id ?? 0);
    expect(store.toasts()).toHaveLength(0);
  });
});
`;

/** Humo de las páginas públicas sin parámetros: se pintan contra los mocks. */
function pagesTest(model, header) {
  const pages = model.pages.filter((p) => p.access === 'public' && p.routeParams.length === 0 && p.path !== '/');
  const cases = pages.map((page) => {
    const title = page.title ?? humanize(page.name);
    const ctx = { model, page, platform: ANGULAR, search: new Map(pageSearch(page)), uses: {} };
    const read = pageReads(ctx).find(({ section }) => section.type === 'table');
    const row = read?.read.collection.row;
    const column = row ? read.section.columns.find((c) => (!c.format || c.format === 'text') && typeof row[c.field] === 'string') : null;
    const rowCheck = column ? `\n    expect(await screen.findAllByText(${str(row[column.field])})).not.toHaveLength(0);` : '';
    return `  it('renders ${page.id} at ${page.path}', async () => {
    await renderAt(${str(page.path)});
    expect(await screen.findByRole('heading', { level: 1, name: ${str(title)} })).toBeInTheDocument();${rowCheck}
  });`;
  });
  if (!cases.length) return null;
  return `${header}import { screen } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { renderAt } from './render-route';

describe('pages', () => {
${cases.join('\n\n')}
});
`;
}

export function testFiles(model, { header }) {
  const pages = pagesTest(model, header);
  return [
    generated('src/test/render-route.ts', renderRoute(header)),
    generated('src/test/guards.spec.ts', guardsTest(model, header)),
    generated('src/test/common.spec.ts', commonTest(header)),
    ...(pages ? [generated('src/test/pages.spec.ts', pages)] : [])
  ];
}
