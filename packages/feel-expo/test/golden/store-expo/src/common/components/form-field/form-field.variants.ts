import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of form-field: Label, help and validation error around one control.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const formFieldVariants = cva('gap-1.5', {
  variants: {
    layout: {
      stacked: '',
      inline: 'flex-row items-center justify-between gap-3',
    },
  },
  defaultVariants: { layout: 'stacked' },
});

export type FormFieldVariants = VariantProps<typeof formFieldVariants>;
