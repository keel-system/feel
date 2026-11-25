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
import { get, useFormState, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form';
import { Alert } from '../components/alert/alert';
import { Checkbox, FileInput, Input, RadioGroup, Range, Rating, Select, Textarea, Toggle } from '../components/form-controls/form-controls';
import { FormField } from '../components/form-field/form-field';
import { Section, type SectionProps } from './section';
import type { FieldConfig } from './section-types';

export interface FormSectionProps<Values extends FieldValues, Output = Values> extends Omit<SectionProps, 'children' | 'actions'> {
  form: UseFormReturn<Values, unknown, Output>;
  fields: readonly FieldConfig<Path<Values>>[];
  onSubmit: (values: Output) => unknown;
  /** Buttons of the form (submit, cancel…), below the fields. */
  actions?: ReactNode;
  /** Error of the last submit (on.error.alert). */
  error?: ReactNode;
}

/** HTML input type of a field; datetime is datetime-local. */
const inputType = (field: FieldConfig) => (field.type === 'datetime' ? 'datetime-local' : (field.type ?? 'text'));

export function FormSection<Values extends FieldValues, Output = Values>({
  form,
  fields,
  onSubmit,
  actions,
  error,
  ...section
}: FormSectionProps<Values, Output>) {
  const formId = useId();
  const { errors } = useFormState({ control: form.control });
  return (
    <Section {...section}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex max-w-2xl flex-col gap-2">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {fields.map((field) => {
          const registered = form.register(field.name);
          if (field.widget === 'hidden') return <input key={field.name} type="hidden" {...registered} />;
          const id = \`\${formId}-\${field.name}\`;
          const message = (get(errors, field.name) as { message?: string } | undefined)?.message;
          const invalid = message !== undefined;
          const described = message ? \`\${id}-error\` : field.help ? \`\${id}-help\` : undefined;
          // disabled/readOnly as attributes, not through register: the value is still sent.
          const common = { id, invalid, 'aria-describedby': described, ...registered, disabled: field.disabled, readOnly: field.readOnly };
          const group = field.widget === 'radio' || field.widget === 'rating';
          let control: ReactNode;
          switch (field.widget) {
            case 'textarea':
              control = <Textarea {...common} placeholder={field.placeholder} />;
              break;
            case 'select':
              control = <Select {...common} options={field.options ?? []} placeholder={field.placeholder ?? ''} />;
              break;
            case 'checkbox':
              control = <Checkbox {...common} />;
              break;
            case 'toggle':
              control = <Toggle {...common} />;
              break;
            case 'radio':
              control = <RadioGroup {...registered} invalid={invalid} options={field.options ?? []} />;
              break;
            case 'rating':
              control = <Rating {...registered} label={field.label} />;
              break;
            case 'range':
              control = <Range {...common} />;
              break;
            case 'file':
              control = <FileInput {...common} />;
              break;
            case 'text':
              control = <Input {...common} readOnly />;
              break;
            default:
              control = <Input {...common} type={inputType(field)} placeholder={field.placeholder} />;
          }
          return (
            <FormField key={field.name} id={id} label={field.label} help={field.help} error={message} required={field.required} group={group}>
              {control}
            </FormField>
          );
        })}
        {actions ? <div className="flex flex-wrap justify-end gap-2 pt-2">{actions}</div> : null}
      </form>
    </Section>
  );
}
`;

const collection = (name, component, propsName, extra = '') => `import type { ReactNode } from 'react';
import { ${component}, type ${propsName} } from '../components/${kebab(component)}/${kebab(component)}';
import { Pagination, type PaginationProps } from '../components/pagination/pagination';
import { Section, type SectionProps } from './section';

export interface ${name}Props<Row extends object> extends ${propsName}<Row>, Omit<SectionProps, 'children'> {
  /** Filters of the design, above the collection (they live in the URL search params). */
  filters?: ReactNode;
  pagination?: PaginationProps | null;
}

${extra}export function ${name}<Row extends object>({ title, description, actions, className, filters, pagination, ...collection }: ${name}Props<Row>) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      {filters ? <div className="flex flex-wrap items-end gap-3">{filters}</div> : null}
      <${component} {...collection} />
      {pagination ? (
        <div className="flex justify-end">
          <Pagination {...pagination} />
        </div>
      ) : null}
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
  return (
    <Section {...section}>
      <div className="flex max-w-prose flex-col gap-3">
        {paragraphsOf(content).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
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
    seed(`${dir}/table-section.tsx`, collection('TableSection', 'DataTable', 'DataTableProps')),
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
