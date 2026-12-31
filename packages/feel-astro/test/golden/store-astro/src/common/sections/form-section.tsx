import { useId, type ReactNode } from 'react';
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
  const id = `${formId}-${name}`;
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
  const described = message ? `${id}-error` : field.help ? `${id}-help` : undefined;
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
          <Input {...state} {...required} {...form.register(`${name}.from`)} type="date" />
          <Input {...state} {...required} {...form.register(`${name}.to`)} id={`${id}-to`} type="date" aria-label={`${field.label} ${messages.until}`} />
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
    <FormField id={`${formId}-${name}`} label={field.label} help={field.help} error={errorOf(errors, name)} required={field.required} group>
      {rows.map((row, index) => (
        <fieldset key={row.id} aria-label={`${field.label} ${index + 1}`} className="flex flex-wrap items-end gap-3 rounded-box border border-base-300 p-3">
          {(field.fields ?? []).map((child) => (
            <FieldControl key={child.name} form={form} field={child} name={`${name}.${index}.${child.name}`} formId={formId} />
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
