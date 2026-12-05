import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of steps: Progress of a multi-step form (form steps): the step titles, the reached ones highlighted.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const stepsVariants = cva('gap-2', {
  variants: {
    direction: {
      horizontal: 'flex-row',
      vertical: '',
    },
  },
  defaultVariants: { direction: 'horizontal' },
});

export const stepsStepVariants = cva('flex-1 gap-1', {
  variants: {
    direction: {
      horizontal: '',
      vertical: 'flex-row items-center gap-2',
    },
  },
  defaultVariants: { direction: 'horizontal' },
});

export type StepsVariants = VariantProps<typeof stepsVariants> &
  VariantProps<typeof stepsStepVariants>;
