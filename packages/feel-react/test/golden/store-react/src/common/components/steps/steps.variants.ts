import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of steps: Progress of a multi-step form (form steps): the step titles, the reached ones highlighted.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const stepsVariants = cva('steps', {
  variants: {
    direction: {
      horizontal: 'steps-horizontal',
      vertical: 'steps-vertical',
    },
  },
  defaultVariants: {
    direction: 'horizontal',
  },
});

export type StepsVariants = VariantProps<typeof stepsVariants>;
