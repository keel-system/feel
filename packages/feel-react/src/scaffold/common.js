// src/common: los componentes base de la app sobre @feel-system/ui. Cada componente expone sus
// variantes con class-variance-authority y clases LITERALES de feel-ui (Tailwind solo incluye las
// clases que ve escritas). Un caso nuevo es una variante nueva, no un componente nuevo.
//
// COMPONENTS es la única fuente de las variantes: de aquí salen los `*.variants.ts` y el catálogo
// (`catalog.json`) que el agente consulta antes de crear nada. Las vistas y las variantes son del
// agente (sembradas), y también el catálogo, que `npm run feel:catalog` sincroniza con las variantes
// reales; la infraestructura (stores, formato, AsyncBoundary), del generador.

import { pascalCase } from '@feel-system/feel-core/gen';
import { HEADER, generated, literal, seed } from './render.js';

const SIZES = (prefix) => ({ xs: `${prefix}-xs`, sm: `${prefix}-sm`, md: `${prefix}-md`, lg: `${prefix}-lg`, xl: `${prefix}-xl` });
const TONES = (prefix, tones = ['neutral', 'primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error']) =>
  Object.fromEntries(tones.map((t) => [t, `${prefix}-${t}`]));
/** Estado de un control: `invalid` lo pinta como error (lo pone FormField con el error del campo). */
const INVALID = (prefix) => ({ true: `${prefix}-error`, false: '' });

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
      position: { middle: 'modal-middle', top: 'modal-top', bottom: 'modal-bottom', responsive: 'modal-bottom sm:modal-middle' }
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

const componentDir = (name) => `src/common/components/${name}`;
const variantsVar = (name) => `${pascalCase(name).charAt(0).toLowerCase()}${pascalCase(name).slice(1)}Variants`;

/** cva(...) de un componente o control, con sus ejes y valores por defecto. */
function cvaCall(base, variants, defaults) {
  const used = Object.fromEntries(Object.entries(defaults).filter(([axis]) => axis in variants));
  return `cva(${literal(base)}, {
  variants: ${literal(variants, '  ')},
  defaultVariants: ${literal(used, '  ')},
})`;
}

function variantsFile(component) {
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

// ---------------------------------------------------------------------------------------------
// Vistas de los componentes (sembradas: del agente).
// ---------------------------------------------------------------------------------------------

const VIEWS = {
  button: `import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { buttonVariants, type ButtonVariants } from './button.variants';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonVariants {
  /** Shows a spinner and disables the button (a mutation in flight). */
  loading?: boolean;
}

/** Use buttonVariants on a router Link for navigation styled as a button. */
export function Button({ variant, appearance, size, shape, loading = false, className, children, disabled, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, appearance, size, shape }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <span className="loading loading-spinner loading-sm" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
`,
  badge: `import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { badgeVariants, type BadgeVariants } from './badge.variants';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, BadgeVariants {}

export function Badge({ tone, appearance, size, className, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone, appearance, size }), className)} {...props} />;
}
`,
  alert: `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { alertVariants, type AlertVariants } from './alert.variants';

export interface AlertProps extends AlertVariants {
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Errors and warnings interrupt (role="alert"); the rest is announced politely. */
export function Alert({ tone, appearance, title, children, actions, className }: AlertProps) {
  const urgent = tone === 'error' || tone === 'warning';
  return (
    <div role={urgent ? 'alert' : 'status'} className={cn(alertVariants({ tone, appearance }), className)}>
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
  );
}
`,
  card: `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { cardVariants, type CardVariants } from './card.variants';

export interface CardProps extends CardVariants {
  title?: ReactNode;
  /** Image on top (or at the side with layout="side"). */
  image?: { src: string; alt: string } | null;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Card({ appearance, size, layout, title, image, actions, children, className }: CardProps) {
  return (
    <article className={cn(cardVariants({ appearance, size, layout }), className)}>
      {image ? (
        <figure>
          <img src={image.src} alt={image.alt} loading="lazy" />
        </figure>
      ) : null}
      <div className="card-body">
        {title ? <h3 className="card-title">{title}</h3> : null}
        {children}
        {actions ? <div className="card-actions justify-end">{actions}</div> : null}
      </div>
    </article>
  );
}
`,
  loading: `import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { loadingVariants, type LoadingVariants } from './loading.variants';

export interface LoadingProps extends LoadingVariants {
  className?: string;
}

export function Loading({ kind, size, className }: LoadingProps) {
  return (
    <div className={cn('flex justify-center p-6', className)} role="status" aria-live="polite">
      <span className={loadingVariants({ kind, size })} aria-hidden="true" />
      <span className="sr-only">{messages.loading}</span>
    </div>
  );
}

/** Placeholder lines while a section loads (loading: skeleton). */
export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3', className)} role="status" aria-live="polite">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="skeleton h-4 w-full" />
      ))}
      <span className="sr-only">{messages.loading}</span>
    </div>
  );
}
`,
  'empty-state': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { emptyStateVariants, type EmptyStateVariants } from './empty-state.variants';

export interface EmptyStateProps extends EmptyStateVariants {
  message: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ size, message, action, className }: EmptyStateProps) {
  return (
    <div className={cn(emptyStateVariants({ size }), className)}>
      <p className="text-base-content/70">{message}</p>
      {action}
    </div>
  );
}
`,
  modal: `import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { modalVariants, type ModalVariants } from './modal.variants';

export interface ModalProps extends ModalVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** Native <dialog>: focus trap, Escape and the backdrop close it. */
export function Modal({ open, onClose, title, children, actions, position }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={cn(modalVariants({ position }))} aria-labelledby={title ? titleId : undefined} onClose={onClose}>
      <div className="modal-box">
        {title ? (
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="py-4">{children}</div>
        {actions ? <div className="modal-action">{actions}</div> : null}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">{messages.close}</button>
      </form>
    </dialog>
  );
}
`,
  'form-controls': `import { useState, type ComponentProps, type KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import type { Option } from '../../sections/section-types';
import {
  checkboxVariants,
  comboboxVariants,
  fileInputVariants,
  inputVariants,
  multiSelectVariants,
  radioVariants,
  rangeVariants,
  ratingVariants,
  selectVariants,
  textareaVariants,
  toggleVariants,
} from './form-controls.variants';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
interface ControlState {
  size?: Size;
  /** Paints the control as invalid; also sets aria-invalid. */
  invalid?: boolean;
}
// ComponentProps (not *HTMLAttributes) so the ref of React Hook Form's register() reaches the element.
type InputProps = Omit<ComponentProps<'input'>, 'size'> & ControlState;

export function Input({ size, invalid, className, ...props }: InputProps) {
  return <input className={cn(inputVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Textarea({ size, invalid, className, ...props }: ComponentProps<'textarea'> & ControlState) {
  return <textarea className={cn(textareaVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Select({
  size,
  invalid,
  className,
  options,
  placeholder,
  ...props
}: Omit<ComponentProps<'select'>, 'size'> & ControlState & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select className={cn(selectVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** Several values of a list (multiselect): register(name) of React Hook Form reads them as an array. */
export function MultiSelect({
  size,
  invalid,
  className,
  options,
  ...props
}: Omit<ComponentProps<'select'>, 'size' | 'multiple'> & ControlState & { options: readonly Option[] }) {
  return (
    <select multiple className={cn(multiSelectVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export interface ComboboxProps extends ControlState {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: readonly Option[];
  /** The options come from a search: called with what is typed (the section hook debounces it). Without it, the options are filtered here. */
  onSearch?: ((term: string) => void) | undefined;
  disabled?: boolean | undefined;
  placeholder?: string | undefined;
  className?: string;
  'aria-describedby'?: string | undefined;
}

/** A select you type into (combobox): an input with role=combobox and a listbox of role=option. */
export function Combobox({ id, value, onChange, onBlur, options, onSearch, size, invalid, disabled, placeholder, className, 'aria-describedby': describedBy }: ComboboxProps) {
  // What is being typed (null: show the label of the value) and the last option picked (searches replace the options).
  const [text, setText] = useState<string | null>(null);
  const [picked, setPicked] = useState<Option | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = \`\${id}-options\`;
  const shown = onSearch || !text ? options : options.filter((option) => option.label.toLowerCase().includes(text.toLowerCase()));
  const label = picked?.value === value ? picked.label : (options.find((option) => option.value === value)?.label ?? value);
  const pick = (option: Option) => {
    setPicked(option);
    onChange(option.value);
    setText(null);
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const current = shown[active];
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.max(0, Math.min(shown.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && open && current) {
      event.preventDefault();
      pick(current);
    } else if (event.key === 'Escape') setOpen(false);
  };
  return (
    <div className="relative w-full">
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? \`\${listId}-\${active}\` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(comboboxVariants({ size, invalid }), className)}
        value={text ?? label}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
          onSearch?.(event.target.value);
          if (event.target.value === '') onChange('');
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setText(null);
          onBlur?.();
        }}
        onKeyDown={onKeyDown}
      />
      {open && (shown.length > 0 || text) ? (
        <ul id={listId} role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-box bg-base-100 p-1 shadow-md">
          {shown.length ? (
            shown.map((option, index) => (
              <li
                key={option.value}
                id={\`\${listId}-\${index}\`}
                role="option"
                aria-selected={option.value === value}
                className={cn('cursor-pointer rounded-field px-3 py-2', index === active && 'bg-base-200')}
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(option);
                }}
              >
                {option.label}
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-base-content/60">{messages.noOptions}</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

export interface FileUploadProps extends ControlState {
  id: string;
  /** What the form holds: the File(s), or the reference(s) the upload returned. */
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  accept?: string | undefined;
  /** Largest size of each file, in bytes: a larger one is refused here, before any upload. */
  maxSize?: number | undefined;
  multiple?: boolean | undefined;
  /** Uploads one file on its own (with progress) and resolves its reference; without it the File stays in the form. */
  upload?: ((file: File, onProgress: (fraction: number) => void) => Promise<string>) | undefined;
  disabled?: boolean | undefined;
  'aria-describedby'?: string | undefined;
}

/** A file input: checks the size, uploads with a progress bar when the design uploads on its own, then shows the name. */
export function FileUpload({ id, value, onChange, onBlur, accept, maxSize, multiple, upload, size, invalid, disabled, 'aria-describedby': describedBy }: FileUploadProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (files: File[]) => {
    setProblem(null);
    if (!files.length) return;
    if (maxSize !== undefined && files.some((file) => file.size > maxSize)) {
      setProblem(messages.tooLarge);
      return;
    }
    if (!upload) {
      setNames(files.map((file) => file.name));
      onChange(multiple ? files : files[0]);
      return;
    }
    setProgress(0);
    try {
      const references: string[] = [];
      for (const file of files) references.push(await upload(file, setProgress));
      setNames(files.map((file) => file.name));
      onChange(multiple ? references : references[0]);
    } catch {
      setProblem(messages.uploadFailed);
    } finally {
      setProgress(null);
    }
  };
  const shown = names.length ? names.join(', ') : typeof value === 'string' ? value : '';
  return (
    <div className="flex flex-col gap-1">
      <input
        id={id}
        type="file"
        className={fileInputVariants({ size, invalid: invalid || problem !== null })}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={invalid || problem !== null || undefined}
        aria-busy={progress !== null || undefined}
        aria-describedby={describedBy}
        onBlur={onBlur}
        onChange={(event) => void pick([...(event.target.files ?? [])])}
      />
      {progress !== null ? <progress className="progress progress-primary w-full" value={progress} max={1} /> : null}
      {progress === null && shown ? <span className="text-sm">{shown}</span> : null}
      {problem ? <span className="text-sm text-error">{problem}</span> : null}
    </div>
  );
}

export function Checkbox({ size, invalid, className, ...props }: InputProps) {
  return <input type="checkbox" className={cn(checkboxVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Toggle({ size, invalid, className, ...props }: InputProps) {
  return <input type="checkbox" className={cn(toggleVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Range({ size, invalid, className, ...props }: InputProps) {
  return <input type="range" className={cn(rangeVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function FileInput({ size, invalid, className, ...props }: InputProps) {
  return <input type="file" className={cn(fileInputVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

/** Radios of one field, named by its label (role radiogroup, like Rating); \`props\` (register(name) of React Hook Form) go to every radio. */
export function RadioGroup({ size, invalid, options, label, ...props }: InputProps & { options: readonly Option[]; label: string }) {
  return (
    <div className="flex flex-wrap gap-4" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className="flex items-center gap-2">
          <input type="radio" value={option.value} className={radioVariants({ size, invalid })} {...props} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

/** 1..stars as radios. */
export function Rating({ size, stars = 5, label, ...props }: InputProps & { stars?: number; label: string }) {
  return (
    <div className={ratingVariants({ size })} role="radiogroup" aria-label={label}>
      {Array.from({ length: stars }, (_, index) => (
        <input key={index} type="radio" value={index + 1} className="mask mask-star-2 bg-warning" aria-label={\`\${index + 1}\`} {...props} />
      ))}
    </div>
  );
}
`,
  'form-field': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { formFieldVariants, type FormFieldVariants } from './form-field.variants';

export interface FormFieldProps extends FormFieldVariants {
  /** id of the control the label points to. */
  id: string;
  label?: ReactNode;
  help?: ReactNode;
  error?: string | undefined;
  required?: boolean;
  /** Several controls for one value (radios, rating): fieldset + legend instead of label. */
  group?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormField({ id, label, help, error, required = false, group = false, layout, children, className }: FormFieldProps) {
  const mark = required ? <span aria-hidden="true"> *</span> : null;
  const hint = error ? (
    <p id={\`\${id}-error\`} className="label text-error">
      {error}
    </p>
  ) : help ? (
    <p id={\`\${id}-help\`} className="label">
      {help}
    </p>
  ) : null;
  if (group) {
    return (
      <fieldset className={cn(formFieldVariants({ layout }), className)}>
        {label ? <legend className="fieldset-legend">{label}{mark}</legend> : null}
        {children}
        {hint}
      </fieldset>
    );
  }
  return (
    <div className={cn(formFieldVariants({ layout }), className)}>
      {label ? (
        <label htmlFor={id} className="fieldset-legend">
          {label}
          {mark}
        </label>
      ) : null}
      {children}
      {hint}
    </div>
  );
}
`,
  'data-table': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue } from '../../lib/record';
import { messages } from '../../messages';
import type { ColumnConfig, SelectionState, SortState } from '../../sections/section-types';
import { EmptyState } from '../empty-state/empty-state';
import { FormattedValue } from '../formatted-value/formatted-value';
import { dataTableVariants, type DataTableVariants } from './data-table.variants';

export interface DataTableProps<Row extends object> extends DataTableVariants {
  columns: readonly ColumnConfig[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Buttons of each row (rowActions). */
  rowActions?: (row: Row) => ReactNode;
  /** Where a row leads (rowLink): wraps its first cell in a link that stretches over the whole row. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  /** Rows that can be selected (selection): a checkbox each, and one for all of them with mode multiple. */
  selection?: SelectionState | null;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  empty?: ReactNode;
  caption?: ReactNode;
}

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

export function DataTable<Row extends object>({ columns, rows, rowKey, rowActions, rowLink, selection, sort, onSortChange, empty, caption, size, zebra }: DataTableProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  const toggle = (field: string) =>
    onSortChange?.({ field, direction: sort?.field === field && sort.direction === 'asc' ? 'desc' : 'asc' });
  const keys = rows.map(rowKey);
  const allSelected = Boolean(selection) && keys.every((key) => selection?.selected.includes(key));
  const select = (key: string) => {
    if (!selection) return;
    const on = selection.selected.includes(key);
    if (selection.mode === 'single') selection.onChange(on ? [] : [key]);
    else selection.onChange(on ? selection.selected.filter((k) => k !== key) : [...selection.selected, key]);
  };
  return (
    <div className="overflow-x-auto">
      <table className={cn(dataTableVariants({ size, zebra }))}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {selection ? (
              <th scope="col" className="w-0">
                {selection.mode === 'multiple' ? (
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    aria-label={messages.selectAll}
                    checked={allSelected}
                    onChange={() => selection.onChange(allSelected ? [] : keys)}
                  />
                ) : (
                  <span className="sr-only">{messages.selectRow}</span>
                )}
              </th>
            ) : null}
            {columns.map((column) => (
              <th
                key={column.field}
                scope="col"
                className={ALIGN[column.align ?? 'start']}
                aria-sort={sort?.field === column.field ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {column.sortable && onSortChange ? (
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => toggle(column.field)}>
                    {column.label}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
            {rowActions ? (
              <th scope="col">
                <span className="sr-only">{messages.actions}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={rowLink ? 'hover relative' : undefined}>
              {selection ? (
                <td className="relative z-10">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    aria-label={messages.selectRow}
                    checked={selection.selected.includes(rowKey(row))}
                    onChange={() => select(rowKey(row))}
                  />
                </td>
              ) : null}
              {columns.map((column, index) => {
                const value = <FormattedValue value={fieldValue(row, column.field)} format={column.format} />;
                return (
                  <td key={column.field} className={ALIGN[column.align ?? 'start']}>
                    {rowLink && index === 0 ? rowLink(row, value) : value}
                  </td>
                );
              })}
              {rowActions ? (
                <td>
                  <div className="relative z-10 flex justify-end gap-2">{rowActions(row)}</div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
`,
  pagination: `import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { paginationVariants, type PaginationVariants } from './pagination.variants';

export interface PaginationProps extends PaginationVariants {
  /** Current page, from 1. */
  page: number;
  /** Known total, when the operation returns it; otherwise hasNext decides. */
  pageCount?: number | null;
  hasNext?: boolean;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageCount = null, hasNext, onPageChange, size }: PaginationProps) {
  const next = hasNext ?? (pageCount !== null && page < pageCount);
  const item = paginationVariants({ size });
  return (
    <nav className="join" aria-label={messages.pagination}>
      <button type="button" className={item} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        {messages.previous}
      </button>
      <span className={cn(item, 'btn-disabled')} aria-current="page">
        {pageCount ? \`\${page} / \${pageCount}\` : page}
      </span>
      <button type="button" className={item} disabled={!next} onClick={() => onPageChange(page + 1)}>
        {messages.next}
      </button>
    </nav>
  );
}
`,
  drawer: `import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { drawerVariants, type DrawerVariants } from './drawer.variants';

export interface DrawerProps extends DrawerVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** A side panel over the page: a native <dialog> (focus trap, Escape and the backdrop close it). */
export function Drawer({ open, onClose, title, children, actions, side }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={cn(drawerVariants({ side }))} aria-labelledby={title ? titleId : undefined} onClose={onClose}>
      <div className="modal-box flex h-full max-h-screen w-full max-w-md flex-col rounded-none">
        {title ? (
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="flex-1 overflow-y-auto py-4">{children}</div>
        {actions ? <div className="modal-action">{actions}</div> : null}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">{messages.close}</button>
      </form>
    </dialog>
  );
}
`,
  'bulk-bar': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { bulkBarVariants, type BulkBarVariants } from './bulk-bar.variants';

export interface BulkBarProps extends BulkBarVariants {
  /** How many rows are selected: with none, the bar is not shown. */
  count: number;
  /** The bulkActions of the design. */
  children?: ReactNode;
  onClear?: () => void;
  className?: string;
}

export function BulkBar({ count, children, onClear, appearance, className }: BulkBarProps) {
  if (count === 0) return null;
  return (
    <div role="region" aria-label={messages.selected} className={cn(bulkBarVariants({ appearance }), className)}>
      <span className="font-medium">
        {count} {messages.selected}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
      {onClear ? (
        <button type="button" className="btn btn-ghost btn-sm ms-auto" onClick={onClear}>
          {messages.clearSelection}
        </button>
      ) : null}
    </div>
  );
}
`,
  'column-toggle': `import { useId, useState } from 'react';
import { messages } from '../../messages';
import type { ColumnChoice } from '../../sections/section-types';
import { columnToggleVariants, type ColumnToggleVariants } from './column-toggle.variants';

export interface ColumnToggleProps extends ColumnToggleVariants {
  columns: readonly ColumnChoice[];
  onToggle: (field: string) => void;
}

/** The toggleable columns of a table, one checkbox each, behind a button. */
export function ColumnToggle({ columns, onToggle, appearance, size }: ColumnToggleProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="relative">
      <button type="button" className={columnToggleVariants({ appearance, size })} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {messages.columns}
      </button>
      {open ? (
        <ul id={id} className="menu absolute end-0 z-20 mt-1 w-56 rounded-box bg-base-100 shadow-sm">
          {columns.map((column) => (
            <li key={column.field}>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="checkbox checkbox-sm" checked={column.visible} onChange={() => onToggle(column.field)} />
                {column.label}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
`,
  'load-more': `import { useEffect, useRef } from 'react';
import { messages } from '../../messages';
import { loadMoreVariants, type LoadMoreVariants } from './load-more.variants';

export interface LoadMoreProps extends LoadMoreVariants {
  hasNext: boolean;
  loading: boolean;
  onMore: () => void;
}

/** The end of an endless collection: asks for the next page when it scrolls into view, or when pressed. */
export function LoadMore({ hasNext, loading, onMore, appearance, size }: LoadMoreProps) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(onMore);
  useEffect(() => {
    latest.current = onMore;
  });
  useEffect(() => {
    const node = button.current;
    if (!node || !hasNext || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) latest.current();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNext, loading]);
  if (!hasNext) return null;
  return (
    <div className="flex justify-center">
      <button ref={button} type="button" className={loadMoreVariants({ appearance, size })} disabled={loading} onClick={onMore}>
        {loading ? <span className="loading loading-spinner loading-xs" aria-hidden="true" /> : null}
        {messages.loadMore}
      </button>
    </div>
  );
}
`,
  'search-box': `import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { searchBoxVariants, type SearchBoxVariants } from './search-box.variants';

export interface SearchBoxProps extends SearchBoxVariants {
  /** What is searched now (it lives in the URL). */
  value: string;
  /** Accessible name of the box. */
  label: string;
  placeholder?: string;
  /** Search while typing, once it pauses; otherwise on Enter. */
  live?: boolean;
  onSearch: (term: string) => void;
  className?: string;
}

/** A search box (role=searchbox) over a collection. */
export function SearchBox({ value, label, placeholder, live = false, onSearch, size, className }: SearchBoxProps) {
  const [term, setTerm] = useState(value);
  const sent = useRef(value);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });
  const send = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === sent.current) return;
    sent.current = trimmed;
    latest.current(trimmed);
  };
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => {
      const trimmed = term.trim();
      if (trimmed === sent.current) return;
      sent.current = trimmed;
      latest.current(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [live, term]);
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        send(term);
      }}
    >
      <label className={cn(searchBoxVariants({ size }), className)}>
        <input type="search" className="grow" aria-label={label} placeholder={placeholder} value={term} onChange={(event) => setTerm(event.target.value)} />
      </label>
    </form>
  );
}
`,
  'item-list': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { EmptyState } from '../empty-state/empty-state';
import { itemListVariants, type ItemListVariants } from './item-list.variants';

export interface ItemListProps<Row extends object> extends ItemListVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  /** Where an item leads (rowLink): wraps its title in a link that stretches over the whole item. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  empty?: ReactNode;
}

export function ItemList<Row extends object>({ item, rows, rowKey, rowActions, rowLink, empty, appearance }: ItemListProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <ul className={cn(itemListVariants({ appearance }))}>
      {rows.map((row) => {
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        const title = item.title ? textOf(fieldValue(row, item.title)) : '';
        return (
          <li key={rowKey(row)} className={cn('list-row items-center', rowLink && 'relative')}>
            {image ? <img className="size-10 rounded-box object-cover" src={image} alt="" /> : null}
            <div className="list-col-grow">
              <p className="font-medium">{rowLink ? rowLink(row, title) : title}</p>
              {item.subtitle ? <p className="text-sm text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</p> : null}
              {item.meta?.length ? (
                <p className="text-xs text-base-content/60">{item.meta.map((meta) => textOf(fieldValue(row, meta))).filter(Boolean).join(' · ')}</p>
              ) : null}
            </div>
            {item.badge ? <Badge>{textOf(fieldValue(row, item.badge))}</Badge> : null}
            {rowActions ? <div className="relative z-10 flex gap-2">{rowActions(row)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
`,
  'card-grid': `import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ItemSlots } from '../../sections/section-types';
import { Badge } from '../badge/badge';
import { Card } from '../card/card';
import { EmptyState } from '../empty-state/empty-state';
import { cardGridVariants, type CardGridVariants } from './card-grid.variants';

export interface CardGridProps<Row extends object> extends CardGridVariants {
  item: ItemSlots;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  rowActions?: (row: Row) => ReactNode;
  /** Where a card leads (rowLink): wraps its title in a link that stretches over the whole card. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  empty?: ReactNode;
}

export function CardGrid<Row extends object>({ item, rows, rowKey, rowActions, rowLink, empty, columns }: CardGridProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  return (
    <div className={cn(cardGridVariants({ columns }))}>
      {rows.map((row) => {
        const title = item.title ? textOf(fieldValue(row, item.title)) : '';
        const image = item.image ? textOf(fieldValue(row, item.image)) : '';
        return (
          <Card
            key={rowKey(row)}
            title={rowLink ? rowLink(row, title) : title}
            image={image ? { src: image, alt: title } : null}
            actions={rowActions ? <div className="relative z-10 flex gap-2">{rowActions(row)}</div> : null}
            className={rowLink ? 'relative' : undefined}
          >
            {item.subtitle ? <p className="text-base-content/70">{textOf(fieldValue(row, item.subtitle))}</p> : null}
            {item.meta?.length ? (
              <p className="text-sm text-base-content/60">{item.meta.map((meta) => textOf(fieldValue(row, meta))).filter(Boolean).join(' · ')}</p>
            ) : null}
            {item.badge ? <Badge className="self-start">{textOf(fieldValue(row, item.badge))}</Badge> : null}
          </Card>
        );
      })}
    </div>
  );
}
`,
  'detail-view': `import { cn } from '../../lib/cn';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { FormattedValue } from '../formatted-value/formatted-value';
import { detailViewVariants, type DetailViewVariants } from './detail-view.variants';

export interface DetailViewProps extends DetailViewVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function DetailView({ fields, record, columns }: DetailViewProps) {
  return (
    <dl className={cn(detailViewVariants({ columns }))}>
      {fields.map((field) => (
        <div key={field.name}>
          <dt className="text-sm text-base-content/70">{field.label}</dt>
          <dd className="font-medium">
            <FormattedValue value={fieldValue(record, field.name)} format={field.format} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
`,
  'stat-grid': `import { cn } from '../../lib/cn';
import { formatValue } from '../../lib/format';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { statGridVariants, type StatGridVariants } from './stat-grid.variants';

export interface StatGridProps extends StatGridVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function StatGrid({ fields, record, direction }: StatGridProps) {
  return (
    <div className={cn(statGridVariants({ direction }))}>
      {fields.map((field) => (
        <div key={field.name} className="stat">
          <div className="stat-title">{field.label}</div>
          <div className="stat-value">{formatValue(fieldValue(record, field.name), field.format)}</div>
          {field.help ? <div className="stat-desc">{field.help}</div> : null}
        </div>
      ))}
    </div>
  );
}
`,
  tabs: `import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { tabsVariants, type TabsVariants } from './tabs.variants';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

export interface TabsProps extends TabsVariants {
  tabs: readonly TabItem[];
  /** Controlled by the page (a search param, so the tab is shareable). */
  active: string;
  onChange: (id: string) => void;
  label?: string;
}

export function Tabs({ tabs, active, onChange, label, appearance, size }: TabsProps) {
  const base = useId();
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const move = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (step && next) onChange(next.id);
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className={cn(tabsVariants({ appearance, size }))}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={\`\${base}-\${tab.id}\`}
            aria-selected={tab.id === current?.id}
            aria-controls={\`\${base}-\${tab.id}-panel\`}
            tabIndex={tab.id === current?.id ? 0 : -1}
            className={cn('tab', tab.id === current?.id && 'tab-active')}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {current ? (
        <div role="tabpanel" id={\`\${base}-\${current.id}-panel\`} aria-labelledby={\`\${base}-\${current.id}\`} className="pt-4">
          {current.content}
        </div>
      ) : null}
    </div>
  );
}
`,
  steps: `import { cn } from '../../lib/cn';
import { stepsVariants, type StepsVariants } from './steps.variants';

export interface StepItem {
  id: string;
  title: string;
}

export interface StepsProps extends StepsVariants {
  steps: readonly StepItem[];
  /** id of the current step: it and the ones before it are highlighted. */
  active: string;
  className?: string;
}

/** Where a multi-step form is: the current step has aria-current="step". */
export function Steps({ steps, active, direction, className }: StepsProps) {
  const at = steps.findIndex((step) => step.id === active);
  return (
    <ul className={cn(stepsVariants({ direction }), 'w-full', className)}>
      {steps.map((step, index) => (
        <li key={step.id} aria-current={index === at ? 'step' : undefined} className={cn('step', index <= at && 'step-primary')}>
          {step.title}
        </li>
      ))}
    </ul>
  );
}
`,
  'bar-chart': `import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { barChartVariants, type BarChartVariants } from './bar-chart.variants';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface BarChartProps extends BarChartVariants {
  points: readonly ChartPoint[];
  label: string;
  format?: Format;
}

/**
 * Horizontal bars in SVG: colors come from the theme (fill-primary…), never from here. The height is fixed
 * (row px per bar) and only the width stretches: a height that followed the width would grow with the screen.
 */
export function BarChart({ points, label, format, tone }: BarChartProps) {
  const max = Math.max(1, ...points.map((point) => point.value));
  const row = 28;
  return (
    <figure className="w-full">
      <svg role="img" aria-label={label} viewBox={\`0 0 100 \${points.length * row}\`} preserveAspectRatio="none" height={points.length * row} className={barChartVariants({ tone })}>
        {points.map((point, index) => (
          <rect key={point.label} x="0" y={index * row + 4} width={(point.value / max) * 100} height={row - 8} rx="2" />
        ))}
      </svg>
      <figcaption className="sr-only">
        <ul>
          {points.map((point) => (
            <li key={point.label}>
              {point.label}: {formatValue(point.value, format)}
            </li>
          ))}
        </ul>
      </figcaption>
      <ul className="mt-2 grid gap-1 text-sm" aria-hidden="true">
        {points.map((point) => (
          <li key={point.label} className="flex justify-between">
            <span>{point.label}</span>
            <span className="font-medium">{formatValue(point.value, format)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
`
};

/** Componentes sin variantes propias o que solo combinan otros. */
const EXTRA_VIEWS = {
  'src/common/components/formatted-value/formatted-value.tsx': `import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { Badge } from '../badge/badge';

/** One value rendered by its format (columns, detail fields). */
export function FormattedValue({ value, format = 'text' }: { value: unknown; format?: Format | undefined }) {
  if (value === null || value === undefined || value === '') return <span className="text-base-content/50">—</span>;
  // A list (steps, tags): one item per line, each in the field's format. Numbered or with bullets is the view's call.
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-base-content/50">—</span>;
    return (
      <ul className="list-disc space-y-1 ps-5">
        {value.map((item, index) => (
          <li key={index}>
            <FormattedValue value={item} format={format} />
          </li>
        ))}
      </ul>
    );
  }
  switch (format) {
    case 'badge':
      return <Badge>{formatValue(value, format)}</Badge>;
    case 'image':
      return <img className="size-10 rounded-box object-cover" src={String(value)} alt="" loading="lazy" />;
    case 'link':
      return (
        <a className="link link-primary" href={String(value)} target="_blank" rel="noreferrer">
          {String(value)}
        </a>
      );
    case 'email':
      return (
        <a className="link" href={\`mailto:\${String(value)}\`}>
          {String(value)}
        </a>
      );
    default:
      return <>{formatValue(value, format)}</>;
  }
}
`,
  'src/common/components/toaster/toaster.tsx': `import { useToastStore } from '../../stores/toast.store';
import { messages } from '../../messages';
import { Alert } from '../alert/alert';

/** Mounted once in the providers. Show a toast with useToastStore.getState().show(…). */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);
  if (toasts.length === 0) return null;
  return (
    <div className="toast toast-end toast-bottom z-50">
      {toasts.map((toast) => (
        <Alert
          key={toast.id}
          tone={toast.tone}
          appearance="solid"
          actions={
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => dismiss(toast.id)}>
              {messages.close}
            </button>
          }
        >
          {toast.message}
        </Alert>
      ))}
    </div>
  );
}
`,
  'src/common/components/confirm-dialog/confirm-dialog.tsx': `import { useConfirmStore } from '../../stores/confirm.store';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';

const VARIANT = { default: 'primary', warning: 'warning', error: 'error' } as const;

/** Mounted once in the providers. Ask with \`await confirm('Delete?')\` (stores/confirm.store). */
export function ConfirmDialog() {
  const request = useConfirmStore((state) => state.request);
  const answer = useConfirmStore((state) => state.answer);
  return (
    <Modal
      open={request !== null}
      onClose={() => answer(false)}
      title={request?.title ?? messages.confirmTitle}
      actions={
        <>
          <Button appearance="outline" onClick={() => answer(false)}>
            {request?.cancelLabel ?? messages.cancel}
          </Button>
          <Button variant={VARIANT[request?.tone ?? 'default']} onClick={() => answer(true)}>
            {request?.confirmLabel ?? messages.confirm}
          </Button>
        </>
      }
    >
      {request?.message}
    </Modal>
  );
}
`
};

// ---------------------------------------------------------------------------------------------
// Infraestructura (generada).
// ---------------------------------------------------------------------------------------------

/**
 * La infraestructura de common sin DOM, por piezas (se comparte con feel-expo: `./shared`). `file` es el tipo del
 * archivo que recibe `FieldConfig.upload`: `File` en el navegador; otra plataforma declara el suyo (`declare`).
 */
export function commonInfrastructure(model, { header = HEADER(model.name), file = { type: 'File', declare: '' } } = {}) {
  // Con i18n (D7), el idioma de la carga, la moneda y la zona horaria salen del spec (i18n.ts); sin él, de
  // locale.ts, que es del agente.
  const i18n = Boolean(model.i18n);
  const zone = i18n ? ', timeZone: TIME_ZONE' : '';
  const format = `${header}import type { Format } from '../sections/section-types';
${i18n ? "import { CURRENCY, LOCALE, TIME_ZONE } from './i18n';" : "import { CURRENCY, LOCALE } from './locale';"}

const number = new Intl.NumberFormat(LOCALE);
const currency = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY });
const percent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium'${zone} });
const dateTime = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short'${zone} });

const asDate = (value: unknown): Date | null => {
  const parsed = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Text of a value in a format of the design (column.format, field.format). Percentages are
 * fractions (0.25 → 25 %). An unparseable value is shown as-is.
 */
export function formatValue(value: unknown, format: Format = 'text'): string {
  if (value === null || value === undefined) return '';
  switch (format) {
    case 'number':
      return typeof value === 'number' ? number.format(value) : String(value);
    case 'currency':
      return typeof value === 'number' ? currency.format(value) : String(value);
    case 'percent':
      return typeof value === 'number' ? percent.format(value) : String(value);
    case 'date':
    case 'datetime': {
      const parsed = asDate(value);
      if (!parsed) return String(value);
      return format === 'date' ? date.format(parsed) : dateTime.format(parsed);
    }
    case 'boolean':
      return value ? '✓' : '—';
    default:
      // A list of values reads as a list ("a, b, c"), never as JSON; a record still has no text of its own.
      if (Array.isArray(value)) return value.map((item) => formatValue(item, format)).filter(Boolean).join(', ');
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
}
`;

  const locale = `/** Locale and currency of every formatted value. Set them to those of the app. */
export const LOCALE = 'en-US';
export const CURRENCY = 'USD';
`;


  const sectionTypes = `${header}${file.declare}/** An option of a select or radio field (fixed, or mapped from an operation). */
export interface Option {
  value: string;
  label: string;
  /** The record it comes from, when the options come from an operation: what else the view shows of each option
   * (a price, an icon, a description) is read here, never fetched again. */
  row?: Readonly<Record<string, unknown>>;
}

/** Display formats of the design (column.format, field.format). */
export type Format = 'text' | 'number' | 'currency' | 'percent' | 'date' | 'datetime' | 'badge' | 'boolean' | 'image' | 'link' | 'email';

export type Widget =
  | 'input'
  | 'textarea'
  | 'select'
  | 'checkbox'
  | 'radio'
  | 'toggle'
  | 'file'
  | 'range'
  | 'rating'
  | 'hidden'
  | 'text'
  | 'group'
  | 'repeater'
  | 'combobox'
  | 'multiselect'
  | 'daterange';

export type InputType = 'text' | 'email' | 'password' | 'number' | 'tel' | 'url' | 'search' | 'date' | 'datetime' | 'time' | 'color';

/** A field of a form section. Validation lives in the page schema (Zod), not here. */
export interface FieldConfig<Name extends string = string> {
  name: Name;
  label: string;
  widget: Widget;
  type?: InputType;
  placeholder?: string;
  help?: string;
  required?: boolean;
  /** Seen but not editable (a condition of the design, or options waiting for another field). */
  disabled?: boolean;
  /** Seen and sent, not editable. */
  readOnly?: boolean;
  options?: readonly Option[];
  /** combobox whose options come from a search: what is typed. */
  onSearch?: (term: string) => void;
  /** group: its fields (full names, address.street) · repeater: the fields of each row (names within the row). */
  fields?: readonly FieldConfig[];
  /** repeater: the values of a new row, and how many rows it takes. */
  row?: Readonly<Record<string, unknown>>;
  min?: number;
  max?: number;
  /** file: the types it takes (accept attribute), the largest size in bytes and whether it takes several. */
  accept?: string;
  maxSize?: number;
  multiple?: boolean;
  /** file uploaded on its own (upload.operation): sends one file, resolves the reference the form keeps. */
  upload?: (file: ${file.type}, onProgress: (fraction: number) => void) => Promise<string>;
}

/** A field shown by detail and stats sections. */
export interface DisplayField {
  name: string;
  label: string;
  format?: Format;
  help?: string;
}

export interface ColumnConfig {
  field: string;
  label: string;
  format?: Format;
  sortable?: boolean;
  align?: 'start' | 'center' | 'end';
  /** Starts hidden; with toggleable, the user can show it. */
  hidden?: boolean;
  /** The user can show or hide it (the choice lives in ui.store). */
  toggleable?: boolean;
}

/** A toggleable column and whether it shows now. */
export interface ColumnChoice {
  field: string;
  label: string;
  visible: boolean;
}

/** The selected rows of a table (by rowKey) and how they change. */
export interface SelectionState {
  mode: 'single' | 'multiple';
  selected: readonly string[];
  onChange: (keys: string[]) => void;
}

/** Which field of each item fills each slot of a list or cards section. */
export interface ItemSlots {
  title?: string;
  subtitle?: string;
  image?: string;
  badge?: string;
  meta?: readonly string[];
}

export interface SortState {
  field: string;
  direction: 'asc' | 'desc';
}
`;

  const toastStore = `${header}import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ToastState {
  toasts: Toast[];
  show: (message: string, tone?: ToastTone) => void;
  dismiss: (id: number) => void;
}

/** How long a toast stays on screen. */
export const TOAST_MS = 4_000;
let nextId = 1;

/** Transient messages (on.success.toast). Call it from outside React: useToastStore.getState().show(…). */
export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  show: (message, tone = 'success') => {
    const id = nextId++;
    set((state) => ({ toasts: [...state.toasts, { id, message, tone }] }));
    setTimeout(() => get().dismiss(id), TOAST_MS);
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));
`;

  const confirmStore = `${header}import { create } from 'zustand';

export type ConfirmTone = 'default' | 'warning' | 'error';

/** What action.confirm asks: the message alone or with its own title and button texts. */
export interface ConfirmQuestion {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface ConfirmRequest extends ConfirmQuestion {
  tone: ConfirmTone;
}

export interface ConfirmState {
  request: ConfirmRequest | null;
  resolve: ((accepted: boolean) => void) | null;
  ask: (question: string | ConfirmQuestion, tone?: ConfirmTone) => Promise<boolean>;
  answer: (accepted: boolean) => void;
}

/** The question before an action (action.confirm), answered in ConfirmDialog. */
export const useConfirmStore = create<ConfirmState>()((set, get) => ({
  request: null,
  resolve: null,
  ask: (question, tone = 'default') =>
    new Promise<boolean>((resolve) => {
      get().resolve?.(false);
      set({ request: { ...(typeof question === 'string' ? { message: question } : question), tone }, resolve });
    }),
  answer: (accepted) => {
    get().resolve?.(accepted);
    set({ request: null, resolve: null });
  },
}));

/** \`if (await confirm('Delete the product?', 'error')) …\` or \`confirm({ title, message, confirmLabel }, 'error')\`. */
export const confirm = (question: string | ConfirmQuestion, tone?: ConfirmTone): Promise<boolean> => useConfirmStore.getState().ask(question, tone);
`;

  const asyncBoundary = `${header}import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { messages } from '../../messages';
import { Alert } from '../alert/alert';
import { Loading, Skeleton } from '../loading/loading';

interface ErrorBoundaryProps {
  onReset: () => void;
  children: ReactNode;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  reset = () => {
    this.props.onReset();
    this.setState({ error: null });
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Alert
        tone="error"
        actions={
          <button type="button" className="btn btn-sm" onClick={this.reset}>
            {messages.retry}
          </button>
        }
      >
        {messages.error}
      </Alert>
    );
  }
}

export interface AsyncBoundaryProps {
  /** loading: of the section in the design. */
  loading?: 'spinner' | 'skeleton';
  children: ReactNode;
}

/**
 * Loading and error states of one section that reads with useSuspenseQuery: the rest of the page
 * keeps working while it loads or fails, and Retry refetches only its queries.
 */
export function AsyncBoundary({ loading = 'spinner', children }: AsyncBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary onReset={reset}>
          <Suspense fallback={loading === 'skeleton' ? <Skeleton /> : <Loading />}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
`;

  return {
    format: generated('src/common/lib/format.ts', format),
    locale: i18n ? null : seed('src/common/lib/locale.ts', locale),
    sectionTypes: generated('src/common/sections/section-types.ts', sectionTypes),
    toastStore: generated('src/common/stores/toast.store.ts', toastStore),
    confirmStore: generated('src/common/stores/confirm.store.ts', confirmStore),
    // Con Suspense y QueryErrorResetBoundary, pero pinta con componentes del DOM: solo para feel-react.
    asyncBoundary: generated('src/common/components/async-boundary/async-boundary.tsx', asyncBoundary)
  };
}

function infrastructure(header, model) {
  const parts = commonInfrastructure(model, { header });
  return [
    parts.format,
    ...(parts.locale ? [parts.locale] : []),
    recordLibFile(header),
    parts.sectionTypes,
    parts.toastStore,
    parts.confirmStore,
    parts.asyncBoundary
  ];
}

function commonTest(header) {
  return generated(
    'src/test/common.test.tsx',
    `${header}import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { Button } from '../common/components/button/button';
import { buttonVariants } from '../common/components/button/button.variants';
import { DataTable } from '../common/components/data-table/data-table';
import { formatValue } from '../common/lib/format';
import { fieldValue } from '../common/lib/record';
import { FormSection } from '../common/sections/form-section';
import { confirm, useConfirmStore } from '../common/stores/confirm.store';
import { useToastStore } from '../common/stores/toast.store';

interface Contact {
  name: string;
  topic: string;
}

function ContactForm({ onSubmit }: { onSubmit: (values: Contact) => void }) {
  const form = useForm<Contact>({ defaultValues: { name: '', topic: 'sales' } });
  return (
    <FormSection
      title="Contact"
      form={form}
      fields={[
        { name: 'name', label: 'Name', widget: 'input', required: true },
        { name: 'topic', label: 'Topic', widget: 'select', options: [{ value: 'sales', label: 'Sales' }, { value: 'support', label: 'Support' }] },
      ]}
      onSubmit={onSubmit}
      actions={<Button type="submit">Send</Button>}
    />
  );
}

describe('common', () => {
  it('renders a form section whose labels point to registered controls', async () => {
    const sent: Contact[] = [];
    render(<ContactForm onSubmit={(values) => sent.push(values)} />);
    await userEvent.type(screen.getByLabelText(/Name/), 'Ada');
    await userEvent.selectOptions(screen.getByLabelText('Topic'), 'support');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sent).toEqual([{ name: 'Ada', topic: 'support' }]);
  });

  it('builds button classes from literal variants', () => {
    expect(buttonVariants({ variant: 'primary', size: 'sm' })).toContain('btn-primary');
    expect(buttonVariants({ variant: 'primary', size: 'sm' })).toContain('btn-sm');
  });

  it('reads nested fields and formats values', () => {
    expect(fieldValue({ category: { name: 'Lamps' } }, 'category.name')).toBe('Lamps');
    expect(formatValue(true, 'boolean')).toBe('✓');
    expect(formatValue('not a date', 'date')).toBe('not a date');
    // A list reads as a list, never as JSON.
    expect(formatValue(['Call us', 'Send the form'])).toBe('Call us, Send the form');
    expect(formatValue([1200, 30], 'number')).not.toContain('[');
  });

  it('shows the empty state of a collection', () => {
    render(<DataTable columns={[{ field: 'name', label: 'Name' }]} rows={[]} rowKey={() => ''} empty="Nothing yet" />);
    expect(screen.getByText('Nothing yet').textContent).toBe('Nothing yet');
  });

  it('sorts by a sortable column', async () => {
    const changes: unknown[] = [];
    render(
      <DataTable
        columns={[{ field: 'name', label: 'Name', sortable: true }]}
        rows={[{ id: '1', name: 'Desk' }]}
        rowKey={(row) => row.id}
        onSortChange={(sort) => changes.push(sort)}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(changes).toEqual([{ field: 'name', direction: 'asc' }]);
  });

  it('links the first cell of a row (rowLink)', () => {
    render(
      <DataTable
        columns={[{ field: 'name', label: 'Name' }]}
        rows={[{ id: '1', name: 'Desk' }]}
        rowKey={(row) => row.id}
        rowLink={(row, content) => <a href={\`/products/\${row.id}\`}>{content}</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Desk' }).getAttribute('href')).toBe('/products/1');
  });

  it('resolves a confirmation with the answer', async () => {
    const answer = confirm('Delete?');
    expect(useConfirmStore.getState().request?.message).toBe('Delete?');
    useConfirmStore.getState().answer(true);
    await expect(answer).resolves.toBe(true);
  });

  it('queues and dismisses toasts', () => {
    useToastStore.getState().show('Saved');
    const [toast] = useToastStore.getState().toasts;
    expect(toast?.message).toBe('Saved');
    useToastStore.getState().dismiss(toast?.id ?? 0);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
`
  );
}

export function commonFiles(model, { header = HEADER(model.name) } = {}) {
  const files = [];
  for (const component of COMPONENTS) {
    files.push(variantsFile(component));
    files.push(seed(`${componentDir(component.name)}/${component.name}.tsx`, VIEWS[component.name]));
  }
  for (const [path, content] of Object.entries(EXTRA_VIEWS)) files.push(seed(path, content));
  files.push(...infrastructure(header, model));
  // Del agente: `npm run feel:catalog` lo mantiene al día con los *.variants.ts reales.
  files.push(seed('src/common/components/catalog.json',`${JSON.stringify(catalog(), null, 2)}\n`));
  files.push(commonTest(header));
  return files;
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
