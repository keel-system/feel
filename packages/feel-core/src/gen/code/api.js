// La capa de API de un contrato: sus tipos (openapi-typescript), los de cada operación usada, las claves de caché y los
// handlers de los mocks. El cliente y las queries los escribe cada generador.

import ts from 'typescript';
import openapiTS, { astToString } from 'openapi-typescript';
import { camelCase, pascalCase } from '../index.js';
import { HEADER, apiFile, generated, literal, relativeImport, str } from './render.js';

export const CLIENT_METHODS = new Set(['GET', 'PUT', 'POST', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']);

export const keysVar = (service) => `${camelCase(service)}Keys`;

export const typeName = (op, suffix) => `${pascalCase(op.operationId)}${suffix}`;

/** /products/{id} → /products/:id (patrón de ruta de MSW). */
export const mockPath = (path) => path.replace(/\{([^}]+)\}/g, ':$1');

export const hasParams = (op) => op.pathParams.length > 0 || op.queryParams.length > 0;

export const paramsRequired = (op) => op.pathParams.length > 0 || op.queryParams.some((q) => q.required);

export const describe = (op) => `/** ${op.method} ${op.path}${op.summary ? ` — ${op.summary}` : ''} */`;

/** Operaciones usadas de un servicio, en orden estable. */
export function usedOperations(model, service) {
  return [...model.operations.values()]
    .filter((op) => op.service === service && CLIENT_METHODS.has(op.method))
    .sort((a, b) => a.operationId.localeCompare(b.operationId));
}

export const BLOB = ts.factory.createTypeReferenceNode(ts.factory.createIdentifier('Blob'));

export const NULL = ts.factory.createLiteralTypeNode(ts.factory.createNull());

/** Un archivo (`format: binary`) es un Blob, no un string: un File del formulario viaja tal cual en un multipart. */
export function binaryAsBlob(schema) {
  if (schema.format !== 'binary') return undefined;
  return schema.nullable ? ts.factory.createUnionTypeNode([BLOB, NULL]) : BLOB;
}

export async function schemaFile(model, service) {
  const contract = model.contracts.get(service);
  const body = contract?.doc
    ? astToString(await openapiTS(contract.doc, { silent: true, transform: binaryAsBlob }))
    : 'export type paths = Record<string, never>;\nexport type operations = Record<string, never>;\nexport type components = Record<string, never>;\n';
  return generated(
    apiFile(service, 'schema.gen.d.ts'),
    `${HEADER(model.name)}// Types of contracts/${service}/openapi.yaml (openapi-typescript).\n\n${body}`
  );
}

export function typesFile(model, service, ops) {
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

export function keysFile(model, service, ops) {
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

/**
 * MSW responde con el primer handler que casa: /products/search debe ir antes que /products/:id o
 * "search" se toma como id. Un segmento literal precede a un parámetro en la misma posición; el
 * resto conserva el orden de las operaciones (sort es estable). A igualdad, la más corta primero: sin ese
 * desempate la comparación no es transitiva y sort puede dejar el parámetro delante.
 */
export function byMatchPrecedence(a, b) {
  const kinds = (op) => op.path.split('/').filter(Boolean).map((segment) => (segment.startsWith('{') ? 1 : 0));
  const [ka, kb] = [kinds(a), kinds(b)];
  for (let i = 0; i < Math.min(ka.length, kb.length); i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return ka.length - kb.length;
}

export function mocksFile(model, service, ops) {
  const file = apiFile(service, 'mocks.gen.ts');
  const handlers = [...ops].sort(byMatchPrecedence).map((op) => {
    const { status, body, variants = [] } = op.success;
    const answer = (value, indent) =>
      value === null ? `new HttpResponse(null, { status: ${status} })` : `HttpResponse.json(${literal(value, indent)}, { status: ${status} })`;
    if (variants.length) {
      // The contract gives an example per parameter values (x-feel-params): the most specific one that matches.
      const when = (params) => `{ ${Object.entries(params).map(([name, value]) => `${/^[A-Za-z_$][\w$]*$/.test(name) ? name : str(name)}: ${str(value)}`).join(', ')} }`;
      const cases = variants.map((v) => `    if (matches(at, ${when(v.params)})) return ${answer(v.body, '    ')};`);
      return `  // ${op.method} ${op.path} (${op.operationId})
  http.${op.method.toLowerCase()}(apiUrl(${str(mockPath(op.path))}), ({ request, params }) => {
    const at = paramsOf(request, params);
${cases.join('\n')}
    return ${answer(body, '    ')};
  }),`;
    }
    return `  // ${op.method} ${op.path} (${op.operationId})
  http.${op.method.toLowerCase()}(apiUrl(${str(mockPath(op.path))}), () =>
    ${answer(body, '    ')},
  ),`;
  });
  const byParams = ops.some((op) => op.success.variants?.length)
    ? `
/** The parameters of a request, of its path and of its query, to pick the example the contract gives for them. */
const paramsOf = (request: Request, params: Record<string, unknown>): Record<string, unknown> => ({
  ...Object.fromEntries(new URL(request.url).searchParams),
  ...params,
});
const matches = (at: Record<string, unknown>, when: Record<string, string>): boolean =>
  Object.entries(when).every(([name, value]) => String(at[name]) === value);
`
    : '';
  return generated(
    file,
    `${HEADER(model.name)}import { http, HttpResponse } from 'msw/http';
import { apiUrl } from ${str(relativeImport(file, 'src/common/lib/http.ts'))};
${byParams}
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

/** Primera query sin parámetros obligatorios: la que prueba el test de la capa HTTP. */
export function probeQuery(model) {
  return model.services
    .flatMap((service) => usedOperations(model, service))
    .find((op) => op.kind === 'query' && !paramsRequired(op) && op.success.body !== null) ?? null;
}
