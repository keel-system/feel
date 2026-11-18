import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of alert: Inline message: form errors (on.error.alert), warnings, information.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const alertVariants = cva('alert', {
  variants: {
    tone: {
      default: '',
      info: 'alert-info',
      success: 'alert-success',
      warning: 'alert-warning',
      error: 'alert-error',
    },
    appearance: {
      solid: '',
      soft: 'alert-soft',
      outline: 'alert-outline',
      dash: 'alert-dash',
    },
  },
  defaultVariants: {
    tone: 'default',
    appearance: 'soft',
  },
});

export type AlertVariants = VariantProps<typeof alertVariants>;
