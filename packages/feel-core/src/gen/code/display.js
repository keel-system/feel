// Lo que pintan los componentes comunes, sin DOM: common/lib/format.ts (un valor en un formato del diseño), locale.ts (del
// agente, sin i18n) y common/sections/section-types.ts (la configuración de campos, columnas y huecos que da la lógica).

/** Los tres contenidos. `file` es el tipo del archivo que recibe `FieldConfig.upload`; `declare`, su declaración. */
export function displayFiles(model, { header, file = { type: 'File', declare: '' } }) {
  // Con i18n (D7), el idioma de la carga, la moneda y la zona horaria salen del spec (i18n.ts); sin él, de
  // locale.ts, que es del agente.
  const i18n = Boolean(model.i18n);
  const zone = i18n ? ', timeZone: TIME_ZONE' : '';
  const format = `${header}import type { Format, ItemSlots } from '../sections/section-types';
${i18n ? "import { CURRENCY, LOCALE, TIME_ZONE } from './i18n';" : "import { CURRENCY, LOCALE } from './locale';"}
import { fieldValue, textOf } from './record';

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

/** The loose data of an item of a collection (item.meta), each in its format, without the empty ones. */
export function metaTexts(row: object, meta: ItemSlots['meta'] = []): string[] {
  return meta.map((slot) => (typeof slot === 'string' ? textOf(fieldValue(row, slot)) : formatValue(fieldValue(row, slot.field), slot.format))).filter(Boolean);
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
  /** repeater: the values of a new row. */
  row?: Readonly<Record<string, unknown>>;
  /** repeater: how many rows it takes · multiselect: how many options (the view may lock the rest at the max, or count what is left). */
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
  /** The design does not draw the label: only a screen reader gets it. */
  labelHidden?: boolean;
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
  /** The design does not draw the title: it names the item and its picture for a screen reader. */
  titleHidden?: boolean;
  subtitle?: string;
  image?: string;
  badge?: string;
  meta?: readonly (string | { field: string; format: Format })[];
}

export interface SortState {
  field: string;
  direction: 'asc' | 'desc';
}
`;

  return { format, locale, sectionTypes };
}
