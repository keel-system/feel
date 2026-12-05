import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of bar-chart: Horizontal bars of label / value pairs (section chart). Replace it with a chart library if the design needs more.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const barChartVariants = cva('h-4 rounded-selector', {
  variants: {
    tone: {
      primary: 'bg-primary',
      secondary: 'bg-secondary',
      accent: 'bg-accent',
      neutral: 'bg-neutral',
    },
  },
  defaultVariants: { tone: 'primary' },
});

export type BarChartVariants = VariantProps<typeof barChartVariants>;
