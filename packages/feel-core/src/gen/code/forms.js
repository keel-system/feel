// Formularios: el schema Zod de cada campo (reglas del spec y tipo del contrato) y common/lib/form-schema.ts.

import { allFields, camelCase, formFields, remoteParam } from '../index.js';
import { nest, objKey } from './imports.js';
import { pageSections, usesWidget } from './page.js';
import { HEADER, generated, literal, str } from './render.js';

/**
 * El archivo elegido en un campo file (plataforma; File en la web): `type()` da su tipo (importándolo si no es
 * global) y `schema(message)` su schema Zod, con sus imports.
 */
export function pickedFile(ctx, imports) {
  const { file } = ctx.platform;
  return {
    type: () => (file.from ? imports.add(file.from, file.type, { type: true }) : file.type),
    schema: (message) => file.schema(message, imports)
  };
}

/** Schema Zod de un campo: reglas del spec + tipo del contrato (enum, entero…). */
export function fieldSchema(field, rules, kind, state) {
  const v = rules;
  const custom = v.message ? str(v.message) : null;
  const withMessage = (call, args) => `.${call}(${[args, custom].filter((x) => x !== null && x !== '').join(', ')})`;
  let schema;
  let optionalWrap = !v.required;
  const upload = rules.upload;
  if (rules.valueType === 'file' && !upload?.operation) {
    // Un archivo que viaja en el cuerpo multipart del formulario: el File (o los File) tal cual.
    const picked = pickedFile(state.ctx, state.imports);
    if (upload?.multiple) {
      state.common = true;
      return `z.array(${picked.schema(null)})${v.required ? `.min(1, ${custom ?? 'common.required'})` : ''}`;
    }
    if (!v.required) return `${picked.schema(null)}.optional()`;
    state.common = true;
    return picked.schema(custom ?? 'common.required');
  }
  if (rules.valueType === 'file' && upload.multiple) {
    // Varios archivos subidos aparte: la lista de sus referencias.
    state.common = true;
    return `z.array(z.string())${v.required ? `.min(1, ${custom ?? 'common.required'})` : ''}`;
  }
  if (rules.valueType === 'list' || rules.valueType === 'rows') {
    // Una lista (multiselect) o las filas de un repeater: min y max cuentan elementos; obligatoria, al menos uno.
    const item =
      rules.valueType === 'rows'
        ? zodObject(formFields(field.fields).map((child) => [child.name, fieldSchema(child, rules.rows.find((r) => r.name === child.name), undefined, state)]), '  ')
        : kind?.items?.enum && kind.items.type === 'string'
          ? `z.enum([${kind.items.enum.map((e) => str(e)).join(', ')}])`
          : 'z.string()';
    schema = `z.array(${item})`;
    if (v.min !== null) schema += withMessage('min', v.min);
    else if (v.required) {
      state.common = true;
      schema += `.min(1, ${custom ?? 'common.required'})`;
    }
    if (v.max !== null) schema += withMessage('max', v.max);
    return schema;
  }
  if (rules.valueType === 'daterange') {
    state.helpers.add('dateRange');
    return `dateRange(${v.required ? 'true' : ''})`;
  }
  if (kind?.enum && kind.type === 'string' && field.widget !== 'text') {
    state.helpers.add('choice');
    schema = `choice([${kind.enum.map((e) => str(e)).join(', ')}])`;
  } else if (kind?.type === 'integer' || kind?.type === 'number' || rules.valueType === 'number') {
    state.helpers.add('number');
    let chain = 'n';
    if (kind?.type === 'integer') chain += withMessage('int', '');
    if (v.min !== null) chain += withMessage('min', v.min);
    if (v.max !== null) chain += withMessage('max', v.max);
    schema = chain === 'n' ? 'number()' : `number((n) => ${chain})`;
  } else if (kind?.type === 'boolean' || rules.valueType === 'boolean') {
    if (v.required) {
      state.common = true;
      schema = `z.boolean().refine((value) => value, ${custom ?? 'common.required'})`;
    } else schema = 'z.boolean()';
    optionalWrap = false;
  } else {
    state.helpers.add('text');
    schema = 'text()';
    if (v.required) {
      state.common = true;
      schema += `.min(1, ${custom ?? 'common.required'})`;
    }
    if (v.minLength !== null) schema += withMessage('min', v.minLength);
    if (v.maxLength !== null) schema += withMessage('max', v.maxLength);
    if (v.pattern) schema += withMessage('regex', `new RegExp(${str(v.pattern)})`);
    if (rules.valueType === 'email' || kind?.format === 'email') schema += `.pipe(z.email(${custom ?? ''}))`;
    else if (rules.valueType === 'url' || kind?.format === 'uri') schema += `.pipe(z.url(${custom ?? ''}))`;
  }
  const remote = rules.remote ? state.ctx.model.operations.get(rules.remote.operation) : null;
  const param = remote ? remoteParam(field, remote) : null;
  if (remote?.kind === 'query' && param) {
    // validation.remote (D3): el servidor dice si vale (2xx) o no (4xx); se pregunta con el valor ya válido aquí.
    // Con el cliente tipado, sin caché: la respuesta de ayer no dice si el nombre está libre hoy.
    state.helpers.add('remoteValid');
    const client = state.imports.add(`src/api/${remote.service}/client.gen.ts`, `${camelCase(remote.service)}Api`);
    state.imports.add('src/common/lib/http.ts', 'request');
    schema += `.refine((value) => remoteValid(() => request(${client}.GET(${str(remote.path)}, { params: { query: { ${objKey(param)}: String(value) } } }))), ${str(rules.remote.message)})`;
  }
  if (optionalWrap) {
    state.helpers.add('optional');
    return `optional(${schema})`;
  }
  return schema;
}

export function defaultValue(field, rules) {
  if (field.default !== undefined) return literal(field.default);
  if (rules.valueType === 'boolean') return 'false';
  if (rules.valueType === 'file') return rules.upload?.multiple ? '[]' : rules.upload?.operation ? "''" : null;
  if (rules.valueType === 'list' || rules.valueType === 'rows') return '[]';
  if (rules.valueType === 'daterange') return "{ from: '', to: '' }";
  return "''";
}

/** z.object({ … }) de [nombre, schema], con los nombres con punto anidados. */
export function zodObject(entries, indent = '') {
  const render = (tree, pad) =>
    `z.object({\n${[...tree].map(([key, value]) => `${pad}  ${objKey(key)}: ${value instanceof Map ? render(value, `${pad}  `) : value},`).join('\n')}\n${pad}})`;
  return render(nest(entries), indent);
}

/** src/common/lib/form-schema.ts: piezas de los schemas Zod de los formularios generados. */
export function formSchemaFile(model) {
  const remote = model.pages.some((page) => pageSections(page).some(({ section }) => allFields(section.fields).some((f) => f.validation?.remote)));
  return generated(
    'src/common/lib/form-schema.ts',
    `${HEADER(model.name)}import { z } from 'zod';
import { messages } from '../messages';${remote ? "\nimport { ApiError } from './http';" : ''}

const blank = (value: unknown) => value === '' || value === null || value === undefined;
const required = { error: (issue: { input: unknown }) => (issue.input === undefined ? messages.required : messages.invalid) };

/** Text of an input, trimmed. Chain the rules of the design: text().min(1).max(80). */
export const text = () => z.string(required).trim();

/** Number of an input: '' is missing, '12' is 12. Its rules go in \`rules\`: number((n) => n.int().min(0)). */
export const number = (rules: (schema: z.ZodNumber) => z.ZodNumber = (schema) => schema) =>
  z.preprocess((value) => (blank(value) ? undefined : Number(value)), rules(z.number(required)));

/** One of the values of an enum of the contract; '' (nothing chosen yet) is missing. */
export const choice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((value) => (blank(value) ? undefined : value), z.enum(values, required));

/** An optional value: an empty input is sent as undefined, never as ''. */
export const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (blank(value) ? undefined : value), schema.optional());
${
  usesWidget(model, 'daterange')
    ? `
const range = (required: boolean) =>
  z
    .object({ from: required ? text().min(1, messages.required) : text(), to: required ? text().min(1, messages.required) : text() })
    .refine((value) => !value.from || !value.to || value.from <= value.to, { path: ['to'], message: messages.invalid });

/** A date range { from, to } (daterange): "to" is not before "from". Required, both; if not, an empty one is sent as undefined. */
export const dateRange = (required = false) =>
  required ? range(true) : range(false).transform((value) => (value.from || value.to ? value : undefined));
`
    : ''
}${
  remote
    ? `
/**
 * A check the server answers (validation.remote): a success is valid, a 4xx is not. Without a server (network,
 * 5xx) the value is taken as valid: the submit is checked again there.
 */
export async function remoteValid(check: () => Promise<unknown>): Promise<boolean> {
  try {
    await check();
    return true;
  } catch (error) {
    return !(error instanceof ApiError && error.status >= 400 && error.status < 500);
  }
}
`
    : ''
}`
  );
}
