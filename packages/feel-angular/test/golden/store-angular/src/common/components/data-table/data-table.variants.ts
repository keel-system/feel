import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of data-table: Collection in columns (section table) with sortable headers, row actions and a link per row (rowLink).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const dataTableVariants = cva('table', {
  variants: {
    size: {
      xs: 'table-xs',
      sm: 'table-sm',
      md: 'table-md',
      lg: 'table-lg',
      xl: 'table-xl',
    },
    zebra: {
      true: 'table-zebra',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    zebra: false,
  },
});

export type DataTableVariants = VariantProps<typeof dataTableVariants>;
