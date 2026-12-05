import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of empty-state: Empty collection (empty: of table, list and cards).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const emptyStateVariants = cva('items-center gap-3 rounded-box border border-dashed border-base-300', {
  variants: {
    size: {
      sm: 'p-4',
      md: 'p-8',
    },
  },
  defaultVariants: { size: 'md' },
});

export const emptyStateTextVariants = cva('text-center text-base-content/70', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
    },
  },
  defaultVariants: { size: 'md' },
});

export type EmptyStateVariants = VariantProps<typeof emptyStateVariants> &
  VariantProps<typeof emptyStateTextVariants>;
