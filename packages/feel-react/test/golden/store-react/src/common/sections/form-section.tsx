import { useId, type ReactNode } from 'react';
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
          const id = `${formId}-${field.name}`;
          const message = (get(errors, field.name) as { message?: string } | undefined)?.message;
          const invalid = message !== undefined;
          const described = message ? `${id}-error` : field.help ? `${id}-help` : undefined;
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
