import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of search-box: Search box above a collection (section search): sends what is typed on submit or, live, when typing pauses.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const searchBoxVariants = cva('rounded-field border border-base-300 bg-base-100 px-3 text-base-content', {
  variants: {
    size: {
      sm: 'h-9 text-sm',
      md: 'h-11 text-base',
      lg: 'h-12 text-lg',
    },
  },
  defaultVariants: { size: 'md' },
});

export type SearchBoxVariants = VariantProps<typeof searchBoxVariants>;
