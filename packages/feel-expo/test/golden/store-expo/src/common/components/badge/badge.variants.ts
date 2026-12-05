import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of badge: Short status or category label (format: badge).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const badgeVariants = cva('flex-row items-center self-start rounded-selector border', {
  variants: {
    tone: {
      neutral: '',
      primary: '',
      secondary: '',
      accent: '',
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
    size: {
      xs: 'px-1',
      sm: 'px-1.5',
      md: 'px-2 py-0.5',
      lg: 'px-3 py-1',
    },
  },
  compoundVariants: [
    { tone: 'neutral', appearance: 'solid', class: 'bg-neutral border-neutral' },
    { tone: 'neutral', appearance: 'outline', class: 'bg-transparent border-neutral' },
    { tone: 'neutral', appearance: 'soft', class: 'bg-neutral/10 border-transparent' },
    { tone: 'neutral', appearance: 'dash', class: 'bg-transparent border-neutral' },
    { tone: 'primary', appearance: 'solid', class: 'bg-primary border-primary' },
    { tone: 'primary', appearance: 'outline', class: 'bg-transparent border-primary' },
    { tone: 'primary', appearance: 'soft', class: 'bg-primary/10 border-transparent' },
    { tone: 'primary', appearance: 'dash', class: 'bg-transparent border-primary' },
    { tone: 'secondary', appearance: 'solid', class: 'bg-secondary border-secondary' },
    { tone: 'secondary', appearance: 'outline', class: 'bg-transparent border-secondary' },
    { tone: 'secondary', appearance: 'soft', class: 'bg-secondary/10 border-transparent' },
    { tone: 'secondary', appearance: 'dash', class: 'bg-transparent border-secondary' },
    { tone: 'accent', appearance: 'solid', class: 'bg-accent border-accent' },
    { tone: 'accent', appearance: 'outline', class: 'bg-transparent border-accent' },
    { tone: 'accent', appearance: 'soft', class: 'bg-accent/10 border-transparent' },
    { tone: 'accent', appearance: 'dash', class: 'bg-transparent border-accent' },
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
  defaultVariants: { tone: 'neutral', appearance: 'soft', size: 'md' },
});

export const badgeTextVariants = cva('font-medium', {
  variants: {
    tone: {
      neutral: '',
      primary: '',
      secondary: '',
      accent: '',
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
    size: {
      xs: 'text-xs',
      sm: 'text-xs',
      md: 'text-sm',
      lg: 'text-base',
    },
  },
  compoundVariants: [
    { tone: 'neutral', appearance: 'solid', class: 'text-neutral-content' },
    { tone: 'neutral', appearance: 'outline', class: 'text-neutral' },
    { tone: 'neutral', appearance: 'soft', class: 'text-neutral' },
    { tone: 'neutral', appearance: 'dash', class: 'text-neutral' },
    { tone: 'primary', appearance: 'solid', class: 'text-primary-content' },
    { tone: 'primary', appearance: 'outline', class: 'text-primary' },
    { tone: 'primary', appearance: 'soft', class: 'text-primary' },
    { tone: 'primary', appearance: 'dash', class: 'text-primary' },
    { tone: 'secondary', appearance: 'solid', class: 'text-secondary-content' },
    { tone: 'secondary', appearance: 'outline', class: 'text-secondary' },
    { tone: 'secondary', appearance: 'soft', class: 'text-secondary' },
    { tone: 'secondary', appearance: 'dash', class: 'text-secondary' },
    { tone: 'accent', appearance: 'solid', class: 'text-accent-content' },
    { tone: 'accent', appearance: 'outline', class: 'text-accent' },
    { tone: 'accent', appearance: 'soft', class: 'text-accent' },
    { tone: 'accent', appearance: 'dash', class: 'text-accent' },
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
  defaultVariants: { tone: 'neutral', appearance: 'soft', size: 'md' },
});

export type BadgeVariants = VariantProps<typeof badgeVariants> &
  VariantProps<typeof badgeTextVariants>;
