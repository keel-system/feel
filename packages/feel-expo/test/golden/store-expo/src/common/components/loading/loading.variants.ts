import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of loading: Busy indicator (section loading: spinner) and Skeleton (loading: skeleton).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const loadingVariants = cva('items-center justify-center', {
  variants: {
    size: {
      sm: 'p-2',
      md: 'p-4',
      lg: 'p-8',
    },
  },
  defaultVariants: { size: 'md' },
});

export type LoadingVariants = VariantProps<typeof loadingVariants>;
