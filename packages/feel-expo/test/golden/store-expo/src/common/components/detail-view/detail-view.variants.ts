import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of detail-view: One record as label / value pairs (section detail).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const detailViewVariants = cva('flex-row flex-wrap gap-y-4', {
  variants: {
    columns: {
      one: '',
      two: '',
    },
  },
  defaultVariants: { columns: 'one' },
});

export const detailViewItemVariants = cva('gap-0.5', {
  variants: {
    columns: {
      one: 'w-full',
      two: 'w-1/2 pr-3',
    },
  },
  defaultVariants: { columns: 'one' },
});

export type DetailViewVariants = VariantProps<typeof detailViewVariants> &
  VariantProps<typeof detailViewItemVariants>;
