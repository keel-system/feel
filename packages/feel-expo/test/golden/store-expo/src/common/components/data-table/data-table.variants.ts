import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of data-table: Collection in columns (section table), on a phone a list of cards: the first column is the title, the rest label / value pairs. Sort bar, row actions, rowLink and selection.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const dataTableVariants = cva('gap-3', {
  variants: {
    size: {
      sm: 'gap-2',
      md: 'gap-3',
    },
  },
  defaultVariants: { size: 'md' },
});

export const dataTableItemVariants = cva('gap-2 rounded-box border border-base-300 bg-base-100', {
  variants: {
    size: {
      sm: 'p-3',
      md: 'p-4',
    },
  },
  defaultVariants: { size: 'md' },
});

export type DataTableVariants = VariantProps<typeof dataTableVariants> &
  VariantProps<typeof dataTableItemVariants>;
