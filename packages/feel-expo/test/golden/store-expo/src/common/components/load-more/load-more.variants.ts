import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of load-more: End of an endless collection (pagination: infinite): a button that loads the next page.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const loadMoreVariants = cva('items-center py-2', {
  variants: {
    size: {
      sm: '',
      md: 'py-4',
    },
  },
  defaultVariants: { size: 'sm' },
});

export type LoadMoreVariants = VariantProps<typeof loadMoreVariants>;
