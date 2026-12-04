import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { formFieldVariants, type FormFieldVariants } from './form-field.variants';

export interface FormFieldProps extends FormFieldVariants {
  label: ReactNode;
  help?: ReactNode;
  /** Validation error: shown instead of the help, and announced when it appears. */
  error?: string;
  required?: boolean;
  /** A field made of fields (a group, a repeater): its box is role=group named so. */
  group?: string;
  children: ReactNode;
  className?: string;
}

/** Label, control, and help or error. The control is named by aria-label={label}: a phone has no <label for>. */
export function FormField({ label, help, error, required = false, group, layout, children, className }: FormFieldProps) {
  return (
    <View role={group ? 'group' : undefined} aria-label={group} className={cn(formFieldVariants({ layout }), className)}>
      <Text className="text-sm font-medium text-base-content">
        {label}
        {required ? <Text className="text-error"> *</Text> : null}
      </Text>
      {children}
      {error ? (
        <Text role="alert" className="text-sm text-error">
          {error}
        </Text>
      ) : help ? (
        <Text className="text-sm text-base-content/60">{help}</Text>
      ) : null}
    </View>
  );
}
