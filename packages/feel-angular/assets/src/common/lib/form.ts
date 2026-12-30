import { type Signal, computed, effect, linkedSignal, signal, untracked } from '@angular/core';
import { type FieldTree, type SchemaPath, type SchemaPathTree, applyEach, disabled, form as signalForm, readonly, validateStandardSchema } from '@angular/forms/signals';
import { z } from 'zod';
import type { FieldConfig } from '../sections/section-types';

type Model = Record<string, unknown>;

/** What a form section renders and sends: a Signal Forms tree validated with the Zod schema of the design. */
export interface FormHandle<Values extends object = object, Output = unknown> {
  /** The values while they are edited. */
  values: Signal<Values>;
  /** The values differ from the ones the form started with. */
  dirty: Signal<boolean>;
  /** The field of a full name: 'address.street', or 'items.0.sku' in a row. */
  field: <T = unknown>(name: string) => FieldTree<T>;
  /** The message of a field, once the form (or its step) was sent; null while it is right or not checked yet. With `parts`, also those of its parts (a date range). */
  error: (name: string, parts?: boolean) => string | null;
  /** Validates everything and, if it is right, runs the action with the output of the schema; if not, focuses the first error. */
  submit: (action: (values: Output) => unknown) => Promise<void>;
  /** Validates only these fields (a step of a wizard) and says whether they are right. */
  trigger: (names: readonly string[]) => Promise<boolean>;
  /** The current values become the initial ones: nothing is pending and no message shows. */
  reset: () => void;
  /** Back to the values the form started with: it empties after a successful submit. */
  clear: () => void;
  /** Sets other fields when the user changes this one (reset). */
  resetWhen: (name: string, targets: Readonly<Record<string, unknown>>) => void;
  /** Fills other fields with the option chosen in this one (options.set); undefined leaves them as they are. */
  fillFrom: (name: string, chosen: () => object | undefined, values: (chosen: object) => Readonly<Record<string, unknown>>) => void;
  /** Where the form reads which fields are disabled or read-only now: the configuration its section shows. */
  describe: (fields: () => readonly FieldConfig[] | undefined) => void;
}

export interface FormOptions<Values extends object, Schema extends z.ZodType> {
  schema: Schema;
  /** The initial values; with a read that prefills them, they are taken once, when `ready` says it has arrived. */
  defaults: () => Values;
  ready?: () => boolean;
  /** Fields that hold a file: null until one is chosen. */
  files?: readonly string[];
  /** Repeaters: the names of the fields of each row. */
  rows?: Readonly<Record<string, readonly string[]>>;
}

const at = <T>(node: unknown, name: string): T => name.split('.').reduce<unknown>((parent, key) => (parent as Model)[key], node) as T;
const isPlain = (value: unknown): value is Model => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

/** A model holds null where nothing was chosen; the schema of the design expects undefined. */
function toInput(value: unknown): unknown {
  if (value === null) return undefined;
  if (Array.isArray(value)) return value.map(toInput);
  return isPlain(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toInput(item)])) : value;
}

/** The full names of the fields of a model: a list and a file are one field. */
const leavesOf = (value: Model, prefix = ''): string[] =>
  Object.entries(value).flatMap(([key, item]) => (isPlain(item) ? [`${prefix}${key}`, ...leavesOf(item, `${prefix}${key}.`)] : [`${prefix}${key}`]));

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  if (!isPlain(a) || !isPlain(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameValue(a[key], b[key]));
}

/** A copy of the values with the field of this full name changed. */
function withValue(values: Model, [key = '', ...rest]: readonly string[], value: unknown): Model {
  const inner = values[key];
  return { ...values, [key]: rest.length ? withValue(isPlain(inner) ? inner : {}, rest, value) : value };
}

const withFiles = (values: object, files: readonly string[]): Model => {
  const model = structuredClone(values) as Model;
  for (const name of files) {
    const keys = name.split('.');
    const last = keys.pop() ?? name;
    let node = model;
    for (const key of keys) node = (node[key] ??= {}) as Model;
    node[last] = null;
  }
  return model;
};

/** The configurations by full name; those of the rows of a repeater, by 'items.*.sku'. */
function byName(fields: readonly FieldConfig[] | undefined, found = new Map<string, FieldConfig>()): Map<string, FieldConfig> {
  for (const field of fields ?? []) {
    found.set(field.name, field);
    if (field.widget === 'repeater') for (const child of field.fields ?? []) found.set(`${field.name}.*.${child.name}`, child);
    else byName(field.fields, found);
  }
  return found;
}

/** The form of a section. Call it in the injection context of the section. */
export function injectForm<Values extends object, Schema extends z.ZodType>({
  schema,
  defaults,
  ready = () => true,
  files = [],
  rows = {},
}: FormOptions<Values, Schema>): FormHandle<Values, z.output<Schema>> {
  const input = z.preprocess(toInput, schema);
  const startingAt = computed(() => ({ ready: ready(), values: withFiles(defaults(), files) }));
  const model = linkedSignal<{ ready: boolean; values: Model }, Model>({
    source: startingAt,
    // What the user wrote stays when the read that prefilled the form is fetched again.
    computation: (source, previous) => (previous?.source.ready ? previous.value : source.values),
  });
  /** The values nothing is pending against: the ones it started with, then the ones that were sent. */
  const settled = linkedSignal<{ ready: boolean; values: Model }, Model>({
    source: startingAt,
    computation: (source, previous) => (previous?.source.ready ? previous.value : source.values),
  });
  const described = signal<() => readonly FieldConfig[] | undefined>(() => undefined);
  const configs = computed(() => byName(described()()));
  // Messages show for everything after a submit, and for the fields of a step after its "next".
  const checked = signal<'all' | readonly string[]>([]);
  const showsAt = (name: string): boolean => {
    const names = checked();
    return names === 'all' || names.some((one) => name === one || name.startsWith(`${one}.`));
  };

  const tree = signalForm(model, (path) => {
    validateStandardSchema(path as unknown as SchemaPath<Model>, () => (checked().length ? input : undefined));
    const states = (field: SchemaPathTree<unknown>, name: string) => {
      disabled(field as SchemaPath<unknown>, () => configs().get(name)?.disabled ?? false);
      readonly(field as SchemaPath<unknown>, () => {
        const config = configs().get(name);
        return config?.widget === 'text' || (config?.readOnly ?? false);
      });
    };
    for (const name of untracked(() => leavesOf(model()))) {
      const field = at<SchemaPathTree<unknown>>(path, name);
      states(field, name);
      const names = rows[name];
      if (names) {
        applyEach(field as SchemaPathTree<Model[]>, (row) => {
          for (const child of names) states(at(row, child), `${name}.*.${child}`);
        });
      }
    }
  }) as unknown as FieldTree<Model>;

  const field = <T>(name: string): FieldTree<T> => at<FieldTree<T>>(tree, name);
  const focusFirst = (issues: readonly z.core.$ZodIssue[]) => {
    // In the order of the form: a rule the server checks comes last, wherever its field is.
    const order = untracked(() => leavesOf(model()));
    const place = ({ path }: z.core.$ZodIssue) => order.indexOf(path.filter((key) => typeof key !== 'number').join('.'));
    const first = [...issues].sort((a, b) => place(a) - place(b))[0];
    if (first?.path.length) field(first.path.join('.'))?.()?.focusBoundControl();
  };
  const check = () => input.safeParseAsync(untracked(model));

  return {
    values: model.asReadonly() as unknown as Signal<Values>,
    // By value: a control may write back what it was given (a date input does), and undoing a change leaves nothing pending.
    dirty: computed(() => !sameValue(model(), settled())),
    field,
    error: (name, parts = false) => {
      if (!showsAt(name)) return null;
      const state = field(name)();
      return (parts ? state.errorSummary() : state.errors())[0]?.message ?? null;
    },
    submit: async (action) => {
      checked.set('all');
      const result = await check();
      if (result.success) await action(result.data as z.output<Schema>);
      else focusFirst(result.error.issues);
    },
    trigger: async (names) => {
      checked.update((before) => (before === 'all' ? before : [...new Set([...before, ...names])]));
      const result = await check();
      if (result.success) return true;
      const wrong = result.error.issues.filter((issue) => names.some((name) => `${issue.path.join('.')}.`.startsWith(`${name}.`)));
      focusFirst(wrong);
      return wrong.length === 0;
    },
    clear: () => {
      model.set(untracked(startingAt).values);
      checked.set([]);
      settled.set(untracked(model));
      tree().reset();
    },
    reset: () => {
      checked.set([]);
      settled.set(untracked(model));
      tree().reset();
    },
    resetWhen: (name, targets) => {
      let before = untracked(() => field(name)().value());
      effect(() => {
        const state = field(name)();
        const value = state.value();
        if (Object.is(value, before)) return;
        before = value;
        // The values that prefill the form are not a change of the user.
        if (!untracked(state.dirty)) return;
        untracked(() => {
          for (const [target, empty] of Object.entries(targets)) field(target)().value.set(empty);
        });
      });
    },
    fillFrom: (name, chosen, values) => {
      effect(() => {
        const option = chosen();
        if (!option || !ready()) return;
        untracked(() => {
          // What the form started with is not a change of the user, and neither is what follows from it.
          const started = !field(name)().dirty();
          for (const [target, value] of Object.entries(values(option))) {
            field(target)().value.set(value);
            if (started) settled.update((before) => withValue(before, target.split('.'), value));
          }
        });
      });
    },
    describe: (fields) => described.set(fields),
  };
}
