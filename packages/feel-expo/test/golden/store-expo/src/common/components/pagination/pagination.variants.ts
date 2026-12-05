import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of pagination: Previous / next page of a collection (pagination: pages).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const paginationVariants = cva('flex-row items-center justify-between gap-2', {
  variants: {
    size: {
      sm: '',
      md: 'py-1',
    },
  },
  defaultVariants: { size: 'sm' },
});

export type PaginationVariants = VariantProps<typeof paginationVariants>;
