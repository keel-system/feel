// Capa de API: una carpeta por contrato (src/api/<servicio>/). Los tipos, las claves de caché y los mocks son de feel-core;
// aquí, el cliente sobre HttpClient (un método por operación), sus queryOptions y mutationOptions, y la capa HTTP:
// `common/lib/http.ts` (URL, errores, timeout, cancelación) y `common/lib/session.interceptor.ts` (token y 401).
//
// Solo se emiten las operaciones que el diseño usa: el resto del contrato queda en los tipos.

import { camelCase, pascalCase } from '@feel-system/feel-core/gen';
import { AUTH_FILE, ERRORS_FILE, PAGING_FILE, authOf, describe, expiresSession, hasParams, infiniteOperations, keysFile, keysVar, mocksFile, paramsRequired, schemaFile, typeName, typesFile, usedOperations } from '@feel-system/feel-core/gen/code';
import { apiFile, asset, generated, HEADER, relativeImport, str } from './render.js';

/** Clases inyectables de un servicio y sus miembros. */
export const serviceApi = (service) => `${pascalCase(service)}Api`;
export const serviceQueries = (service) => `${pascalCase(service)}Queries`;
export const serviceMutations = (service) => `${pascalCase(service)}Mutations`;
export const operationMember = (op) => camelCase(op.operationId);
export const infiniteMember = (op) => `${camelCase(op.operationId)}Infinite`;

function clientFile(model, service, ops) {
  const file = apiFile(service, 'client.gen.ts');
  const types = new Set();
  const methods = ops.map((op) => {
    const args = [];
    const options = [];
    if (op.kind === 'query') {
      if (hasParams(op)) {
        types.add(typeName(op, 'Params'));
        args.push(`params: ${typeName(op, 'Params')}${paramsRequired(op) ? '' : ' = {}'}`);
        options.push('params');
      }
      args.push('signal?: AbortSignal');
      options.push('signal');
    } else {
      const fields = [hasParams(op) ? 'params' : null, op.request ? 'body' : null].filter(Boolean);
      if (fields.length) {
        types.add(typeName(op, 'Variables'));
        args.push(`{ ${fields.join(', ')} }: ${typeName(op, 'Variables')}`);
        options.push(...fields);
        if (op.request?.media === 'multipart/form-data') options.push('multipart: true');
      }
    }
    return `  ${describe(op)}
  ${operationMember(op)}(${args.join(', ')}): Promise<ApiData<operations[${str(op.operationId)}]>> {
    return this.#http.request(${str(op.method)}, ${str(op.path)}${options.length ? `, { ${options.join(', ')} }` : ''});
  }`;
  });
  return generated(
    file,
    `${HEADER(model.name)}import { Injectable, inject } from '@angular/core';
import { type ApiData, ApiHttp } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};${ops.length ? "\nimport type { operations } from './schema.gen';" : ''}${types.size ? `\nimport type { ${[...types].sort().join(', ')} } from './types.gen';` : ''}

/** Typed client of the "${service}" service (contracts/${service}/openapi.yaml): the operations the design uses. */
@Injectable({ providedIn: 'root' })
export class ${serviceApi(service)} {
  readonly #http = inject(ApiHttp);
${methods.length ? `\n${methods.join('\n\n')}\n` : ''}}
`
  );
}

function queriesFile(model, service, ops) {
  const file = apiFile(service, 'queries.gen.ts');
  const queries = ops.filter((op) => op.kind === 'query');
  if (!queries.length) return generated(file, `${HEADER(model.name)}// The design reads nothing from "${service}".\nexport {};\n`);
  const keys = keysVar(service);
  const members = queries.map((op) => {
    const param = hasParams(op) ? `params: ${typeName(op, 'Params')}${paramsRequired(op) ? '' : ' = {}'}` : '';
    return `  ${describe(op)}
  readonly ${operationMember(op)} = (${param}) =>
    queryOptions({
      queryKey: ${keys}.${camelCase(op.operationId)}(${hasParams(op) ? 'params' : ''}),
      queryFn: ({ signal }) => this.#api.${operationMember(op)}(${hasParams(op) ? 'params, ' : ''}signal),
    });`;
  });
  // pagination: infinite (D4): la misma lectura página a página; `paging` dice dónde va la página y cuál es la siguiente.
  const infinite = queries.filter((op) => hasParams(op) && infiniteOperations(model).has(op.ref));
  for (const op of infinite) {
    members.push(`  ${describe(op).replace(/ \*\/$/, ', page by page (pagination: infinite) */')}
  readonly ${infiniteMember(op)} = (params: ${typeName(op, 'Params')}, paging: Paging) =>
    infiniteQueryOptions({
      queryKey: [...${keys}.${camelCase(op.operationId)}(params), 'infinite', paging] as const,
      queryFn: ({ pageParam, signal }) => this.#api.${operationMember(op)}(withPage(params, paging, pageParam), signal),
      initialPageParam: paging.first as number | string | null,
      getNextPageParam: (last, _pages, current) => nextPage(last, paging, current),
    });`);
  }
  const typeImports = queries.filter(hasParams).map((op) => typeName(op, 'Params'));
  return generated(
    file,
    `${HEADER(model.name)}import { Injectable, inject } from '@angular/core';
import { ${infinite.length ? 'infiniteQueryOptions, ' : ''}queryOptions } from '@tanstack/angular-query';
${infinite.length ? `import { type Paging, nextPage, withPage } from ${str(relativeImport(file, PAGING_FILE))};\n` : ''}import { ${serviceApi(service)} } from './client.gen';
import { ${keys} } from './keys.gen';${typeImports.length ? `\nimport type { ${typeImports.join(', ')} } from './types.gen';` : ''}

/** The reads of the "${service}" service as query options: \`injectQuery(() => queries.${operationMember(queries[0])}(…))\`. */
@Injectable({ providedIn: 'root' })
export class ${serviceQueries(service)} {
  readonly #api = inject(${serviceApi(service)});

${members.join('\n\n')}
}
`
  );
}

function mutationsFile(model, service, ops) {
  const file = apiFile(service, 'mutations.gen.ts');
  const mutations = ops.filter((op) => op.kind === 'mutation');
  if (!mutations.length) return generated(file, `${HEADER(model.name)}// The design changes nothing in "${service}".\nexport {};\n`);
  const takes = (op) => hasParams(op) || op.request;
  const typeImports = mutations.filter(takes).map((op) => typeName(op, 'Variables'));
  return generated(
    file,
    `${HEADER(model.name)}import { Injectable, inject } from '@angular/core';
import { mutationOptions } from '@tanstack/angular-query';
import { ${serviceApi(service)} } from './client.gen';
import { ${keysVar(service)} } from './keys.gen';${typeImports.length ? `\nimport type { ${typeImports.join(', ')} } from './types.gen';` : ''}

/** The changes of the "${service}" service as mutation options: \`injectMutation(() => mutations.${operationMember(mutations[0])}())\`. */
@Injectable({ providedIn: 'root' })
export class ${serviceMutations(service)} {
  readonly #api = inject(${serviceApi(service)});

${mutations
  .map(
    (op) => `  ${describe(op)}
  readonly ${operationMember(op)} = () =>
    mutationOptions({
      mutationKey: ${keysVar(service)}.${camelCase(op.operationId)},
      mutationFn: (${takes(op) ? `variables: ${typeName(op, 'Variables')}` : ''}) => this.#api.${operationMember(op)}(${takes(op) ? 'variables' : ''}),
    });`
  )
  .join('\n\n')}
}
`
  );
}

/**
 * El interceptor de sesión: el token en cada petición a la API y, ante un 401, renovarlo una vez y repetir (auth.refresh) o
 * cerrar la sesión. Con errors.401 (D9), la que se cierra así lo cuenta una vez a ErrorPolicy.
 */
function interceptorFile(model) {
  const file = 'src/common/lib/session.interceptor.ts';
  const refresh = Boolean(authOf(model)?.ops.refresh);
  const expires = expiresSession(model);
  const lazy = refresh || expires;
  const name = (path) => str(relativeImport(file, path));
  const end = `    // An expired or revoked session: drop it, so the guards send the user to the login page.
    if (session.token() || session.user()) {
      session.signOut();${expires ? '\n      injector.get(ErrorPolicy).sessionExpired();' : ''}
    }`;
  return generated(
    file,
    `${HEADER(model.name)}import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { ${lazy ? 'Injector, ' : ''}inject } from '@angular/core';
import { catchError, ${refresh ? 'from, switchMap, ' : ''}throwError } from 'rxjs';
import { SessionStore } from '../stores/session.store';
${refresh ? `import { AuthService, SESSION_URLS } from ${name(AUTH_FILE)};\n` : ''}${expires ? `import { ErrorPolicy } from ${name(ERRORS_FILE)};\n` : ''}import { API_BASE_URL } from './http';

/** Signs every request to the API with the session and decides what a 401 does to it. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(\`\${API_BASE_URL}/\`)) return next(request);
  const session = inject(SessionStore);${lazy ? '\n  // Looked up when needed: the session itself uses HttpClient.\n  const injector = inject(Injector);' : ''}
  const id = crypto.randomUUID();
  const send = () => {
    const token = session.token();
    return next(request.clone({ setHeaders: { 'X-Request-Id': id, ...(token ? { Authorization: \`Bearer \${token}\` } : {}) } }));
  };
  const end = (error: unknown) => {
${end}
    return throwError(() => error);
  };
${refresh ? '  const sent = session.token();\n' : ''}  return send().pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || (!session.token() && !session.user())) return throwError(() => error);${
        refresh
          ? `
      if (SESSION_URLS.includes(request.url)) return end(error);
      // It was sent with a token that another request already renewed: only repeat it.
      if (sent !== session.token()) return send();
      return from(injector.get(AuthService).renew()).pipe(switchMap((renewed) => (renewed ? send() : end(error))));`
          : `
      return end(error);`
      }
    }),
  );
};
`
  );
}

export async function apiFiles(model) {
  const cookie = authOf(model)?.token.storage === 'cookie';
  const http = asset(model, 'src/common/lib/http.ts');
  const files = [{ ...http, content: http.content.replace("/* credentials */ 'same-origin'", cookie ? "'include'" : "'same-origin'") }, interceptorFile(model)];
  for (const service of model.services) {
    const ops = usedOperations(model, service);
    files.push(
      await schemaFile(model, service),
      clientFile(model, service, ops),
      typesFile(model, service, ops),
      keysFile(model, service, ops),
      queriesFile(model, service, ops),
      mutationsFile(model, service, ops),
      mocksFile(model, service, ops)
    );
  }
  return files;
}
