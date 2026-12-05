import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of column-toggle: Sheet to show or hide the toggleable columns of a table.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const columnToggleVariants = cva('gap-3', {
  variants: {
    size: {
      sm: '',
      md: 'gap-4',
    },
  },
  defaultVariants: { size: 'sm' },
});

export type ColumnToggleVariants = VariantProps<typeof columnToggleVariants>;
