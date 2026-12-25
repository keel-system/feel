// Estado de cliente declarado (D8) en Angular: un SignalStore por estado, con sus tipos, su valor vacío, `update` y
// `reset`, y guardado según `persist`. El de la app vive en src/common/stores; el de un módulo, en
// src/modules/<módulo>/stores (va en el chunk del módulo).

import { emptyValue, pascalCase } from '@feel-system/feel-core/gen';
import { generated, HEADER, literal, relativeImport, str } from './render.js';
import { clientStateLib, interfaces, stateStoreFile, usesListChanges } from '@feel-system/feel-core/gen/code';
export { CLIENT_STATE_FILE, stateIn, stateStoreFile, stateVar } from '@feel-system/feel-core/gen/code';

/** Clase del store de un estado: CartStore. */
export const stateStoreName = (decl) => `${pascalCase(decl.id)}Store`;

const KEPT = { local: ['localStorage', 'kept in localStorage between visits'], session: ['sessionStorage', 'kept in sessionStorage until the tab closes'] };

function storeFile(model, decl) {
  const { root, list } = interfaces(decl);
  const name = stateStoreName(decl);
  const file = stateStoreFile(decl);
  const [storage, kept] = decl.persist === 'none' ? [null, 'lost on reload'] : KEPT[decl.persist === 'local' ? 'local' : 'session'];
  const declared = decl.module ? `state in specs/${model.name}/modules/${decl.module}/module.feel.yaml` : `state in specs/${model.name}/app.feel.yaml`;
  const types = list
    .map((t) => `/** ${t.name === root ? `The values of client state "${decl.id}".` : t.doc.startsWith('an ') ? `A${t.doc.slice(1)}.` : `Field ${t.doc}.`} */\nexport interface ${t.name} {\n${t.lines.join('\n')}\n}`)
    .join('\n\n');
  return generated(
    file,
    `${HEADER(model.name)}import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';${storage ? `\nimport { withStorage } from ${str(relativeImport(file, 'src/common/lib/storage.ts'))};` : ''}

${types}

const empty = (): ${root} => (${literal(emptyValue(decl.shape))});

/**
 * Client state "${decl.id}" of the design (${declared}), ${kept}.${decl.description ? `\n * ${decl.description}` : ''}
 * Server data never lives here: it belongs to TanStack Query. Read single fields: inject(${name}).${Object.keys(decl.shape.fields)[0]}().
 */
export const ${name} = signalStore(
  { providedIn: 'root' },
  withState<${root}>(empty()),${storage ? `\n  withStorage<${root}>(${str(`${model.name}.${decl.module ? `${decl.module}.` : ''}${decl.id}`)}, () => ${storage}),` : ''}
  withMethods((store) => ({
    /** Changes the values: the set, add and remove actions of the design go through here. */
    update: (change: (state: ${root}) => Partial<${root}>) => patchState(store, change),
    /** Back to the empty values. */
    reset: () => patchState(store, empty()),
  })),
);
`
  );
}

export function stateFiles(model) {
  if (!model.state?.length) return [];
  return [...model.state.map((decl) => storeFile(model, decl)), ...(usesListChanges(model) ? [clientStateLib(model)] : [])];
}
