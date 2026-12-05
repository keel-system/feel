import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of card: Surface that groups content: a card of a collection, a panel of a screen.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const cardVariants = cva('overflow-hidden rounded-box bg-base-100', {
  variants: {
    appearance: {
      plain: 'shadow-sm',
      border: 'border border-base-300',
      dash: 'border border-dashed border-base-300',
    },
    layout: {
      stacked: '',
      side: 'flex-row',
    },
  },
  defaultVariants: { appearance: 'plain', layout: 'stacked' },
});

export const cardBodyVariants = cva('flex-1', {
  variants: {
    size: {
      sm: 'gap-2 p-3',
      md: 'gap-3 p-4',
      lg: 'gap-4 p-6',
    },
  },
  defaultVariants: { size: 'md' },
});

export type CardVariants = VariantProps<typeof cardVariants> &
  VariantProps<typeof cardBodyVariants>;
