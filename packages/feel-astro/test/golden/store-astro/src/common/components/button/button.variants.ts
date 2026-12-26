import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of button: Every clickable action: submit, navigate (with Link and buttonVariants), operation, open.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const buttonVariants = cva('btn', {
  variants: {
    variant: {
      default: '',
      neutral: 'btn-neutral',
      primary: 'btn-primary',
      secondary: 'btn-secondary',
      accent: 'btn-accent',
      info: 'btn-info',
      success: 'btn-success',
      warning: 'btn-warning',
      error: 'btn-error',
      ghost: 'btn-ghost',
      link: 'btn-link',
    },
    appearance: {
      solid: '',
      outline: 'btn-outline',
      soft: 'btn-soft',
      dash: 'btn-dash',
    },
    size: {
      xs: 'btn-xs',
      sm: 'btn-sm',
      md: 'btn-md',
      lg: 'btn-lg',
      xl: 'btn-xl',
    },
    shape: {
      default: '',
      square: 'btn-square',
      circle: 'btn-circle',
      wide: 'btn-wide',
      block: 'btn-block',
    },
  },
  defaultVariants: {
    variant: 'default',
    appearance: 'solid',
    size: 'md',
    shape: 'default',
  },
});

export type ButtonVariants = VariantProps<typeof buttonVariants>;
