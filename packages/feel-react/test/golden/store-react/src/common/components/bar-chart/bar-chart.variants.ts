import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of bar-chart: Bars of label / value pairs in plain SVG (section chart). Replace it with a chart library if the design needs more.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const barChartVariants = cva('w-full', {
  variants: {
    tone: {
      primary: 'fill-primary',
      secondary: 'fill-secondary',
      accent: 'fill-accent',
      neutral: 'fill-neutral',
    },
  },
  defaultVariants: {
    tone: 'primary',
  },
});

export type BarChartVariants = VariantProps<typeof barChartVariants>;
