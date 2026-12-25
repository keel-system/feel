import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of tabs: Tabs that switch panels (section tabs).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const tabsVariants = cva('tabs', {
  variants: {
    appearance: {
      border: 'tabs-border',
      box: 'tabs-box',
      lift: 'tabs-lift',
    },
    size: {
      xs: 'tabs-xs',
      sm: 'tabs-sm',
      md: 'tabs-md',
      lg: 'tabs-lg',
      xl: 'tabs-xl',
    },
  },
  defaultVariants: {
    appearance: 'border',
    size: 'md',
  },
});

export type TabsVariants = VariantProps<typeof tabsVariants>;
