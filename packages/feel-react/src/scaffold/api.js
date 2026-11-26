// Capa de API: una carpeta por contrato (src/api/<servicio>/). Los tipos salen del contrato con
// openapi-typescript; el cliente es openapi-fetch sobre `common/lib/http.ts`; cada operación que
// usa el diseño tiene sus tipos, su clave de caché y su queryOptions/mutationOptions; y los mocks
// MSW responden con los ejemplos del contrato (o con datos derivados de su schema).
//
// Solo se emiten las operaciones que el diseño usa: el resto del contrato queda en los tipos.

import openapiTS, { astToString } from 'openapi-typescript';
import ts from 'typescript';
import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { authOf } from './auth.js';
import { expiresSession } from './errors.js';
import { PAGING_FILE, infiniteOperations, infiniteQueryName } from './paging.js';
import { HEADER, apiFile, generated, literal, relativeImport, str } from './render.js';

const CLIENT_METHODS = new Set(['GET', 'PUT', 'POST', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']);

const apiVar = (service) => `${camelCase(service)}Api`;
export const keysVar = (service) => `${camelCase(service)}Keys`;
export const queryName = (op) => `${camelCase(op.operationId)}Query`;
export const mutationName = (op) => `${camelCase(op.operationId)}Mutation`;
const typeName = (op, suffix) => `${pascalCase(op.operationId)}${suffix}`;

/** /products/{id} → /products/:id (patrón de ruta de MSW). */
const mockPath = (path) => path.replace(/\{([^}]+)\}/g, ':$1');

const hasParams = (op) => op.pathParams.length > 0 || op.queryParams.length > 0;
const paramsRequired = (op) => op.pathParams.length > 0 || op.queryParams.some((q) => q.required);
const describe = (op) => `/** ${op.method} ${op.path}${op.summary ? ` — ${op.summary}` : ''} */`;

/** Operaciones usadas de un servicio, en orden estable. */
function usedOperations(model, service) {
  return [...model.operations.values()]
    .filter((op) => op.service === service && CLIENT_METHODS.has(op.method))
    .sort((a, b) => a.operationId.localeCompare(b.operationId));
}

const BLOB = ts.factory.createTypeReferenceNode(ts.factory.createIdentifier('Blob'));
const NULL = ts.factory.createLiteralTypeNode(ts.factory.createNull());

/** Un archivo (`format: binary`) es un Blob, no un string: un File del formulario viaja tal cual en un multipart. */
function binaryAsBlob(schema) {
  if (schema.format !== 'binary') return undefined;
  return schema.nullable ? ts.factory.createUnionTypeNode([BLOB, NULL]) : BLOB;
}

async function schemaFile(model, service) {
  const contract = model.contracts.get(service);
  const body = contract?.doc
    ? astToString(await openapiTS(contract.doc, { silent: true, transform: binaryAsBlob }))
    : 'export type paths = Record<string, never>;\nexport type operations = Record<string, never>;\nexport type components = Record<string, never>;\n';
  return generated(
    apiFile(service, 'schema.gen.d.ts'),
    `${HEADER(model.name)}// Types of contracts/${service}/openapi.yaml (openapi-typescript).\n\n${body}`
  );
}

function clientFile(model, service) {
  const file = apiFile(service, 'client.gen.ts');
  return generated(
    file,
    `${HEADER(model.name)}import { createApiClient } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};
import type { paths } from './schema.gen';

/** Typed client of the "${service}" service (contracts/${service}/openapi.yaml). */
export const ${apiVar(service)} = createApiClient<paths>();
`
  );
}

function typesFile(model, service, ops) {
  const lines = ops.flatMap((op) => {
    const out = [describe(op)];
    if (hasParams(op)) out.push(`export type ${typeName(op, 'Params')} = operations[${str(op.operationId)}]['parameters'];`);
    if (op.request) {
      out.push(
        `export type ${typeName(op, 'Body')} = NonNullable<operations[${str(op.operationId)}]['requestBody']>['content'][${str(op.request.media)}];`
      );
    }
    if (op.kind === 'mutation') {
      const fields = [
        hasParams(op) ? `  params${paramsRequired(op) ? '' : '?'}: ${typeName(op, 'Params')};` : null,
        op.request ? `  body${op.request.required ? '' : '?'}: ${typeName(op, 'Body')};` : null
      ].filter(Boolean);
      out.push(
        fields.length > 0
          ? `export interface ${typeName(op, 'Variables')} {\n${fields.join('\n')}\n}`
          : `export type ${typeName(op, 'Variables')} = void;`
      );
    }
    return [...out, ''];
  });
  // Operaciones sin parámetros ni cuerpo (un GET sin más) no declaran tipos: ni import muerto ni archivo sin módulo.
  const typed = lines.some((line) => line.startsWith('export '));
  return generated(
    apiFile(service, 'types.gen.ts'),
    ops.length
      ? `${HEADER(model.name)}${typed ? "import type { operations } from './schema.gen';\n\n" : ''}${lines.join('\n')}${typed ? '' : 'export {};\n'}`.replace(/\n+$/, '\n')
      : `${HEADER(model.name)}// The design uses no operation of "${service}".\nexport {};\n`
  );
}

function keysFile(model, service, ops) {
  const queries = ops.filter((op) => op.kind === 'query');
  const typeImports = queries.filter(hasParams).map((op) => typeName(op, 'Params'));
  const entries = ops.map((op) =>
    op.kind === 'query'
      ? hasParams(op)
        ? `  ${camelCase(op.operationId)}: (params: ${typeName(op, 'Params')}) => [...all, ${str(op.operationId)}, params] as const,`
        : `  ${camelCase(op.operationId)}: () => [...all, ${str(op.operationId)}] as const,`
      : `  ${camelCase(op.operationId)}: [...all, ${str(op.operationId)}] as const,`
  );
  return generated(
    apiFile(service, 'keys.gen.ts'),
    `${HEADER(model.name)}${typeImports.length ? `import type { ${typeImports.join(', ')} } from './types.gen';\n\n` : ''}const all = [${str(service)}] as const;

/**
 * Cache keys of the "${service}" service. Invalidate a whole service with \`${keysVar(service)}.all\`,
 * or one operation by its prefix: \`[...${keysVar(service)}.all, 'operationId']\`.
 */
export const ${keysVar(service)} = {
  all,
${entries.join('\n')}
};
`
  );
}

const callArgs = (op, { params, body, signal }) => {
  const parts = [params ? 'params' : null, body ? 'body' : null, body && op.request?.media === 'multipart/form-data' ? 'bodySerializer: formData' : null, signal ? 'signal' : null].filter(Boolean);
  return `${str(op.path)}${parts.length ? `, { ${parts.join(', ')} }` : ''}`;
};

function queriesFile(model, service, ops) {
  const file = apiFile(service, 'queries.gen.ts');
  const queries = ops.filter((op) => op.kind === 'query');
  const typeImports = queries.filter(hasParams).map((op) => typeName(op, 'Params'));
  const blocks = queries.map((op) => {
    const param = hasParams(op) ? `params: ${typeName(op, 'Params')}${paramsRequired(op) ? '' : ' = {}'}` : '';
    return `${describe(op)}
export const ${queryName(op)} = (${param}) =>
  queryOptions({
    queryKey: ${keysVar(service)}.${camelCase(op.operationId)}(${hasParams(op) ? 'params' : ''}),
    queryFn: ({ signal }) => request(${apiVar(service)}.${op.method}(${callArgs(op, { params: hasParams(op), signal: true })})),
  });`;
  });
  // pagination: infinite (D4): la misma lectura página a página; `paging` dice dónde va la página y cuál es la siguiente.
  const infinite = queries.filter((op) => hasParams(op) && infiniteOperations(model).has(op.ref));
  for (const op of infinite) {
    blocks.push(`${describe(op).replace(/ \*\/$/, ', page by page (pagination: infinite) */')}
export const ${infiniteQueryName(op)} = (params: ${typeName(op, 'Params')}, paging: Paging) =>
  infiniteQueryOptions({
    queryKey: [...${keysVar(service)}.${camelCase(op.operationId)}(params), 'infinite', paging] as const,
    queryFn: ({ pageParam, signal }) => request(${apiVar(service)}.${op.method}(${str(op.path)}, { params: withPage(params, paging, pageParam), signal })),
    initialPageParam: paging.first as number | string | null,
    getNextPageParam: (last, _pages, current) => nextPage(last, paging, current),
  });`);
  }
  const paging = infinite.length ? `import { type Paging, nextPage, withPage } from ${str(relativeImport(file, PAGING_FILE))};\n` : '';
  return generated(
    file,
    `${HEADER(model.name)}${queries.length ? `import { ${infinite.length ? 'infiniteQueryOptions, ' : ''}queryOptions } from '@tanstack/react-query';
import { request } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};
${paging}import { ${apiVar(service)} } from './client.gen';
import { ${keysVar(service)} } from './keys.gen';
${typeImports.length ? `import type { ${typeImports.join(', ')} } from './types.gen';\n` : ''}
${blocks.join('\n\n')}
` : `// The design reads nothing from "${service}".\nexport {};\n`}`
  );
}

function mutationsFile(model, service, ops) {
  const file = apiFile(service, 'mutations.gen.ts');
  const mutations = ops.filter((op) => op.kind === 'mutation');
  const multipart = mutations.some((op) => op.request?.media === 'multipart/form-data');
  const blocks = mutations.map((op) => {
    const fields = [hasParams(op) ? 'params' : null, op.request ? 'body' : null].filter(Boolean);
    const arg = fields.length ? `{ ${fields.join(', ')} }: ${typeName(op, 'Variables')}` : '';
    return `${describe(op)}
export const ${mutationName(op)} = () =>
  mutationOptions({
    mutationKey: ${keysVar(service)}.${camelCase(op.operationId)},
    mutationFn: (${arg}) => request(${apiVar(service)}.${op.method}(${callArgs(op, { params: hasParams(op), body: Boolean(op.request) })})),
  });`;
  });
  const helpers = ['request', multipart ? 'formData' : null].filter(Boolean).join(', ');
  const typeImports = mutations.filter((op) => hasParams(op) || op.request).map((op) => typeName(op, 'Variables'));
  return generated(
    file,
    `${HEADER(model.name)}${mutations.length ? `import { mutationOptions } from '@tanstack/react-query';
import { ${helpers} } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};
import { ${apiVar(service)} } from './client.gen';
import { ${keysVar(service)} } from './keys.gen';
${typeImports.length ? `import type { ${typeImports.join(', ')} } from './types.gen';\n` : ''}
${blocks.join('\n\n')}
` : `// The design changes nothing in "${service}".\nexport {};\n`}`
  );
}

/**
 * MSW responde con el primer handler que casa: /products/search debe ir antes que /products/:id o
 * "search" se toma como id. Un segmento literal precede a un parámetro en la misma posición; el
 * resto conserva el orden de las operaciones (sort es estable).
 */
function byMatchPrecedence(a, b) {
  const kinds = (op) => op.path.split('/').filter(Boolean).map((segment) => (segment.startsWith('{') ? 1 : 0));
  const [ka, kb] = [kinds(a), kinds(b)];
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return 0;
}

function mocksFile(model, service, ops) {
  const file = apiFile(service, 'mocks.gen.ts');
  const handlers = [...ops].sort(byMatchPrecedence).map((op) => {
    const { status, body } = op.success;
    const response =
      body === null
        ? `new HttpResponse(null, { status: ${status} })`
        : `HttpResponse.json(${literal(body, '    ')}, { status: ${status} })`;
    return `  // ${op.method} ${op.path} (${op.operationId})
  http.${op.method.toLowerCase()}(apiUrl(${str(mockPath(op.path))}), () =>
    ${response},
  ),`;
  });
  return generated(
    file,
    `${HEADER(model.name)}import { http, HttpResponse } from 'msw/http';
import { apiUrl } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};

/**
 * Mock of the "${service}" service: answers with the contract examples (or data derived from its
 * schemas). Only the operations the design uses are mocked.
 */
export const ${camelCase(service)}Handlers = [
${handlers.join('\n')}
];
`
  );
}

/**
 * El middleware de sesión: sin auth.refresh, un 401 cierra la sesión; con él, la renueva una vez y repite. Con
 * errors.401 (D9), la sesión que se cierra así lo cuenta una vez a errors.gen.ts (onSessionExpired).
 */
function sessionMiddleware(refresh, expires) {
  const ending = expires
    ? `let expired: (() => void) | null = null;

/** Told when a session ends because it expired or was revoked (errors.401), registered by errors.gen.ts. */
export function onSessionExpired(handler: () => void): void {
  expired = handler;
}

/** Drops an expired or revoked session once (several requests can fail at once) and says so. */
function endSession(): void {
  const { token, user } = useSessionStore.getState();
  if (!token && !user) return;
  useSessionStore.getState().signOut();
  expired?.();
}

`
    : '';
  if (!refresh) {
    return `${ending}const session: Middleware = {
  onRequest({ request, id }) {
    const { token } = useSessionStore.getState();
    if (token) request.headers.set('Authorization', \`Bearer \${token}\`);
    request.headers.set('X-Request-Id', id);
    return request;
  },
  onResponse({ response }) {
    // An expired or revoked session: drop it, so the guards send the user to the login page.${
      expires
        ? `
    if (response.status === 401) endSession();`
        : `
    const { token, user } = useSessionStore.getState();
    if (response.status === 401 && (token || user)) useSessionStore.getState().signOut();`
    }
    return undefined;
  },
};`;
  }
  return `${ending}/** How a 401 renews the session (auth.refresh), registered by auth.gen.ts; \`skip\`: the session's own URLs. */
interface Unauthorized {
  skip: readonly string[];
  refresh: () => Promise<boolean>;
}

let unauthorized: Unauthorized | null = null;
let refreshing: Promise<boolean> | null = null;
/** A copy of each request in flight, to repeat it once the token is renewed. */
const pending = new Map<string, Request>();

export function onUnauthorized(handler: Unauthorized): void {
  unauthorized = handler;
}

const session: Middleware = {
  onRequest({ request, id }) {
    const { token } = useSessionStore.getState();
    if (token) request.headers.set('Authorization', \`Bearer \${token}\`);
    request.headers.set('X-Request-Id', id);
    if (unauthorized && !unauthorized.skip.includes(request.url.replace(/\\?.*$/, ''))) pending.set(id, request.clone());
    return request;
  },
  async onResponse({ response, id }) {
    const retry = pending.get(id);
    pending.delete(id);
    const { token, user } = useSessionStore.getState();
    if (response.status !== 401 || (!token && !user)) return undefined;
    if (unauthorized && retry) {
      // Several requests can fail at once: they share one renewal.
      refreshing ??= unauthorized.refresh().finally(() => {
        refreshing = null;
      });
      if (await refreshing) {
        const renewed = useSessionStore.getState().token;
        if (renewed) retry.headers.set('Authorization', \`Bearer \${renewed}\`);
        return globalThis.fetch(retry);
      }
    }
    // An expired or revoked session: drop it, so the guards send the user to the login page.
    ${expires ? 'endSession();' : 'useSessionStore.getState().signOut();'}
    return undefined;
  },
};`;
}

/**
 * src/common/lib/http.ts: lo que fetch no hace solo. Errores HTTP → ApiError lanzado (Query lo
 * necesita para su estado de error), timeout combinado con la señal de Query, sesión en cada
 * petición (cookie: credenciales), id de correlación y, ante un 401, renovación (auth.refresh) o
 * cierre de sesión.
 */
function httpFile(model) {
  const auth = authOf(model);
  const credentials = auth?.token.storage === 'cookie' ? ", credentials: 'include'" : '';
  return generated(
    'src/common/lib/http.ts',
    `${HEADER(model.name)}import createClient, { type Middleware } from 'openapi-fetch';
import { useSessionStore } from '../stores/session.store';
import { env } from './env';

/** Every request is aborted after this long, besides when its query is cancelled. */
const TIMEOUT_MS = 30_000;

/** Absolute base URL of the backend APIs: a relative base (/api) resolves against the page origin. */
export const API_BASE_URL = new URL(env.apiBaseUrl, globalThis.location?.origin ?? 'http://localhost').href.replace(/\\/$/, '');

/** Absolute URL of a contract path, for mocks and tests: apiUrl('/products/:id'). */
export const apiUrl = (path: string): string => \`\${API_BASE_URL}\${path}\`;

/** A response outside 2xx. \`body\` is the parsed error payload of the contract, when there is one. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, statusText = '') {
    super(\`HTTP \${status}\${statusText ? \` \${statusText}\` : ''}\`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

${sessionMiddleware(Boolean(auth?.ops.refresh), expiresSession(model))}

/**
 * Typed client of one contract. \`fetch\` is looked up on every call (mocks patch it after this
 * module loads) and every request carries a timeout on top of the query signal.
 */
export function createApiClient<Paths extends object>() {
  const client = createClient<Paths>({
    baseUrl: API_BASE_URL,
    fetch: (input) => globalThis.fetch(input, { signal: AbortSignal.any([input.signal, AbortSignal.timeout(TIMEOUT_MS)])${credentials} }),
  });
  client.use(session);
  return client;
}

type DataOf<R> = R extends { data: infer D } ? D : never;
/** Data of the successful response; \`undefined\` when the operation answers without a body (204). */
export type ApiData<R> = [DataOf<R>] extends [never] ? undefined : DataOf<R>;

/** Unwraps an openapi-fetch call: returns the data or throws an ApiError. */
export async function request<R extends { data?: unknown; error?: unknown; response: Response }>(call: Promise<R>): Promise<ApiData<R>> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok) throw new ApiError(response.status, error ?? null, response.statusText);
  return data as ApiData<R>;
}

/** Body serializer of multipart/form-data operations: files as-is, arrays as repeated fields. */
export function formData(body: unknown): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(body ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null) continue;
      form.append(key, item instanceof Blob ? item : typeof item === 'object' ? JSON.stringify(item) : String(item));
    }
  }
  return form;
}
`
  );
}

/** Primera query sin parámetros obligatorios: la que prueba el test de la capa HTTP. */
export function probeQuery(model) {
  return model.services
    .flatMap((service) => usedOperations(model, service))
    .find((op) => op.kind === 'query' && !paramsRequired(op) && op.success.body !== null) ?? null;
}

export async function apiFiles(model) {
  const files = [httpFile(model)];
  for (const service of model.services) {
    const ops = usedOperations(model, service);
    files.push(
      await schemaFile(model, service),
      clientFile(model, service),
      typesFile(model, service, ops),
      keysFile(model, service, ops),
      queriesFile(model, service, ops),
      mutationsFile(model, service, ops),
      mocksFile(model, service, ops)
    );
  }
  return files;
}
