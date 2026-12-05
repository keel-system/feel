import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of bulk-bar: Bar of the selected rows of a table (selection): how many, the bulkActions and a way to clear them.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const bulkBarVariants = cva('flex-row flex-wrap items-center gap-3 rounded-box p-3', {
  variants: {
    appearance: {
      soft: 'bg-base-200',
      border: 'border border-base-300',
    },
  },
  defaultVariants: { appearance: 'soft' },
});

export type BulkBarVariants = VariantProps<typeof bulkBarVariants>;
