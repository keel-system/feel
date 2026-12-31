// src/common/sections: un renderer por tipo de sección del DSL (form, table, list, cards, detail,
// stats, chart, hero, content, tabs). Son presentacionales: reciben la configuración de la sección
// (campos, columnas, slots) y los datos, y componen los componentes de common. Los datos y la
// lógica (queries, mutaciones, outcomes) los pone el hook generado de cada página (I4).
//
// Sembrados: el agente los ajusta al diseño una vez y sirven a todas las páginas. `custom` no
// tiene renderer: lo escribe el agente en el módulo.

import { seed } from './render.js';

const shell = `import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SectionProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Toolbar of the section (actions of the design). */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Frame shared by every section: heading, description and toolbar. */
export function Section({ title, description, actions, children, className }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cn('flex flex-col gap-4', className)}>
      {title || description || actions ? (
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div>
            {title ? (
              <h2 id={id} className="text-lg font-semibold">
                {title}
              </h2>
            ) : null}
            {description ? <p className="text-base-content/70">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}
`;

const form = `import { useId, type ReactNode } from 'react';
import { get, useController, useFieldArray, useFormState, type FieldValues, type UseFormReturn } from 'react-hook-form';
import { Alert } from '../components/alert/alert';
import { Button } from '../components/button/button';
import { Checkbox, Combobox, FileUpload, Input, MultiSelect, RadioGroup, Range, Rating, Select, Textarea, Toggle } from '../components/form-controls/form-controls';
import { FormField } from '../components/form-field/form-field';
import { messages } from '../messages';
import { Section, type SectionProps } from './section';
import type { FieldConfig } from './section-types';

export interface FormSectionProps<Values extends FieldValues, Output = Values> extends Omit<SectionProps, 'children' | 'actions'> {
  form: UseFormReturn<Values, unknown, Output>;
  fields: readonly FieldConfig[];
  onSubmit: (values: Output) => unknown;
  /** Buttons of the form (submit, cancel…), below the fields. */
  actions?: ReactNode;
  /** Error of the last submit (on.error.alert). */
  error?: ReactNode;
  /** Above the fields: the steps of a multi-step form. */
  header?: ReactNode;
}

/** HTML input type of a field; datetime is datetime-local. */
const inputType = (field: FieldConfig) => (field.type === 'datetime' ? 'datetime-local' : (field.type ?? 'text'));

/** The error of a field, or of one of its parts (the from / to of a date range, the list of a repeater). */
function errorOf(errors: unknown, name: string): string | undefined {
  const found = get(errors, name) as { message?: unknown } | undefined;
  if (!found) return undefined;
  if (typeof found.message === 'string') return found.message;
  for (const part of Object.values(found)) {
    const message = (part as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string') return message;
  }
  return undefined;
}

export function FormSection<Values extends FieldValues, Output = Values>({
  form,
  fields,
  onSubmit,
  actions,
  error,
  header,
  ...section
}: FormSectionProps<Values, Output>) {
  const formId = useId();
  // The controls work on any field path: the field configs carry the names, the schema checks the values.
  const control = form as unknown as UseFormReturn<FieldValues>;
  return (
    <Section {...section}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex max-w-2xl flex-col gap-2">
        {header}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {fields.map((field) => (
          <FieldControl key={field.name} form={control} field={field} name={field.name} formId={formId} />
        ))}
        {actions ? <div className="flex flex-wrap justify-end gap-2 pt-2">{actions}</div> : null}
      </form>
    </Section>
  );
}

interface FieldControlProps {
  form: UseFormReturn<FieldValues>;
  field: FieldConfig;
  /** Path of the value: the field name, or <repeater>.<row>.<name> in a row. */
  name: string;
  formId: string;
}

/** One field of the design: its control with label, help and error; a group of fields; or the rows of a repeater. */
function FieldControl({ form, field, name, formId }: FieldControlProps) {
  const { errors } = useFormState({ control: form.control, name });
  const id = \`\${formId}-\${name}\`;
  if (field.widget === 'group') {
    return (
      <FormField id={id} label={field.label} help={field.help} group>
        {(field.fields ?? []).map((child) => (
          <FieldControl key={child.name} form={form} field={child} name={child.name} formId={formId} />
        ))}
      </FormField>
    );
  }
  if (field.widget === 'repeater') return <RepeaterField form={form} field={field} name={name} formId={formId} />;
  if (field.widget === 'hidden') return <input type="hidden" {...form.register(name)} />;
  const message = errorOf(errors, name);
  const invalid = message !== undefined;
  const described = message ? \`\${id}-error\` : field.help ? \`\${id}-help\` : undefined;
  // disabled/readOnly as attributes, not through register: the value is still sent.
  const state = { id, invalid, 'aria-describedby': described, disabled: field.disabled, readOnly: field.readOnly };
  // The asterisk of the label is not read out: the control says it.
  const required = { 'aria-required': field.required || undefined };
  const group = field.widget === 'radio' || field.widget === 'rating';
  let control: ReactNode;
  switch (field.widget) {
    case 'textarea':
      control = <Textarea {...state} {...required} {...form.register(name)} placeholder={field.placeholder} />;
      break;
    case 'select':
      control = <Select {...state} {...required} {...form.register(name)} options={field.options ?? []} placeholder={field.placeholder ?? ''} />;
      break;
    case 'multiselect':
      control = <MultiSelect {...state} {...required} {...form.register(name)} options={field.options ?? []} />;
      break;
    case 'combobox':
      control = <ComboboxField form={form} field={field} name={name} formId={formId} id={id} invalid={invalid} described={described} />;
      break;
    case 'daterange':
      control = (
        <div className="flex flex-wrap items-center gap-2">
          <Input {...state} {...required} {...form.register(\`\${name}.from\`)} type="date" />
          <Input {...state} {...required} {...form.register(\`\${name}.to\`)} id={\`\${id}-to\`} type="date" aria-label={\`\${field.label} \${messages.until}\`} />
        </div>
      );
      break;
    case 'checkbox':
      control = <Checkbox {...state} {...required} {...form.register(name)} />;
      break;
    case 'toggle':
      control = <Toggle {...state} {...required} {...form.register(name)} />;
      break;
    case 'radio':
      control = <RadioGroup {...required} {...form.register(name)} invalid={invalid} options={field.options ?? []} label={field.label} />;
      break;
    case 'rating':
      control = <Rating {...required} {...form.register(name)} label={field.label} />;
      break;
    case 'range':
      control = <Range {...state} {...form.register(name)} />;
      break;
    case 'file':
      control = <FileField form={form} field={field} name={name} formId={formId} id={id} invalid={invalid} described={described} />;
      break;
    case 'text':
      control = <Input {...state} {...form.register(name)} readOnly />;
      break;
    default:
      control = <Input {...state} {...required} {...form.register(name)} type={inputType(field)} placeholder={field.placeholder} />;
  }
  return (
    <FormField id={id} label={field.label} help={field.help} error={message} required={field.required} group={group}>
      {control}
    </FormField>
  );
}

/** A combobox holds the value of the option picked, not what is typed: a controlled field. */
function ComboboxField({ form, field, name, id, invalid, described }: FieldControlProps & { id: string; invalid: boolean; described: string | undefined }) {
  const { field: value } = useController({ control: form.control, name });
  return (
    <Combobox
      id={id}
      value={String(value.value ?? '')}
      onChange={value.onChange}
      onBlur={value.onBlur}
      options={field.options ?? []}
      onSearch={field.onSearch}
      invalid={invalid}
      disabled={field.disabled}
      placeholder={field.placeholder}
      aria-describedby={described}
      aria-required={field.required || undefined}
    />
  );
}

/** A file holds the File itself, or the reference of its upload: a controlled field. */
function FileField({ form, field, name, id, invalid, described }: FieldControlProps & { id: string; invalid: boolean; described: string | undefined }) {
  const { field: value } = useController({ control: form.control, name });
  return (
    <FileUpload
      id={id}
      value={value.value}
      onChange={value.onChange}
      onBlur={value.onBlur}
      accept={field.accept}
      maxSize={field.maxSize}
      multiple={field.multiple}
      upload={field.upload}
      invalid={invalid}
      disabled={field.disabled}
      aria-describedby={described}
      aria-required={field.required || undefined}
    />
  );
}

/** The rows of a repeater: each one a group named "<label> <n>" with its fields and a remove button. */
function RepeaterField({ form, field, name, formId }: FieldControlProps) {
  const { fields: rows, append, remove } = useFieldArray({ control: form.control, name });
  const { errors } = useFormState({ control: form.control, name });
  const full = field.max !== undefined && rows.length >= field.max;
  return (
    <FormField id={\`\${formId}-\${name}\`} label={field.label} help={field.help} error={errorOf(errors, name)} required={field.required} group>
      {rows.map((row, index) => (
        <fieldset key={row.id} aria-label={\`\${field.label} \${index + 1}\`} className="flex flex-wrap items-end gap-3 rounded-box border border-base-300 p-3">
          {(field.fields ?? []).map((child) => (
            <FieldControl key={child.name} form={form} field={child} name={\`\${name}.\${index}.\${child.name}\`} formId={formId} />
          ))}
          <Button size="sm" appearance="outline" disabled={field.disabled} onClick={() => remove(index)}>
            {messages.remove}
          </Button>
        </fieldset>
      ))}
      <div>
        <Button size="sm" disabled={full || field.disabled} onClick={() => append({ ...field.row })}>
          {messages.add}
        </Button>
      </div>
    </FormField>
  );
}
`;

const collection = (name, component, propsName, extra = '', { table = false } = {}) => `import type { ReactNode } from 'react';
${table ? "import { BulkBar } from '../components/bulk-bar/bulk-bar';\nimport { ColumnToggle, type ColumnToggleProps } from '../components/column-toggle/column-toggle';\n" : ''}import { ${component}, type ${propsName} } from '../components/${kebab(component)}/${kebab(component)}';
import { LoadMore, type LoadMoreProps } from '../components/load-more/load-more';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxProps } from '../components/search-box/search-box';
import { Section, type SectionProps } from './section';

export interface ${name}Props<Row extends object> extends ${propsName}<Row>, Omit<SectionProps, 'children'> {
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  search?: SearchBoxProps | null;
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  more?: LoadMoreProps | null;${table ? `
  /** Buttons that act on the selected rows (bulkActions), in a bar shown while there is a selection. */
  bulkActions?: ReactNode;
  /** Menu of the columns that can be shown or hidden. */
  columnToggle?: ColumnToggleProps | null;` : ''}
}

${extra}export function ${name}<Row extends object>({ title, description, actions, className, search, filters, pagination, more, ${table ? 'bulkActions, columnToggle, ' : ''}...collection }: ${name}Props<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {search || filters${table ? ' || columnToggle' : ''} ? (
        <div className="flex flex-wrap items-end gap-3">
          {search ? <SearchBox {...search} /> : null}
          {filters}${table ? `
          {columnToggle ? (
            <div className="ms-auto">
              <ColumnToggle {...columnToggle} />
            </div>
          ) : null}` : ''}
        </div>
      ) : null}${table ? `
      {collection.selection && bulkActions ? (
        <BulkBar count={collection.selection.selected.length} onClear={() => collection.selection?.onChange([])}>
          {bulkActions}
        </BulkBar>
      ) : null}` : ''}
      <${component} {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
      {more ? <LoadMore {...more} /> : null}
    </Section>
  );
}
`;

const kebab = (pascal) => pascal.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

const detail = `import { DetailView, type DetailViewProps } from '../components/detail-view/detail-view';
import { Section, type SectionProps } from './section';

export interface DetailSectionProps extends DetailViewProps, Omit<SectionProps, 'children'> {}

export function DetailSection({ title, description, actions, className, ...detail }: DetailSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <DetailView {...detail} />
    </Section>
  );
}
`;

const stats = `import { StatGrid, type StatGridProps } from '../components/stat-grid/stat-grid';
import { Section, type SectionProps } from './section';

export interface StatsSectionProps extends StatGridProps, Omit<SectionProps, 'children'> {}

export function StatsSection({ title, description, actions, className, ...stats }: StatsSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <StatGrid {...stats} />
    </Section>
  );
}
`;

const chart = `import { BarChart, type BarChartProps } from '../components/bar-chart/bar-chart';
import { Section, type SectionProps } from './section';

export interface ChartSectionProps extends BarChartProps, Omit<SectionProps, 'children'> {}

export function ChartSection({ title, description, actions, className, ...chart }: ChartSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <BarChart {...chart} />
    </Section>
  );
}
`;

const paragraphs = `/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
const paragraphsOf = (text: string): string[] => text.split(/\\n\\s*\\n/).map((p) => p.trim()).filter(Boolean);
`;

const hero = `import type { ReactNode } from 'react';

export interface HeroSectionProps {
  title?: ReactNode;
  content?: string;
  actions?: ReactNode;
}

${paragraphs}
export function HeroSection({ title, content = '', actions }: HeroSectionProps) {
  return (
    <section className="hero rounded-box bg-base-200 py-12">
      <div className="hero-content text-center">
        <div className="max-w-xl">
          {title ? <h1 className="text-4xl font-bold">{title}</h1> : null}
          {paragraphsOf(content).map((paragraph) => (
            <p key={paragraph} className="py-3 text-base-content/80">
              {paragraph}
            </p>
          ))}
          {actions ? <div className="flex flex-wrap justify-center gap-2 pt-3">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}
`;

const content = `import { Section, type SectionProps } from './section';

export interface ContentSectionProps extends Omit<SectionProps, 'children'> {
  content?: string;
}

${paragraphs}
export function ContentSection({ content = '', ...section }: ContentSectionProps) {
  // Without a heading to sit beside, the actions follow the text they answer.
  const below = section.title || section.description ? null : section.actions;
  return (
    <Section {...section} actions={below ? undefined : section.actions}>
      <div className="flex max-w-prose flex-col gap-3">
        {paragraphsOf(content).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      {below ? <div className="flex flex-wrap gap-2">{below}</div> : null}
    </Section>
  );
}
`;

const tabs = `import { Tabs, type TabsProps } from '../components/tabs/tabs';
import { Section, type SectionProps } from './section';

export interface TabsSectionProps extends TabsProps, Omit<SectionProps, 'children'> {}

/** The active tab is controlled by the page: keep it in a search param so it is shareable. */
export function TabsSection({ title, description, actions, className, ...tabs }: TabsSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <Tabs label={typeof title === 'string' ? title : undefined} {...tabs} />
    </Section>
  );
}
`;

export function sectionFiles() {
  const dir = 'src/common/sections';
  return [
    seed(`${dir}/section.tsx`, shell),
    seed(`${dir}/form-section.tsx`, form),
    seed(`${dir}/table-section.tsx`, collection('TableSection', 'DataTable', 'DataTableProps', '', { table: true })),
    seed(`${dir}/list-section.tsx`, collection('ListSection', 'ItemList', 'ItemListProps')),
    seed(`${dir}/cards-section.tsx`, collection('CardsSection', 'CardGrid', 'CardGridProps')),
    seed(`${dir}/detail-section.tsx`, detail),
    seed(`${dir}/stats-section.tsx`, stats),
    seed(`${dir}/chart-section.tsx`, chart),
    seed(`${dir}/hero-section.tsx`, hero),
    seed(`${dir}/content-section.tsx`, content),
    seed(`${dir}/tabs-section.tsx`, tabs)
  ];
}
