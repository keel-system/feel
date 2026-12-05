import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of tabs: Tabs that switch panels (section tabs).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const tabsVariants = cva('flex-row', {
  variants: {
    appearance: {
      border: 'border-b border-base-300',
      box: 'gap-1 rounded-box bg-base-200 p-1',
    },
    size: {
      sm: '',
      md: '',
    },
  },
  defaultVariants: { appearance: 'border', size: 'md' },
});

export const tabsTabVariants = cva('flex-1 items-center justify-center', {
  variants: {
    appearance: {
      border: 'border-b-2',
      box: 'rounded-field',
    },
    size: {
      sm: 'h-9 px-2',
      md: 'h-11 px-3',
    },
    active: {
      true: '',
      false: '',
    },
  },
  compoundVariants: [
    { appearance: 'border', active: true, class: 'border-primary' },
    { appearance: 'border', active: false, class: 'border-transparent' },
    { appearance: 'box', active: true, class: 'bg-base-100' },
  ],
  defaultVariants: { appearance: 'border', size: 'md', active: false },
});

export const tabsTextVariants = cva('', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
    },
    active: {
      true: 'font-semibold text-base-content',
      false: 'text-base-content/60',
    },
  },
  defaultVariants: { size: 'md', active: false },
});

export type TabsVariants = VariantProps<typeof tabsVariants> &
  VariantProps<typeof tabsTabVariants> &
  VariantProps<typeof tabsTextVariants>;
