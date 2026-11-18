import type { ReactNode } from 'react';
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
    <p id={`${id}-error`} className="label text-error">
      {error}
    </p>
  ) : help ? (
    <p id={`${id}-help`} className="label">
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
