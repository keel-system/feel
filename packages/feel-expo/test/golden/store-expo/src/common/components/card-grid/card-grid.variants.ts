import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of card-grid: Collection in cards (section cards): one or two per row.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const cardGridVariants = cva('flex-row flex-wrap justify-between gap-y-4', {
  variants: {
    columns: {
      one: '',
      two: '',
    },
  },
  defaultVariants: { columns: 'one' },
});

export const cardGridItemVariants = cva('', {
  variants: {
    columns: {
      one: 'w-full',
      two: 'w-[48%]',
    },
  },
  defaultVariants: { columns: 'one' },
});

export type CardGridVariants = VariantProps<typeof cardGridVariants> &
  VariantProps<typeof cardGridItemVariants>;
