// src/common del proyecto Expo: los componentes base sobre NativeWind con los tokens de feel-ui. Cada componente
// expone sus variantes con class-variance-authority y clases LITERALES de Tailwind con los nombres semánticos del
// tema (bg-primary, text-base-content, rounded-box): Tailwind solo incluye las clases que ve escritas.
//
// En React Native el color del texto no se hereda de la vista: un componente tiene varias PIEZAS (slots), cada una
// con su cva (la caja y su texto, el fondo de un modal y su panel). Los ejes de las variantes son comunes a sus
// piezas, y lo que combina dos ejes (el tono y la apariencia de un botón) va en `compoundVariants` para que dos
// clases nunca se disputen la misma propiedad (NativeWind no las resuelve por orden).
//
// COMPONENTS es la única fuente de las variantes: de aquí salen los `*.variants.ts` y el catálogo (`catalog.json`)
// que el agente consulta antes de crear nada. Las vistas (assets/common/) y las variantes son del agente
// (sembradas); la infraestructura (stores, formato, AsyncBoundary, color del tema), del generador. Los nombres y las
// props siguen a los de feel-react, así los hooks de página alimentan a los dos igual.

import fs from 'node:fs';
import path from 'node:path';
import { pascalCase } from '@feel-system/feel-core/gen';
import { commonInfrastructure, commonMessagesContent } from '@feel-system/feel-react/shared';
import { assetsDir } from '../lib/assets.js';
import { pageUses } from './pages.js';
import { HEADER, generated, seed, str } from './render.js';

const TONES = ['neutral', 'primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error'];
const SIZES = (map) => map;

/**
 * Compuestos de tono × apariencia: la caja (fondo y borde) y su texto. `neutral` lleva el fondo `base` del tema
 * cuando el eje tiene un valor `default`.
 */
function toneCompounds(axis, values, { root, text }) {
  const rootOut = [];
  const textOut = [];
  for (const value of values) {
    for (const [appearance, make] of Object.entries(root)) rootOut.push({ [axis]: value, appearance, class: make(value) });
    for (const [appearance, make] of Object.entries(text)) textOut.push({ [axis]: value, appearance, class: make(value) });
  }
  return { root: rootOut, text: textOut };
}

const TONED_ROOT = {
  solid: (t) => `bg-${t} border-${t}`,
  outline: (t) => `bg-transparent border-${t}`,
  soft: (t) => `bg-${t}/10 border-transparent`,
  dash: (t) => `bg-transparent border-${t}`
};
const TONED_TEXT = {
  solid: (t) => `text-${t}-content`,
  outline: (t) => `text-${t}`,
  soft: (t) => `text-${t}`,
  dash: (t) => `text-${t}`
};
const PLAIN_ROOT = {
  solid: () => 'bg-base-200 border-base-300',
  outline: () => 'bg-transparent border-base-content/20',
  soft: () => 'bg-base-200 border-transparent',
  dash: () => 'bg-transparent border-base-content/20'
};
const PLAIN_TEXT = Object.fromEntries(Object.keys(PLAIN_ROOT).map((a) => [a, () => 'text-base-content']));

const APPEARANCES = { solid: '', outline: '', soft: '', dash: 'border-dashed' };

function tonedSlots(axis, tones, { plain = [] } = {}) {
  const toned = toneCompounds(axis, tones, { root: TONED_ROOT, text: TONED_TEXT });
  const base = toneCompounds(axis, plain, { root: PLAIN_ROOT, text: PLAIN_TEXT });
  return { root: [...base.root, ...toned.root], text: [...base.text, ...toned.text] };
}

const buttonTones = tonedSlots('variant', TONES, { plain: ['default'] });
const badgeTones = tonedSlots('tone', TONES);
const alertTones = tonedSlots('tone', ['info', 'success', 'warning', 'error'], { plain: ['default'] });

/** Borde de un control según esté marcado e inválido, sin que dos clases de borde coincidan. */
const markCompounds = (on) => [
  { invalid: true, class: 'border-error' },
  { invalid: false, checked: true, class: on },
  { invalid: false, checked: false, class: 'border-base-300' }
];

const blank = (keys) => Object.fromEntries(keys.map((k) => [k, '']));

/**
 * Componentes base. `slots`: pieza → { base, variants (eje → valor → clases), compounds }; la primera es la caja.
 * `aliases`: los nombres de @feel-system/ui con los que el diseño los sugiere (`component:` de una sección).
 */
export const COMPONENTS = [
  {
    name: 'button',
    description: 'Every pressable action: submit, navigate (inside <Link asChild>), operation, open.',
    aliases: ['btn'],
    slots: {
      root: {
        base: 'flex-row items-center justify-center gap-2 rounded-field border active:opacity-80',
        variants: {
          variant: { ...blank(['default', ...TONES]), ghost: 'border-transparent bg-transparent', link: 'border-transparent bg-transparent px-0' },
          appearance: APPEARANCES,
          size: SIZES({ xs: 'h-7 px-2', sm: 'h-9 px-3', md: 'h-11 px-4', lg: 'h-12 px-6', xl: 'h-14 px-8' }),
          shape: { default: '', square: 'aspect-square px-0', circle: 'aspect-square rounded-full px-0', wide: 'min-w-64', block: 'w-full' }
        },
        compounds: buttonTones.root
      },
      text: {
        base: 'text-center font-semibold',
        variants: {
          variant: { ...blank(['default', ...TONES]), ghost: 'text-base-content', link: 'text-primary underline' },
          appearance: blank(Object.keys(APPEARANCES)),
          size: { xs: 'text-xs', sm: 'text-sm', md: 'text-base', lg: 'text-base', xl: 'text-lg' }
        },
        compounds: buttonTones.text
      }
    },
    defaults: { variant: 'default', appearance: 'solid', size: 'md', shape: 'default' }
  },
  {
    name: 'badge',
    description: 'Short status or category label (format: badge).',
    aliases: [],
    slots: {
      root: {
        base: 'flex-row items-center self-start rounded-selector border',
        variants: {
          tone: blank(TONES),
          appearance: APPEARANCES,
          size: { xs: 'px-1', sm: 'px-1.5', md: 'px-2 py-0.5', lg: 'px-3 py-1' }
        },
        compounds: badgeTones.root
      },
      text: {
        base: 'font-medium',
        variants: { tone: blank(TONES), appearance: blank(Object.keys(APPEARANCES)), size: { xs: 'text-[10px]', sm: 'text-xs', md: 'text-sm', lg: 'text-base' } },
        compounds: badgeTones.text
      }
    },
    defaults: { tone: 'neutral', appearance: 'soft', size: 'md' }
  },
  {
    name: 'alert',
    description: 'Inline message: form errors (on.error.alert), warnings, information, toasts.',
    aliases: [],
    slots: {
      root: {
        base: 'flex-row items-start gap-3 rounded-box border p-4',
        variants: { tone: blank(['default', 'info', 'success', 'warning', 'error']), appearance: APPEARANCES },
        compounds: alertTones.root
      },
      text: {
        base: 'text-base',
        variants: { tone: blank(['default', 'info', 'success', 'warning', 'error']), appearance: blank(Object.keys(APPEARANCES)) },
        compounds: alertTones.text
      }
    },
    defaults: { tone: 'default', appearance: 'soft' }
  },
  {
    name: 'card',
    description: 'Surface that groups content: a card of a collection, a panel of a screen.',
    aliases: [],
    slots: {
      root: {
        base: 'overflow-hidden rounded-box bg-base-100',
        variants: {
          appearance: { plain: 'shadow-sm', border: 'border border-base-300', dash: 'border border-dashed border-base-300' },
          layout: { stacked: '', side: 'flex-row' }
        }
      },
      body: { base: 'flex-1', variants: { size: { sm: 'gap-2 p-3', md: 'gap-3 p-4', lg: 'gap-4 p-6' } } }
    },
    defaults: { appearance: 'plain', size: 'md', layout: 'stacked' }
  },
  {
    name: 'loading',
    description: 'Busy indicator (section loading: spinner) and Skeleton (loading: skeleton).',
    aliases: ['spinner', 'skeleton'],
    slots: { root: { base: 'items-center justify-center', variants: { size: { sm: 'p-2', md: 'p-4', lg: 'p-8' } } } },
    defaults: { size: 'md' }
  },
  {
    name: 'empty-state',
    description: 'Empty collection (empty: of table, list and cards).',
    aliases: ['empty'],
    slots: {
      root: { base: 'items-center gap-3 rounded-box border border-dashed border-base-300', variants: { size: { sm: 'p-4', md: 'p-8' } } },
      text: { base: 'text-center text-base-content/70', variants: { size: { sm: 'text-sm', md: 'text-base' } } }
    },
    defaults: { size: 'md' }
  },
  {
    name: 'modal',
    description: 'Dialog over the screen: centered, a bottom sheet or a side panel (modals of a page, kind modal / sheet / drawer).',
    aliases: ['dialog', 'drawer', 'sheet', 'offcanvas'],
    slots: {
      panel: {
        base: 'gap-4 bg-base-100 p-5',
        variants: { position: { center: 'max-h-[85%] w-full max-w-lg rounded-box', bottom: 'max-h-[90%] rounded-t-box pb-10', end: 'h-full w-4/5 max-w-sm pt-14' } }
      },
      overlay: {
        base: 'flex-1 bg-neutral/50',
        variants: { position: { center: 'items-center justify-center p-4', bottom: 'justify-end', end: 'flex-row justify-end' } }
      }
    },
    defaults: { position: 'center' }
  },
  {
    name: 'form-controls',
    description:
      'Input, Textarea, Select, MultiSelect, Combobox, Checkbox, Toggle, RadioGroup, Rating and Range (field widgets). Select and its kin open a bottom sheet of options.',
    aliases: ['input', 'textarea', 'select', 'checkbox', 'toggle', 'radio', 'range', 'rating', 'combobox', 'multiselect', 'autocomplete'],
    controls: {
      input: {
        base: 'rounded-field border bg-base-100 px-3 text-base-content',
        variants: { size: { sm: 'h-9 text-sm', md: 'h-11 text-base', lg: 'h-12 text-lg' }, invalid: { true: 'border-error', false: 'border-base-300' } }
      },
      textarea: {
        base: 'min-h-24 rounded-field border bg-base-100 px-3 py-2 text-base-content',
        variants: { size: { sm: 'text-sm', md: 'text-base', lg: 'text-lg' }, invalid: { true: 'border-error', false: 'border-base-300' } }
      },
      select: {
        base: 'flex-row items-center justify-between gap-2 rounded-field border bg-base-100 px-3',
        variants: { size: { sm: 'min-h-9', md: 'min-h-11', lg: 'min-h-12' }, invalid: { true: 'border-error', false: 'border-base-300' } }
      },
      checkbox: {
        base: 'items-center justify-center rounded-selector border-2',
        variants: { size: { sm: 'size-5', md: 'size-6', lg: 'size-7' }, checked: { true: 'bg-primary', false: 'bg-base-100' }, invalid: { true: '', false: '' } },
        compounds: markCompounds('border-primary')
      },
      radio: {
        base: 'items-center justify-center rounded-full border-2 bg-base-100',
        variants: { size: { sm: 'size-5', md: 'size-6', lg: 'size-7' }, checked: { true: '', false: '' }, invalid: { true: '', false: '' } },
        compounds: markCompounds('border-primary')
      },
      toggle: {
        base: 'justify-center rounded-full border-2 px-0.5',
        variants: {
          size: { sm: 'h-6 w-10', md: 'h-7 w-12', lg: 'h-8 w-14' },
          checked: { true: 'items-end bg-primary', false: 'items-start bg-base-300' },
          invalid: { true: '', false: '' }
        },
        compounds: markCompounds('border-primary')
      }
    },
    defaults: { size: 'md', invalid: false, checked: false }
  },
  {
    name: 'form-field',
    description: 'Label, help and validation error around one control.',
    aliases: ['fieldset', 'field'],
    slots: { root: { base: 'gap-1.5', variants: { layout: { stacked: '', inline: 'flex-row items-center justify-between gap-3' } } } },
    defaults: { layout: 'stacked' }
  },
  {
    name: 'data-table',
    description: 'Collection in columns (section table), on a phone a list of cards: the first column is the title, the rest label / value pairs. Sort bar, row actions, rowLink and selection.',
    aliases: ['table'],
    slots: {
      root: { base: 'gap-3', variants: { size: { sm: 'gap-2', md: 'gap-3' } } },
      item: { base: 'gap-2 rounded-box border border-base-300 bg-base-100', variants: { size: { sm: 'p-3', md: 'p-4' } } }
    },
    defaults: { size: 'md' }
  },
  {
    name: 'pagination',
    description: 'Previous / next page of a collection (pagination: pages).',
    aliases: ['join'],
    slots: { root: { base: 'flex-row items-center justify-between gap-2', variants: { size: { sm: '', md: 'py-1' } } } },
    defaults: { size: 'sm' }
  },
  {
    name: 'bulk-bar',
    description: 'Bar of the selected rows of a table (selection): how many, the bulkActions and a way to clear them.',
    aliases: ['bulk', 'selection'],
    slots: { root: { base: 'flex-row flex-wrap items-center gap-3 rounded-box p-3', variants: { appearance: { soft: 'bg-base-200', border: 'border border-base-300' } } } },
    defaults: { appearance: 'soft' }
  },
  {
    name: 'column-toggle',
    description: 'Sheet to show or hide the toggleable columns of a table.',
    aliases: ['columns'],
    slots: { root: { base: 'gap-3', variants: { size: { sm: '', md: 'gap-4' } } } },
    defaults: { size: 'sm' }
  },
  {
    name: 'load-more',
    description: 'End of an endless collection (pagination: infinite): a button that loads the next page.',
    aliases: ['infinite', 'more'],
    slots: { root: { base: 'items-center py-2', variants: { size: { sm: '', md: 'py-4' } } } },
    defaults: { size: 'sm' }
  },
  {
    name: 'search-box',
    description: 'Search box above a collection (section search): sends what is typed on submit or, live, when typing pauses.',
    aliases: ['search', 'searchbox'],
    slots: {
      root: { base: 'rounded-field border border-base-300 bg-base-100 px-3 text-base-content', variants: { size: { sm: 'h-9 text-sm', md: 'h-11 text-base', lg: 'h-12 text-lg' } } }
    },
    defaults: { size: 'md' }
  },
  {
    name: 'item-list',
    description: 'Collection in rows (section list): title, subtitle, image, badge and meta of each item.',
    aliases: ['list'],
    slots: {
      root: { base: 'overflow-hidden rounded-box bg-base-100', variants: { appearance: { plain: 'shadow-sm', border: 'border border-base-300' } } },
      row: { base: 'flex-row items-center gap-3 border-b border-base-200 p-3', variants: { appearance: { plain: '', border: '' } } }
    },
    defaults: { appearance: 'plain' }
  },
  {
    name: 'card-grid',
    description: 'Collection in cards (section cards): one or two per row.',
    aliases: ['cards', 'grid'],
    slots: {
      root: { base: 'flex-row flex-wrap justify-between gap-y-4', variants: { columns: { one: '', two: '' } } },
      item: { base: '', variants: { columns: { one: 'w-full', two: 'w-[48%]' } } }
    },
    defaults: { columns: 'one' }
  },
  {
    name: 'detail-view',
    description: 'One record as label / value pairs (section detail).',
    aliases: ['detail', 'description-list'],
    slots: {
      root: { base: 'flex-row flex-wrap gap-y-4', variants: { columns: { one: '', two: '' } } },
      item: { base: 'gap-0.5', variants: { columns: { one: 'w-full', two: 'w-1/2 pr-3' } } }
    },
    defaults: { columns: 'one' }
  },
  {
    name: 'stat-grid',
    description: 'Metrics (section stats).',
    aliases: ['stat', 'stats'],
    slots: {
      root: { base: 'flex-row flex-wrap overflow-hidden rounded-box bg-base-100 shadow-sm', variants: { columns: { one: '', two: '' } } },
      item: { base: 'gap-1 border-b border-base-200 p-4', variants: { columns: { one: 'w-full', two: 'w-1/2' } } }
    },
    defaults: { columns: 'two' }
  },
  {
    name: 'tabs',
    description: 'Tabs that switch panels (section tabs).',
    aliases: ['tab'],
    slots: {
      root: { base: 'flex-row', variants: { appearance: { border: 'border-b border-base-300', box: 'gap-1 rounded-box bg-base-200 p-1' }, size: { sm: '', md: '' } } },
      tab: {
        base: 'flex-1 items-center justify-center',
        variants: { appearance: { border: 'border-b-2', box: 'rounded-field' }, size: { sm: 'h-9 px-2', md: 'h-11 px-3' }, active: { true: '', false: '' } },
        compounds: [
          { appearance: 'border', active: true, class: 'border-primary' },
          { appearance: 'border', active: false, class: 'border-transparent' },
          { appearance: 'box', active: true, class: 'bg-base-100' }
        ]
      },
      text: { base: '', variants: { size: { sm: 'text-sm', md: 'text-base' }, active: { true: 'font-semibold text-base-content', false: 'text-base-content/60' } } }
    },
    defaults: { appearance: 'border', size: 'md', active: false }
  },
  {
    name: 'steps',
    description: 'Progress of a multi-step form (form steps): the step titles, the reached ones highlighted.',
    aliases: ['stepper', 'wizard'],
    slots: {
      root: { base: 'gap-2', variants: { direction: { horizontal: 'flex-row', vertical: '' } } },
      step: { base: 'flex-1 gap-1', variants: { direction: { horizontal: '', vertical: 'flex-row items-center gap-2' } } }
    },
    defaults: { direction: 'horizontal' }
  },
  {
    name: 'bar-chart',
    description: 'Horizontal bars of label / value pairs (section chart). Replace it with a chart library if the design needs more.',
    aliases: ['chart'],
    slots: { bar: { base: 'h-4 rounded-selector', variants: { tone: { primary: 'bg-primary', secondary: 'bg-secondary', accent: 'bg-accent', neutral: 'bg-neutral' } } } },
    defaults: { tone: 'primary' }
  }
];

export const SECTION_TYPES = ['form', 'table', 'list', 'cards', 'detail', 'stats', 'chart', 'hero', 'content', 'tabs'];

const componentDir = (name) => `src/common/components/${name}`;
const camel = (name) => {
  const pascal = pascalCase(name);
  return `${pascal.charAt(0).toLowerCase()}${pascal.slice(1)}`;
};
/** Nombre del cva de una pieza: buttonVariants (la caja), buttonTextVariants, modalOverlayVariants. */
const slotVar = (component, slot, first) => `${camel(component)}${first ? '' : pascalCase(slot)}Variants`;

/** Un objeto literal en una línea: { variant: 'primary', appearance: 'solid', class: 'bg-primary' }. */
const inline = (object) => `{ ${Object.entries(object).map(([k, v]) => `${k}: ${typeof v === 'string' ? str(v) : JSON.stringify(v)}`).join(', ')} }`;

function cvaCall(base, variants, defaults, compounds = []) {
  const axes = Object.entries(variants)
    .map(([axis, values]) => {
      const entries = Object.entries(values).map(([value, cls]) => `      ${/^[a-z]\w*$/i.test(value) ? value : str(value)}: ${str(cls)},`);
      return `    ${axis}: {\n${entries.join('\n')}\n    },`;
    })
    .join('\n');
  const used = Object.entries(defaults).filter(([axis]) => axis in variants);
  const defaultsLine = `{ ${used.map(([axis, value]) => `${axis}: ${typeof value === 'string' ? str(value) : value}`).join(', ')} }`;
  const compoundLines = compounds.length ? `\n  compoundVariants: [\n${compounds.map((c) => `    ${inline(c)},`).join('\n')}\n  ],` : '';
  return `cva(${str(base)}, {
  variants: {
${axes}
  },${compoundLines}
  defaultVariants: ${defaultsLine},
})`;
}

function variantsFile(component) {
  const file = `${componentDir(component.name)}/${component.name}.variants.ts`;
  const doc = `/**
 * Variants of ${component.name}: ${component.description}
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (\`bg-\${tone}\`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */`;
  if (component.controls) {
    const blocks = Object.entries(component.controls).map(
      ([control, { base, variants, compounds }]) => `export const ${control}Variants = ${cvaCall(base, variants, component.defaults, compounds)};`
    );
    return seed(file, `import { cva } from 'class-variance-authority';\n\n${doc}\n${blocks.join('\n\n')}\n`);
  }
  const slots = Object.entries(component.slots);
  const blocks = slots.map(([slot, { base, variants, compounds }], index) => {
    return `export const ${slotVar(component.name, slot, index === 0)} = ${cvaCall(base, variants, component.defaults, compounds)};`;
  });
  // Los ejes de todas las piezas: un eje de una sola pieza (el size del cuerpo de una tarjeta) también es una prop.
  const types = slots.map(([slot], index) => `VariantProps<typeof ${slotVar(component.name, slot, index === 0)}>`).join(' &\n  ');
  return seed(
    file,
    `import { cva, type VariantProps } from 'class-variance-authority';

${doc}
${blocks.join('\n\n')}

export type ${pascalCase(component.name)}Variants = ${types};
`
  );
}

/** Los ejes de un componente y sus valores (la unión de los de sus piezas). */
function axesOf(slots) {
  const axes = {};
  for (const { variants } of Object.values(slots)) {
    for (const [axis, values] of Object.entries(variants)) axes[axis] = [...new Set([...(axes[axis] ?? []), ...Object.keys(values)])];
  }
  return axes;
}

/** catalog.json: lo que hay en common antes de crear nada (componentes, variantes, secciones). */
export function catalog() {
  return {
    $comment:
      'Look here before creating a component: a new case is a new variant of an existing one. After editing a *.variants.ts or adding a common component, update this file.',
    components: COMPONENTS.map((c) => ({
      name: c.name,
      import: `src/common/components/${c.name}/${c.name}`,
      description: c.description,
      aliases: c.aliases,
      variants: c.controls ? Object.fromEntries(Object.entries(c.controls).map(([k, v]) => [k, axesOf({ root: v })])) : axesOf(c.slots),
      defaults: c.defaults
    })),
    section: { import: 'src/common/sections/section', description: 'Frame of every section: title, description, toolbar.' },
    sections: SECTION_TYPES.map((type) => ({ type, import: `src/common/sections/${type}-section` })),
    custom: 'Section type custom has no renderer: write it in src/modules/<module>/components/ from its description and notes.'
  };
}

/** `component` sugerido por el diseño (stat, table, drawer…) → componente de common, o null. */
export function resolveComponent(suggested) {
  if (!suggested) return null;
  const name = String(suggested).toLowerCase();
  return COMPONENTS.find((c) => c.name === name || c.aliases.includes(name))?.name ?? null;
}

// ---------------------------------------------------------------------------------------------
// Vistas (assets/common/, sembradas) e infraestructura (generada).
// ---------------------------------------------------------------------------------------------

const ASSETS = path.join(assetsDir, 'common');

/** Los archivos de una carpeta de assets/common, con su ruta relativa (con /). */
function assetFiles(dir) {
  const root = path.join(ASSETS, dir);
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push({ rel: path.relative(root, full).split(path.sep).join('/'), content: fs.readFileSync(full, 'utf8') });
    }
  };
  walk(root);
  return out;
}

/** El tipo del archivo que recibe una subida: en el móvil, el que da el selector (una URI), no un File del navegador. */
const PICKED_FILE = {
  type: 'PickedFile',
  declare: `/** A file picked on the device (document or image picker): it is read from its uri. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

`
};

/** Textos de los componentes de feel-expo que no tiene feel-react, por idioma. */
export const EXPO_TEXTS = {
  en: { goHome: 'Go to the start', choose: 'Choose…', decrease: 'Decrease', increase: 'Increase', done: 'Done' },
  es: { goHome: 'Ir al inicio', choose: 'Elegir…', decrease: 'Disminuir', increase: 'Aumentar', done: 'Hecho' },
  fr: { goHome: "Aller à l'accueil", choose: 'Choisir…', decrease: 'Diminuer', increase: 'Augmenter', done: 'Terminé' },
  pt: { goHome: 'Ir para o início', choose: 'Escolher…', decrease: 'Diminuir', increase: 'Aumentar', done: 'Concluído' },
  de: { goHome: 'Zum Anfang', choose: 'Auswählen…', decrease: 'Verringern', increase: 'Erhöhen', done: 'Fertig' }
};

export const MESSAGES_FILE = 'src/common/messages.ts';

export function messagesFile(model) {
  return seed(MESSAGES_FILE, commonMessagesContent(model, { extra: EXPO_TEXTS }));
}

/** Los archivos de assets/common/generated: llevan la cabecera @generated (los // de TS). */
function generatedAssets(model) {
  return assetFiles('generated').map(({ rel, content }) => generated(`src/${rel}`, `${HEADER(model.name)}${content}`));
}

export function commonFiles(model) {
  const files = [];
  for (const component of COMPONENTS) files.push(variantsFile(component));
  for (const { rel, content } of assetFiles('components')) files.push(seed(`src/common/components/${rel}`, content));
  for (const { rel, content } of assetFiles('sections')) files.push(seed(`src/common/sections/${rel}`, content));
  files.push(seed('src/common/components/catalog.json', `${JSON.stringify(catalog(), null, 2)}\n`));
  files.push(...generatedAssets(model));
  // El campo file: con los selectores del teléfono si el diseño tiene alguno; si no, sin ellos (no se instalan).
  const upload = fs.readFileSync(path.join(ASSETS, 'file-upload', pageUses(model).files ? 'with-pickers.tsx' : 'without-pickers.tsx'), 'utf8');
  files.push(generated('src/common/components/file-upload/file-upload.tsx', `${HEADER(model.name)}${upload}`));
  const parts = commonInfrastructure(model, { header: HEADER(model.name), file: PICKED_FILE });
  files.push(parts.format, ...(parts.locale ? [parts.locale] : []), parts.sectionTypes, parts.toastStore, parts.confirmStore);
  files.push(messagesFile(model));
  return files;
}
