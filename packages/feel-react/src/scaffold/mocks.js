// Mocks: los handlers MSW de todos los servicios juntos (src/app/mocks.gen.ts), que sirven al
// navegador en desarrollo (main.tsx los carga perezosamente si VITE_API_MOCKS=true) y a los tests
// (src/test/server.ts). Y el test de la capa HTTP: mock, error tipado y cancelación. Y las imágenes de los
// ejemplos del contrato (feel contract examples), fuera de public/: no se publican sin mocks.

import fs from 'node:fs';
import { camelCase } from '@feel-system/feel-core/gen';
import { MEDIA_DIR } from './project.js';
import { HEADER, apiFile, generated, literal, relativeImport, str } from './render.js';
import { probeQuery, queryName } from './api.js';

const HANDLERS = 'src/app/mocks.gen.ts';

function handlersFile(model) {
  const imports = model.services.map(
    (s) => `import { ${camelCase(s)}Handlers } from ${str(relativeImport(HANDLERS, apiFile(s, 'mocks.gen.ts')))};`
  );
  const list = model.services.map((s) => `...${camelCase(s)}Handlers`).join(', ');
  return generated(
    HANDLERS,
    `${HEADER(model.name)}${imports.length ? `${imports.join('\n')}\n\n` : ''}/** Every mocked backend operation, for the browser worker and the test server. */
export const handlers = [${list}]${list ? '' : ' as const'};
`
  );
}

function serverFile(model) {
  return generated(
    'src/test/server.ts',
    `${HEADER(model.name)}import { setupServer } from 'msw/node';
import { handlers } from '../app/mocks.gen';

/** Mocked backend of the tests. Override one operation in a test with server.use(...). */
export const server = setupServer(...handlers);
`
  );
}

function apiTest(model) {
  const op = probeQuery(model);
  if (!op) return [];
  const file = 'src/test/api.test.ts';
  const path = str(op.path.replace(/\{([^}]+)\}/g, ':$1'));
  const method = op.method.toLowerCase();
  const expected = literal(op.success.body, '    ');
  return [
    generated(
      file,
      `${HEADER(model.name)}import { CancelledError, QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { describe, expect, it, vi } from 'vitest';
import { ${queryName(op)} } from ${str(relativeImport(file, apiFile(op.service, 'queries.gen.ts')))};
import { ApiError, apiUrl } from '../common/lib/http';
import { server } from './server';

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe('${op.service}.${op.operationId}', () => {
  it('is served by the mocks', async () => {
    await expect(newClient().fetchQuery(${queryName(op)}())).resolves.toEqual(${expected});
  });

  it('turns an error status into an ApiError', async () => {
    server.use(http.${method}(apiUrl(${path}), () => HttpResponse.json({ title: 'Boom' }, { status: 500 })));
    const error: unknown = await newClient()
      .fetchQuery(${queryName(op)}())
      .catch((reason: unknown) => reason);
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
    const client = newClient();
    const options = ${queryName(op)}();
    const pending = client.fetchQuery(options);
    await vi.waitFor(() => expect(signal).toBeDefined());
    await client.cancelQueries({ queryKey: options.queryKey });
    await expect(pending).rejects.toBeInstanceOf(CancelledError);
    await vi.waitFor(() => expect(signal?.aborted).toBe(true));
  });
});
`
    )
  ];
}

/**
 * Las imágenes de los ejemplos de los contratos (`model.media`, de contracts/<servicio>/media/): los mocks las
 * nombran por su URL (/feel-media/<servicio>/<archivo>). Van a mocks/feel-media/, fuera de public/: las sirve el
 * plugin de vite.feel-media.ts en desarrollo y en `vite preview` (aceptación y capturas), y solo un build con
 * mocks las publica. Son del generador: cambian cuando cambian los ejemplos. `dir`: otro destino (feel-expo).
 */
export function mediaFiles(model, { dir = MEDIA_DIR } = {}) {
  return (model.media ?? []).map((m) => generated(`${dir}/${m.service}/${m.file}`, fs.readFileSync(m.source)));
}

export function mockFiles(model) {
  return [handlersFile(model), serverFile(model), ...apiTest(model), ...mediaFiles(model)];
}
