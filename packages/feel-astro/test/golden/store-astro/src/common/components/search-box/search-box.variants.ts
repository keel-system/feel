import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of search-box: Search box above a collection (section search): sends what is typed on Enter or, live, when typing pauses.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const searchBoxVariants = cva('input', {
  variants: {
    size: {
      xs: 'input-xs',
      sm: 'input-sm',
      md: 'input-md',
      lg: 'input-lg',
      xl: 'input-xl',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export type SearchBoxVariants = VariantProps<typeof searchBoxVariants>;
