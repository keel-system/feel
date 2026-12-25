// Estado de cliente declarado (D8) en React: un store Zustand por estado, con sus tipos, su valor vacío, `update` y
// `reset`, y guardado según `persist` en el almacenamiento de la plataforma (en la web, sessionStorage o localStorage). El de la app vive en src/common/stores; el de
// un módulo, en src/modules/<módulo>/stores (va en el chunk del módulo). Las acciones set, add y remove de las
// secciones lo cambian con `update` y los helpers de client-state.ts; los hooks lo leen suscritos al store.

import { emptyValue, pascalCase } from '@feel-system/feel-core/gen';
import { storageImport, WEB } from './platform.js';
import { generated, HEADER, literal, relativeImport, str } from './render.js';
import { clientStateLib, interfaces, stateStoreFile, usesListChanges } from '@feel-system/feel-core/gen/code';
export { CLIENT_STATE_FILE, stateIn, stateRead, stateStoreFile, stateVar, usesListChanges } from '@feel-system/feel-core/gen/code';

/** Hook del store de un estado: useCartStore. */
export const stateHookName = (decl) => `use${pascalCase(decl.id)}Store`;

function storeFile(model, decl, platform) {
  const { root, list } = interfaces(decl);
  const hook = stateHookName(decl);
  const persisted = decl.persist !== 'none';
  const file = stateStoreFile(decl);
  const storage = persisted ? platform.storage(decl.persist, 'state') : null;
  const kept = storage ? storage.kept : 'lost on reload';
  const declared = decl.module ? `state in specs/${model.name}/modules/${decl.module}/module.feel.yaml` : `state in specs/${model.name}/app.feel.yaml`;
  const types = list
    .map((t) => `/** ${t.name === root ? `The values of client state "${decl.id}".` : t.doc.startsWith('an ') ? `A${t.doc.slice(1)}.` : `Field ${t.doc}.`} */\nexport interface ${t.name} {\n${t.lines.join('\n')}\n}`)
    .join('\n\n');
  const body = (pad) => `(set) => ({
${pad}  ...empty(),
${pad}  update: (change) => set((state) => change(state)),
${pad}  reset: () => set(empty()),
${pad}})`;
  const create = persisted
    ? `create<${root}State>()(
  persist(
    ${body('    ')},
    { name: ${str(`${model.name}.${decl.module ? `${decl.module}.` : ''}${decl.id}`)}, storage: createJSONStorage(() => ${storage.expression}) },
  ),
)`
    : `create<${root}State>()(${body('')})`;
  return generated(
    file,
    `${HEADER(model.name)}import { create } from 'zustand';${persisted ? "\nimport { createJSONStorage, persist } from 'zustand/middleware';" + storageImport(storage, relativeImport, file) : ''}

${types}

export interface ${root}State extends ${root} {
  /** Changes the values: the set, add and remove actions of the design go through here. */
  update: (change: (state: ${root}) => Partial<${root}>) => void;
  /** Back to the empty values. */
  reset: () => void;
}

const empty = (): ${root} => (${literal(emptyValue(decl.shape))});

/**
 * Client state "${decl.id}" of the design (${declared}), ${kept}.${decl.description ? `\n * ${decl.description}` : ''}
 * Server data never lives here: it belongs to TanStack Query. Select single fields: ${hook}((s) => s.${Object.keys(decl.shape.fields)[0]}).
 */
export const ${hook} = ${create};
`
  );
}

export function stateFiles(model, { platform = WEB } = {}) {
  if (!model.state?.length) return [];
  return [...model.state.map((decl) => storeFile(model, decl, platform)), ...(usesListChanges(model) ? [clientStateLib(model)] : [])];
}
