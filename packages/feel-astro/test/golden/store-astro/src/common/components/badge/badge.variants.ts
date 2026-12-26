import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of badge: Short status or category label (format: badge).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const badgeVariants = cva('badge', {
  variants: {
    tone: {
      neutral: 'badge-neutral',
      primary: 'badge-primary',
      secondary: 'badge-secondary',
      accent: 'badge-accent',
      info: 'badge-info',
      success: 'badge-success',
      warning: 'badge-warning',
      error: 'badge-error',
      ghost: 'badge-ghost',
    },
    appearance: {
      solid: '',
      outline: 'badge-outline',
      soft: 'badge-soft',
      dash: 'badge-dash',
    },
    size: {
      xs: 'badge-xs',
      sm: 'badge-sm',
      md: 'badge-md',
      lg: 'badge-lg',
      xl: 'badge-xl',
    },
  },
  defaultVariants: {
    tone: 'neutral',
    appearance: 'soft',
    size: 'md',
  },
});

export type BadgeVariants = VariantProps<typeof badgeVariants>;
