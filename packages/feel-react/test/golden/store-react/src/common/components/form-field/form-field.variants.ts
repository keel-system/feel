import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of form-field: Label, help and validation error around one control.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const formFieldVariants = cva('fieldset', {
  variants: {
    layout: {
      stacked: '',
      inline: 'flex flex-row items-center gap-3',
    },
  },
  defaultVariants: {
    layout: 'stacked',
  },
});

export type FormFieldVariants = VariantProps<typeof formFieldVariants>;
