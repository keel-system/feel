// El catálogo de componentes de src/common: la única fuente de las variantes de todos los generadores web. De aquí
// salen los `*.variants.ts` y `catalog.json`, y así dos apps del mismo diseño tienen los mismos componentes.

import { pascalCase } from '../index.js';
import { generated, literal, seed } from './render.js';

export const SIZES = (prefix) => ({ xs: `${prefix}-xs`, sm: `${prefix}-sm`, md: `${prefix}-md`, lg: `${prefix}-lg`, xl: `${prefix}-xl` });

export const TONES = (prefix, tones = ['neutral', 'primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error']) =>
  Object.fromEntries(tones.map((t) => [t, `${prefix}-${t}`]));

/** Estado de un control: `invalid` lo pinta como error (lo pone FormField con el error del campo). */
export const INVALID = (prefix) => ({ true: `${prefix}-error`, false: '' });

/**
 * Componentes base. `variants` son ejes de cva (valor → clases literales); `aliases`, los nombres
 * de @feel-system/ui con los que el diseño los sugiere (`component:` de una sección o región).
 */
export const COMPONENTS = [
  {
    name: 'button',
    base: 'btn',
    description: 'Every clickable action: submit, navigate (with Link and buttonVariants), operation, open.',
    aliases: ['btn'],
    variants: {
      variant: { default: '', ...TONES('btn'), ghost: 'btn-ghost', link: 'btn-link' },
      appearance: { solid: '', outline: 'btn-outline', soft: 'btn-soft', dash: 'btn-dash' },
      size: SIZES('btn'),
      shape: { default: '', square: 'btn-square', circle: 'btn-circle', wide: 'btn-wide', block: 'btn-block' }
    },
    defaults: { variant: 'default', appearance: 'solid', size: 'md', shape: 'default' }
  },
  {
    name: 'badge',
    base: 'badge',
    description: 'Short status or category label (format: badge).',
    aliases: [],
    variants: {
      tone: { ...TONES('badge'), ghost: 'badge-ghost' },
      appearance: { solid: '', outline: 'badge-outline', soft: 'badge-soft', dash: 'badge-dash' },
      size: SIZES('badge')
    },
    defaults: { tone: 'neutral', appearance: 'soft', size: 'md' }
  },
  {
    name: 'alert',
    base: 'alert',
    description: 'Inline message: form errors (on.error.alert), warnings, information.',
    aliases: [],
    variants: {
      tone: { default: '', info: 'alert-info', success: 'alert-success', warning: 'alert-warning', error: 'alert-error' },
      appearance: { solid: '', soft: 'alert-soft', outline: 'alert-outline', dash: 'alert-dash' }
    },
    defaults: { tone: 'default', appearance: 'soft' }
  },
  {
    name: 'card',
    base: 'card bg-base-100',
    description: 'Surface that groups content: a card of a collection, a panel of a page.',
    aliases: [],
    variants: {
      appearance: { plain: 'shadow-sm', border: 'card-border', dash: 'card-dash' },
      size: SIZES('card'),
      layout: { stacked: '', side: 'card-side' }
    },
    defaults: { appearance: 'plain', size: 'md', layout: 'stacked' }
  },
  {
    name: 'loading',
    base: 'loading',
    description: 'Busy indicator (section loading: spinner).',
    aliases: ['spinner'],
    variants: {
      kind: { spinner: 'loading-spinner', dots: 'loading-dots', ring: 'loading-ring', bars: 'loading-bars' },
      size: SIZES('loading')
    },
    defaults: { kind: 'spinner', size: 'md' }
  },
  {
    name: 'empty-state',
    base: 'flex flex-col items-center gap-3 rounded-box border border-dashed border-base-300 p-8 text-center',
    description: 'Empty collection (empty: of table, list and cards).',
    aliases: ['empty'],
    variants: { size: { sm: 'p-4 text-sm', md: '' } },
    defaults: { size: 'md' }
  },
  {
    name: 'modal',
    base: 'modal',
    description: 'Dialog over the page (modals: of a page, kind: open).',
    aliases: ['dialog'],
    variants: {
      position: { middle: 'modal-middle', top: 'modal-top', bottom: 'modal-bottom justify-items-center', responsive: 'modal-bottom justify-items-center sm:modal-middle' }
    },
    defaults: { position: 'responsive' }
  },
  {
    name: 'form-controls',
    base: '',
    description: 'Input, Textarea, Select, MultiSelect, Combobox, Checkbox, Toggle, RadioGroup, Range, Rating and FileInput (field widgets).',
    aliases: ['input', 'textarea', 'select', 'checkbox', 'toggle', 'radio', 'range', 'rating', 'file-input', 'fileinput', 'combobox', 'multiselect', 'autocomplete'],
    controls: {
      input: { base: 'input w-full', variants: { size: SIZES('input'), invalid: INVALID('input') } },
      textarea: { base: 'textarea w-full', variants: { size: SIZES('textarea'), invalid: INVALID('textarea') } },
      select: { base: 'select w-full', variants: { size: SIZES('select'), invalid: INVALID('select') } },
      multiSelect: { base: 'select h-auto w-full py-2', variants: { size: SIZES('select'), invalid: INVALID('select') } },
      combobox: { base: 'input w-full', variants: { size: SIZES('input'), invalid: INVALID('input') } },
      checkbox: { base: 'checkbox', variants: { size: SIZES('checkbox'), invalid: INVALID('checkbox') } },
      toggle: { base: 'toggle', variants: { size: SIZES('toggle'), invalid: INVALID('toggle') } },
      radio: { base: 'radio', variants: { size: SIZES('radio'), invalid: INVALID('radio') } },
      range: { base: 'range w-full', variants: { size: SIZES('range'), invalid: INVALID('range') } },
      rating: { base: 'rating', variants: { size: SIZES('rating') } },
      fileInput: { base: 'file-input w-full', variants: { size: SIZES('file-input'), invalid: INVALID('file-input') } }
    },
    defaults: { size: 'md', invalid: false }
  },
  {
    name: 'form-field',
    base: 'fieldset',
    description: 'Label, help and validation error around one control.',
    aliases: ['fieldset', 'field'],
    variants: { layout: { stacked: '', inline: 'flex flex-row items-center gap-3' } },
    defaults: { layout: 'stacked' }
  },
  {
    name: 'data-table',
    base: 'table',
    description: 'Collection in columns (section table) with sortable headers, row actions and a link per row (rowLink).',
    aliases: ['table'],
    variants: { size: SIZES('table'), zebra: { true: 'table-zebra', false: '' } },
    defaults: { size: 'md', zebra: false }
  },
  {
    name: 'pagination',
    base: 'join-item btn',
    description: 'Previous / next page of a collection (pagination: pages). Its variants style the buttons.',
    aliases: ['join'],
    variants: { size: { xs: 'btn-xs', sm: 'btn-sm', md: 'btn-md' } },
    defaults: { size: 'sm' }
  },
  {
    name: 'drawer',
    base: 'modal',
    description: 'Panel at a side of the page (modals with kind: drawer): a native dialog, like the modal.',
    aliases: ['sidebar-panel', 'offcanvas'],
    variants: { side: { end: 'modal-end', start: 'modal-start' } },
    defaults: { side: 'end' }
  },
  {
    name: 'bulk-bar',
    base: 'flex flex-wrap items-center gap-3 rounded-box p-3',
    description: 'Bar of the selected rows of a table (selection): how many, the bulkActions and a way to clear them.',
    aliases: ['bulk', 'selection'],
    variants: { appearance: { soft: 'bg-base-200', border: 'border border-base-300' } },
    defaults: { appearance: 'soft' }
  },
  {
    name: 'column-toggle',
    base: 'btn',
    description: 'Menu to show or hide the toggleable columns of a table; the choice is remembered (ui.store).',
    aliases: ['columns'],
    variants: { appearance: { outline: 'btn-outline', ghost: 'btn-ghost' }, size: { sm: 'btn-sm', md: 'btn-md' } },
    defaults: { appearance: 'ghost', size: 'sm' }
  },
  {
    name: 'load-more',
    base: 'btn',
    description: 'End of an endless collection (pagination: infinite): loads the next page when it scrolls into view, or on click.',
    aliases: ['infinite', 'more'],
    variants: { appearance: { outline: 'btn-outline', ghost: 'btn-ghost', soft: 'btn-soft' }, size: { sm: 'btn-sm', md: 'btn-md' } },
    defaults: { appearance: 'outline', size: 'sm' }
  },
  {
    name: 'search-box',
    base: 'input',
    description: 'Search box above a collection (section search): sends what is typed on Enter or, live, when typing pauses.',
    aliases: ['search', 'searchbox'],
    variants: { size: SIZES('input') },
    defaults: { size: 'md' }
  },
  {
    name: 'item-list',
    base: 'list rounded-box bg-base-100',
    description: 'Collection in rows (section list): title, subtitle, image, badge and meta of each item.',
    aliases: ['list'],
    variants: { appearance: { plain: 'shadow-sm', border: 'border border-base-300' } },
    defaults: { appearance: 'plain' }
  },
  {
    name: 'card-grid',
    base: 'grid gap-4',
    description: 'Collection in cards (section cards).',
    aliases: ['cards', 'grid'],
    variants: { columns: { two: 'sm:grid-cols-2', three: 'sm:grid-cols-2 lg:grid-cols-3', four: 'sm:grid-cols-2 lg:grid-cols-4' } },
    defaults: { columns: 'three' }
  },
  {
    name: 'detail-view',
    base: 'grid gap-x-6 gap-y-4',
    description: 'One record as label / value pairs (section detail).',
    aliases: ['detail', 'description-list'],
    variants: { columns: { one: '', two: 'sm:grid-cols-2', three: 'sm:grid-cols-2 lg:grid-cols-3' } },
    defaults: { columns: 'two' }
  },
  {
    name: 'stat-grid',
    base: 'stats bg-base-100 shadow-sm',
    description: 'Metrics (section stats).',
    aliases: ['stat', 'stats'],
    variants: { direction: { horizontal: 'stats-horizontal', vertical: 'stats-vertical', responsive: 'stats-vertical lg:stats-horizontal' } },
    defaults: { direction: 'responsive' }
  },
  {
    name: 'tabs',
    base: 'tabs',
    description: 'Tabs that switch panels (section tabs).',
    aliases: ['tab'],
    variants: { appearance: { border: 'tabs-border', box: 'tabs-box', lift: 'tabs-lift' }, size: SIZES('tabs') },
    defaults: { appearance: 'border', size: 'md' }
  },
  {
    name: 'steps',
    base: 'steps',
    description: 'Progress of a multi-step form (form steps): the step titles, the reached ones highlighted.',
    aliases: ['stepper', 'wizard'],
    variants: { direction: { horizontal: 'steps-horizontal', vertical: 'steps-vertical' } },
    defaults: { direction: 'horizontal' }
  },
  {
    name: 'bar-chart',
    base: 'w-full',
    description: 'Bars of label / value pairs in plain SVG (section chart). Replace it with a chart library if the design needs more.',
    aliases: ['chart'],
    variants: { tone: { primary: 'fill-primary', secondary: 'fill-secondary', accent: 'fill-accent', neutral: 'fill-neutral' } },
    defaults: { tone: 'primary' }
  }
];

export const componentDir = (name) => `src/common/components/${name}`;

export const variantsVar = (name) => `${pascalCase(name).charAt(0).toLowerCase()}${pascalCase(name).slice(1)}Variants`;

/** cva(...) de un componente o control, con sus ejes y valores por defecto. */
export function cvaCall(base, variants, defaults) {
  const used = Object.fromEntries(Object.entries(defaults).filter(([axis]) => axis in variants));
  return `cva(${literal(base)}, {
  variants: ${literal(variants, '  ')},
  defaultVariants: ${literal(used, '  ')},
})`;
}

export function variantsFile(component) {
  const file = `${componentDir(component.name)}/${component.name}.variants.ts`;
  const doc = `/**
 * Variants of ${component.name}: ${component.description}
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (\`btn-\${tone}\`), Tailwind would not see them.
 */`;
  if (component.controls) {
    const blocks = Object.entries(component.controls).map(
      ([control, { base, variants }]) => `export const ${control}Variants = ${cvaCall(base, variants, component.defaults)};`
    );
    return seed(file, `import { cva } from 'class-variance-authority';\n\n${doc}\n${blocks.join('\n\n')}\n`);
  }
  return seed(
    file,
    `import { cva, type VariantProps } from 'class-variance-authority';

${doc}
export const ${variantsVar(component.name)} = ${cvaCall(component.base, component.variants, component.defaults)};

export type ${pascalCase(component.name)}Variants = VariantProps<typeof ${variantsVar(component.name)}>;
`
  );
}

/** catalog.json: lo que hay en common antes de crear nada (componentes, variantes, secciones). */
export function catalog() {
  return {
    $comment:
      'Look here before creating a component: a new case is a new variant of an existing one. After editing a *.variants.ts or adding a common component, run npm run feel:catalog (npm run feel:check fails while this file and the variants disagree).',
    components: COMPONENTS.map((c) => ({
      name: c.name,
      import: `src/common/components/${c.name}/${c.name}`,
      description: c.description,
      aliases: c.aliases,
      variants: c.controls
        ? Object.fromEntries(Object.entries(c.controls).map(([k, v]) => [k, Object.fromEntries(Object.entries(v.variants).map(([axis, values]) => [axis, Object.keys(values)]))]))
        : Object.fromEntries(Object.entries(c.variants).map(([axis, values]) => [axis, Object.keys(values)])),
      defaults: c.defaults
    })),
    section: { import: 'src/common/sections/section', description: 'Frame of every section: title, description, toolbar.' },
    sections: SECTION_TYPES.map((type) => ({ type, import: `src/common/sections/${type}-section` })),
    custom: 'Section type custom has no renderer: write it in src/modules/<module>/components/ from its description and notes.'
  };
}

export const SECTION_TYPES = ['form', 'table', 'list', 'cards', 'detail', 'stats', 'chart', 'hero', 'content', 'tabs'];

/**
 * `style` de una acción del DSL (`btn-primary btn-sm`) → props de Button. Lo que no es una
 * variante conocida queda en `unknown` (el agente decide: variante nueva o nada).
 */
export function styleToVariants(style) {
  const button = COMPONENTS.find((c) => c.name === 'button');
  const props = {};
  const unknown = [];
  for (const cls of String(style ?? '').split(/\s+/).filter(Boolean)) {
    if (cls === 'btn') continue;
    const hit = Object.entries(button.variants).find(([, values]) => Object.values(values).includes(cls));
    if (!hit) {
      unknown.push(cls);
      continue;
    }
    const [axis, values] = hit;
    props[axis] = Object.keys(values).find((k) => values[k] === cls);
  }
  return { props, unknown };
}

/** `component` sugerido por el diseño (navbar, stat, table…) → componente de common, o null. */
export function resolveComponent(suggested) {
  if (!suggested) return null;
  const name = String(suggested).toLowerCase();
  return COMPONENTS.find((c) => c.name === name || c.aliases.includes(name))?.name ?? null;
}

export const ONCE_FILE = 'src/common/lib/once.ts';

/** src/common/lib/once.ts: lo que se envía al servidor no se envía dos veces por pulsar dos (P4). Sin DOM ni framework. */
export function onceLibFile(header) {
  return generated(
    ONCE_FILE,
    `${header}const running = new Set<string>();

/**
 * Runs what sends something to the server, unless that same thing is still being sent: two quick presses are one. A button
 * disabled while it waits is not enough, because the second press arrives before it is painted. Gives what \`send\` gives, or
 * undefined for the press that is not sent.
 */
export async function once<T>(name: string, send: () => Promise<T>): Promise<T | undefined> {
  if (running.has(name)) return undefined;
  running.add(name);
  try {
    return await send();
  } finally {
    running.delete(name);
  }
}
`
  );
}

export const RECORD_FILE = 'src/common/lib/record.ts';

/** src/common/lib/record.ts: leer campos de un registro por su ruta (sin DOM: se comparte con feel-expo). */
export function recordLibFile(header) {
  return generated(
    RECORD_FILE,
    `${header}/** Value at a field path of a record: 'name', 'category.name'. */
export function fieldValue(record: object, path: string): unknown {
  let current: unknown = record;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** Plain text of a value for slots that are not formatted (titles, subtitles). */
export const textOf = (value: unknown): string =>
  value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);

/** The value of the option the data marks as chosen (its \`flag\` field is true): what a field starts with. */
export function defaultOption(rows: readonly unknown[], value: string, flag: string): string | undefined {
  const row = rows.find((option) => typeof option === 'object' && option !== null && fieldValue(option, flag) === true);
  return row === undefined || row === null ? undefined : textOf(fieldValue(row, value));
}

const NOTHING: object = {};

/**
 * The option chosen in a field, to fill others with it: its row; an empty record while nothing is chosen, so they are
 * emptied; undefined while the options do not have the value (still loading, or no longer offered), so they stay.
 */
export function chosenOption(rows: readonly unknown[], value: string, chosen: unknown): object | undefined {
  const wanted = textOf(chosen);
  if (wanted === '') return NOTHING;
  return rows.find((option): option is object => typeof option === 'object' && option !== null && textOf(fieldValue(option, value)) === wanted);
}

/**
 * The value at a field path of a record, to prefill a form field whose empty value is \`fallback\`: a list for a
 * list, text for text (an input holds numbers as text), the same type otherwise; if not, the fallback.
 */
export function valueOr<T>(record: object | null | undefined, path: string, fallback: T): T {
  const value = record ? fieldValue(record, path) : undefined;
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(fallback)) return (Array.isArray(value) ? value : fallback) as T;
  if (typeof fallback === 'string') return (typeof value === 'object' ? fallback : String(value)) as T;
  return (typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback) ? value : fallback) as T;
}
`
  );
}
