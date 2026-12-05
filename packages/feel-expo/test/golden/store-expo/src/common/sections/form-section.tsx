import type { ReactNode } from 'react';
import { get, useController, useFieldArray, useFormState, type FieldValues, type UseFormReturn } from 'react-hook-form';
import { View, type TextInputProps } from 'react-native';
import { Alert } from '../components/alert/alert';
import { Button } from '../components/button/button';
import { FileUpload } from '../components/file-upload/file-upload';
import { Checkbox, Combobox, Input, MultiSelect, RadioGroup, Range, Rating, Select, Textarea, Toggle } from '../components/form-controls/form-controls';
import { FormField } from '../components/form-field/form-field';
import { messages } from '../messages';
import { Section, type SectionProps } from './section';
import type { FieldConfig, InputType } from './section-types';

export interface FormSectionProps<Values extends FieldValues, Output = Values> extends Omit<SectionProps, 'children' | 'actions'> {
  form: UseFormReturn<Values, unknown, Output>;
  fields: readonly FieldConfig[];
  onSubmit: (values: Output) => unknown;
  /**
   * Buttons of the form, below the fields. A phone has no form element: the submit button calls the `submit` it is
   * given — actions={(submit) => <Button variant="primary" onPress={submit}>Save</Button>}.
   */
  actions?: ReactNode | ((submit: () => void) => ReactNode);
  /** Error of the last submit (on.error.alert). */
  error?: ReactNode;
  /** Above the fields: the steps of a multi-step form. */
  header?: ReactNode;
}

/** The keyboard, autofill and masking of each input type of the design. */
const KEYBOARD: Record<InputType, Partial<TextInputProps>> = {
  text: {},
  search: { inputMode: 'search' },
  email: { inputMode: 'email', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email' },
  password: { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false, autoComplete: 'password' },
  number: { inputMode: 'decimal' },
  tel: { inputMode: 'tel', autoComplete: 'tel' },
  url: { inputMode: 'url', autoCapitalize: 'none', autoCorrect: false },
  date: { inputMode: 'numeric', placeholder: 'YYYY-MM-DD' },
  datetime: { placeholder: 'YYYY-MM-DD HH:MM' },
  time: { inputMode: 'numeric', placeholder: 'HH:MM' },
  color: { autoCapitalize: 'none', placeholder: '#RRGGBB' },
};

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
  // The controls work on any field path: the field configs carry the names, the schema checks the values.
  const control = form as unknown as UseFormReturn<FieldValues>;
  const submit = () => void form.handleSubmit(onSubmit)();
  return (
    <Section {...section}>
      <View className="gap-4">
        {header}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {fields.map((field) => (
          <FieldControl key={field.name} form={control} field={field} name={field.name} onSubmitEditing={submit} />
        ))}
        {actions ? <View className="flex-row flex-wrap justify-end gap-2 pt-2">{typeof actions === 'function' ? actions(submit) : actions}</View> : null}
      </View>
    </Section>
  );
}

interface FieldControlProps {
  form: UseFormReturn<FieldValues>;
  field: FieldConfig;
  /** Path of the value: the field name, or <repeater>.<row>.<name> in a row. */
  name: string;
  /** The keyboard's return key on a text field sends the form. */
  onSubmitEditing: () => void;
}

/** One field of the design: its control with label, help and error; a group of fields; or the rows of a repeater. */
function FieldControl(props: FieldControlProps) {
  const { form, field, name } = props;
  if (field.widget === 'group') {
    return (
      <FormField label={field.label} help={field.help} group={field.label}>
        <View className="gap-4 rounded-box border border-base-300 p-3">
          {(field.fields ?? []).map((child) => (
            <FieldControl key={child.name} {...props} field={child} name={child.name} />
          ))}
        </View>
      </FormField>
    );
  }
  if (field.widget === 'repeater') return <RepeaterField {...props} />;
  if (field.widget === 'hidden') return null;
  if (field.widget === 'daterange') return <DateRangeField {...props} />;
  return <SingleField form={form} field={field} name={name} onSubmitEditing={props.onSubmitEditing} />;
}

/** A field that holds one value: the control of its widget, bound to the form. */
function SingleField({ form, field, name, onSubmitEditing }: FieldControlProps) {
  const { field: bound, fieldState } = useController({ control: form.control, name });
  const message = fieldState.error?.message;
  const state = { invalid: message !== undefined, disabled: field.disabled, 'aria-label': field.label };
  const text = String(bound.value ?? '');
  let control: ReactNode;
  switch (field.widget) {
    case 'textarea':
      control = <Textarea {...state} value={text} onChangeText={bound.onChange} onBlur={bound.onBlur} placeholder={field.placeholder} editable={!field.disabled} readOnly={field.readOnly} />;
      break;
    case 'select':
      control = <Select {...state} value={text} onChange={bound.onChange} onBlur={bound.onBlur} options={field.options ?? []} placeholder={field.placeholder} />;
      break;
    case 'multiselect':
      control = <MultiSelect {...state} value={(bound.value as string[] | undefined) ?? []} onChange={bound.onChange} onBlur={bound.onBlur} options={field.options ?? []} placeholder={field.placeholder} />;
      break;
    case 'combobox':
      control = <Combobox {...state} value={text} onChange={bound.onChange} onBlur={bound.onBlur} options={field.options ?? []} onSearch={field.onSearch} placeholder={field.placeholder} />;
      break;
    case 'checkbox':
      control = <Checkbox {...state} value={Boolean(bound.value)} onChange={bound.onChange} onBlur={bound.onBlur} />;
      break;
    case 'toggle':
      control = <Toggle {...state} value={Boolean(bound.value)} onChange={bound.onChange} onBlur={bound.onBlur} />;
      break;
    case 'radio':
      control = <RadioGroup {...state} value={text} onChange={bound.onChange} onBlur={bound.onBlur} options={field.options ?? []} />;
      break;
    case 'rating':
      control = <Rating {...state} value={Number(bound.value ?? 0)} onChange={bound.onChange} onBlur={bound.onBlur} />;
      break;
    case 'range':
      control = <Range {...state} value={Number(bound.value ?? field.min ?? 0)} onChange={bound.onChange} onBlur={bound.onBlur} min={field.min} max={field.max} />;
      break;
    case 'file':
      // The photo library or the files of the phone; with field.upload, uploaded on its own (its reference is the value).
      control = (
        <FileUpload
          {...state}
          value={bound.value}
          onChange={bound.onChange}
          onBlur={bound.onBlur}
          accept={field.accept}
          maxSize={field.maxSize}
          multiple={field.multiple}
          upload={field.upload}
        />
      );
      break;
    case 'text':
      control = <Input {...state} value={text} readOnly />;
      break;
    default:
      control = (
        <Input
          {...state}
          {...KEYBOARD[field.type ?? 'text']}
          value={text}
          onChangeText={bound.onChange}
          onBlur={bound.onBlur}
          placeholder={field.placeholder ?? KEYBOARD[field.type ?? 'text'].placeholder}
          editable={!field.disabled}
          readOnly={field.readOnly}
          returnKeyType="done"
          onSubmitEditing={onSubmitEditing}
        />
      );
  }
  return (
    <FormField label={field.label} help={field.help} error={message} required={field.required}>
      {control}
    </FormField>
  );
}

/** A date range: two date boxes, <name>.from and <name>.to. */
function DateRangeField({ form, field, name }: FieldControlProps) {
  const from = useController({ control: form.control, name: `${name}.from` });
  const to = useController({ control: form.control, name: `${name}.to` });
  const { errors } = useFormState({ control: form.control, name });
  const message = errorOf(errors, name);
  const state = { invalid: message !== undefined, ...KEYBOARD.date, editable: !field.disabled };
  return (
    <FormField label={field.label} help={field.help} error={message} required={field.required}>
      <View className="flex-row items-center gap-2">
        <Input {...state} aria-label={field.label} className="flex-1" value={String(from.field.value ?? '')} onChangeText={from.field.onChange} onBlur={from.field.onBlur} />
        <Input
          {...state}
          aria-label={`${field.label} ${messages.until}`}
          className="flex-1"
          value={String(to.field.value ?? '')}
          onChangeText={to.field.onChange}
          onBlur={to.field.onBlur}
        />
      </View>
    </FormField>
  );
}

/** The rows of a repeater: each one a group named "<label> <n>" with its fields and a remove button. */
function RepeaterField(props: FieldControlProps) {
  const { form, field, name } = props;
  const { fields: rows, append, remove } = useFieldArray({ control: form.control, name });
  const { errors } = useFormState({ control: form.control, name });
  const full = field.max !== undefined && rows.length >= field.max;
  return (
    <FormField label={field.label} help={field.help} error={errorOf(errors, name)} required={field.required} group={field.label}>
      {rows.map((row, index) => (
        <View key={row.id} role="group" aria-label={`${field.label} ${index + 1}`} className="gap-3 rounded-box border border-base-300 p-3">
          {(field.fields ?? []).map((child) => (
            <FieldControl key={child.name} {...props} field={child} name={`${name}.${index}.${child.name}`} />
          ))}
          <Button size="sm" appearance="outline" disabled={field.disabled} onPress={() => remove(index)} className="self-end">
            {messages.remove}
          </Button>
        </View>
      ))}
      <Button size="sm" disabled={full || field.disabled} onPress={() => append({ ...field.row })} className="self-start">
        {messages.add}
      </Button>
    </FormField>
  );
}
