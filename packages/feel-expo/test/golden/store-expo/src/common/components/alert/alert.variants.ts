import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of alert: Inline message: form errors (on.error.alert), warnings, information, toasts.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const alertVariants = cva('flex-row items-start gap-3 rounded-box border p-4', {
  variants: {
    tone: {
      default: '',
      info: '',
      success: '',
      warning: '',
      error: '',
    },
    appearance: {
      solid: '',
      outline: '',
      soft: '',
      dash: 'border-dashed',
    },
  },
  compoundVariants: [
    { tone: 'default', appearance: 'solid', class: 'bg-base-200 border-base-300' },
    { tone: 'default', appearance: 'outline', class: 'bg-transparent border-base-content/20' },
    { tone: 'default', appearance: 'soft', class: 'bg-base-200 border-transparent' },
    { tone: 'default', appearance: 'dash', class: 'bg-transparent border-base-content/20' },
    { tone: 'info', appearance: 'solid', class: 'bg-info border-info' },
    { tone: 'info', appearance: 'outline', class: 'bg-transparent border-info' },
    { tone: 'info', appearance: 'soft', class: 'bg-info/10 border-transparent' },
    { tone: 'info', appearance: 'dash', class: 'bg-transparent border-info' },
    { tone: 'success', appearance: 'solid', class: 'bg-success border-success' },
    { tone: 'success', appearance: 'outline', class: 'bg-transparent border-success' },
    { tone: 'success', appearance: 'soft', class: 'bg-success/10 border-transparent' },
    { tone: 'success', appearance: 'dash', class: 'bg-transparent border-success' },
    { tone: 'warning', appearance: 'solid', class: 'bg-warning border-warning' },
    { tone: 'warning', appearance: 'outline', class: 'bg-transparent border-warning' },
    { tone: 'warning', appearance: 'soft', class: 'bg-warning/10 border-transparent' },
    { tone: 'warning', appearance: 'dash', class: 'bg-transparent border-warning' },
    { tone: 'error', appearance: 'solid', class: 'bg-error border-error' },
    { tone: 'error', appearance: 'outline', class: 'bg-transparent border-error' },
    { tone: 'error', appearance: 'soft', class: 'bg-error/10 border-transparent' },
    { tone: 'error', appearance: 'dash', class: 'bg-transparent border-error' },
  ],
  defaultVariants: { tone: 'default', appearance: 'soft' },
});

export const alertTextVariants = cva('text-base', {
  variants: {
    tone: {
      default: '',
      info: '',
      success: '',
      warning: '',
      error: '',
    },
    appearance: {
      solid: '',
      outline: '',
      soft: '',
      dash: '',
    },
  },
  compoundVariants: [
    { tone: 'default', appearance: 'solid', class: 'text-base-content' },
    { tone: 'default', appearance: 'outline', class: 'text-base-content' },
    { tone: 'default', appearance: 'soft', class: 'text-base-content' },
    { tone: 'default', appearance: 'dash', class: 'text-base-content' },
    { tone: 'info', appearance: 'solid', class: 'text-info-content' },
    { tone: 'info', appearance: 'outline', class: 'text-info' },
    { tone: 'info', appearance: 'soft', class: 'text-info' },
    { tone: 'info', appearance: 'dash', class: 'text-info' },
    { tone: 'success', appearance: 'solid', class: 'text-success-content' },
    { tone: 'success', appearance: 'outline', class: 'text-success' },
    { tone: 'success', appearance: 'soft', class: 'text-success' },
    { tone: 'success', appearance: 'dash', class: 'text-success' },
    { tone: 'warning', appearance: 'solid', class: 'text-warning-content' },
    { tone: 'warning', appearance: 'outline', class: 'text-warning' },
    { tone: 'warning', appearance: 'soft', class: 'text-warning' },
    { tone: 'warning', appearance: 'dash', class: 'text-warning' },
    { tone: 'error', appearance: 'solid', class: 'text-error-content' },
    { tone: 'error', appearance: 'outline', class: 'text-error' },
    { tone: 'error', appearance: 'soft', class: 'text-error' },
    { tone: 'error', appearance: 'dash', class: 'text-error' },
  ],
  defaultVariants: { tone: 'default', appearance: 'soft' },
});

export type AlertVariants = VariantProps<typeof alertVariants> &
  VariantProps<typeof alertTextVariants>;
