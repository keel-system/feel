import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of loading: Busy indicator (section loading: spinner).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const loadingVariants = cva('loading', {
  variants: {
    kind: {
      spinner: 'loading-spinner',
      dots: 'loading-dots',
      ring: 'loading-ring',
      bars: 'loading-bars',
    },
    size: {
      xs: 'loading-xs',
      sm: 'loading-sm',
      md: 'loading-md',
      lg: 'loading-lg',
      xl: 'loading-xl',
    },
  },
  defaultVariants: {
    kind: 'spinner',
    size: 'md',
  },
});

export type LoadingVariants = VariantProps<typeof loadingVariants>;
