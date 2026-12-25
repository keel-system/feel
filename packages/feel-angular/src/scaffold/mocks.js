// Mocks: los handlers MSW de todos los servicios juntos (feel-core, gen/code/mocks.js) sirven al navegador en desarrollo
// (src/app/start-mocks.ts) y a los tests (src/test/server.ts). Aquí, el test de la capa HTTP (mock, error tipado,
// cancelación y sesión) y las imágenes de los ejemplos del contrato, fuera de public/: no se publican sin mocks.

import fs from 'node:fs';
import { authOf, handlersFile, probeQuery, serverFile } from '@feel-system/feel-core/gen/code';
import { operationMember, serviceQueries } from './api.js';
import { MEDIA_DIR } from './project.js';
import { apiFile, generated, HEADER, literal, relativeImport, str } from './render.js';

function apiTest(model) {
  const op = probeQuery(model);
  if (!op) return [];
  const file = 'src/test/api.spec.ts';
  const path = str(op.path.replace(/\{([^}]+)\}/g, ':$1'));
  const method = op.method.toLowerCase();
  const refresh = authOf(model)?.ops.refresh;
  const token = authOf(model)?.token.storage === 'cookie' ? null : 'expired';
  const renewed = refresh && refresh.success.body !== null && token
    ? `

  it('renews the session once after a 401 and repeats the requests', async () => {
    let renewals = 0;
    server.use(
      http.${refresh.method.toLowerCase()}(apiUrl(${str(refresh.path)}), () => {
        renewals += 1;
        return HttpResponse.json(${literal(refresh.success.body, '        ')});
      }),
      http.${method}(apiUrl(${path}), ({ request }) =>
        request.headers.get('Authorization') === 'Bearer expired' ? new HttpResponse(null, { status: 401 }) : HttpResponse.json(${literal(op.success.body, '        ')}),
      ),
    );
    TestBed.inject(SessionStore).signIn({ id: '1', name: 'Ada', roles: [], permissions: [] }, 'expired');
    const { client, options } = setup();
    await Promise.all([client.fetchQuery(options), new QueryClient().fetchQuery(options)]);
    expect(renewals).toBe(1);
    expect(TestBed.inject(SessionStore).token()).not.toBe('expired');
  });`
    : '';
  const ends = `

  it('ends the session after a 401 that cannot be renewed', async () => {
    server.use(${refresh ? `\n      http.${refresh.method.toLowerCase()}(apiUrl(${str(refresh.path)}), () => new HttpResponse(null, { status: 401 })),` : ''}
      http.${method}(apiUrl(${path}), () => new HttpResponse(null, { status: 401 })),
    );
    const session = TestBed.inject(SessionStore);
    session.signIn({ id: '1', name: 'Ada', roles: [], permissions: [] }, ${token ? str(token) : 'null'});
    const { client, options } = setup();
    await expect(client.fetchQuery(options)).rejects.toMatchObject({ status: 401 });
    expect(session.user()).toBeNull();
  });`;
  return [
    generated(
      file,
      `${HEADER(model.name)}import { TestBed } from '@angular/core/testing';
import { CancelledError, QueryClient } from '@tanstack/angular-query';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ${serviceQueries(op.service)} } from ${str(relativeImport(file, apiFile(op.service, 'queries.gen.ts')))};
import { appConfig } from '../app/app.config';
import { ApiError, apiUrl } from '../common/lib/http';
import { SessionStore } from '../common/stores/session.store';
import { server } from './server';

/** A fresh cache and the options of the operation, with the providers of the app. */
const setup = () => ({
  client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  options: TestBed.inject(${serviceQueries(op.service)}).${operationMember(op)}(),
});

describe('${op.service}.${op.operationId}', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: appConfig.providers });
  });

  it('is served by the mocks', async () => {
    const { client, options } = setup();
    await expect(client.fetchQuery(options)).resolves.toEqual(${literal(op.success.body, '    ')});
  });

  it('turns an error status into an ApiError', async () => {
    server.use(http.${method}(apiUrl(${path}), () => HttpResponse.json({ title: 'Boom' }, { status: 500 })));
    const { client, options } = setup();
    const error: unknown = await client.fetchQuery(options).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, body: { title: 'Boom' } });
  });

  it('aborts the HTTP request when the query is cancelled', async () => {
    let signal: AbortSignal | undefined;
    server.use(
      http.${method}(apiUrl(${path}), async ({ request }) => {
        signal = request.signal;
        await delay('infinite');
        return HttpResponse.json(null);
      }),
    );
    const { client, options } = setup();
    const pending = client.fetchQuery(options);
    await vi.waitFor(() => expect(signal).toBeDefined());
    await client.cancelQueries({ queryKey: options.queryKey });
    await expect(pending).rejects.toBeInstanceOf(CancelledError);
    await vi.waitFor(() => expect(signal?.aborted).toBe(true));
  });${renewed}${ends}
});
`
    )
  ];
}

/**
 * Las imágenes de los ejemplos de los contratos (`model.media`): los mocks las nombran por su URL
 * (/feel-media/<servicio>/<archivo>). Las publican las configuraciones con mocks de angular.json, nunca la de producción.
 */
const mediaFiles = (model) => (model.media ?? []).map((m) => generated(`${MEDIA_DIR}/${m.service}/${m.file}`, fs.readFileSync(m.source)));

export function mockFiles(model) {
  return [handlersFile(model), serverFile(model), ...apiTest(model), ...mediaFiles(model)];
}
