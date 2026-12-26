import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of column-toggle: Menu to show or hide the toggleable columns of a table; the choice is remembered (ui.store).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const columnToggleVariants = cva('btn', {
  variants: {
    appearance: {
      outline: 'btn-outline',
      ghost: 'btn-ghost',
    },
    size: {
      sm: 'btn-sm',
      md: 'btn-md',
    },
  },
  defaultVariants: {
    appearance: 'ghost',
    size: 'sm',
  },
});

export type ColumnToggleVariants = VariantProps<typeof columnToggleVariants>;
