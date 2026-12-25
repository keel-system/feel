// Los handlers de todos los servicios juntos y el servidor de los tests.

import { camelCase } from '../index.js';
import { HEADER, apiFile, generated, relativeImport, str } from './render.js';

export const HANDLERS = 'src/app/mocks.gen.ts';

export function handlersFile(model) {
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

export function serverFile(model) {
  return generated(
    'src/test/server.ts',
    `${HEADER(model.name)}import { setupServer } from 'msw/node';
import { handlers } from '../app/mocks.gen';

/** Mocked backend of the tests. Override one operation in a test with server.use(...). */
export const server = setupServer(...handlers);
`
  );
}
