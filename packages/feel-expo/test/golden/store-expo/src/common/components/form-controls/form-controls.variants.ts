import { cva } from 'class-variance-authority';

/**
 * Variants of form-controls: Input, Textarea, Select, MultiSelect, Combobox, Checkbox, Toggle, RadioGroup, Rating and Range (field widgets). Select and its kin open a bottom sheet of options.
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const inputVariants = cva('rounded-field border bg-base-100 px-3 text-base-content', {
  variants: {
    size: {
      sm: 'h-9 text-sm',
      md: 'h-11 text-base',
      lg: 'h-12 text-lg',
    },
    invalid: {
      true: 'border-error',
      false: 'border-base-300',
    },
  },
  defaultVariants: { size: 'md', invalid: false },
});

export const textareaVariants = cva('min-h-24 rounded-field border bg-base-100 px-3 py-2 text-base-content', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-lg',
    },
    invalid: {
      true: 'border-error',
      false: 'border-base-300',
    },
  },
  defaultVariants: { size: 'md', invalid: false },
});

export const selectVariants = cva('flex-row items-center justify-between gap-2 rounded-field border bg-base-100 px-3', {
  variants: {
    size: {
      sm: 'min-h-9',
      md: 'min-h-11',
      lg: 'min-h-12',
    },
    invalid: {
      true: 'border-error',
      false: 'border-base-300',
    },
  },
  defaultVariants: { size: 'md', invalid: false },
});

export const checkboxVariants = cva('items-center justify-center rounded-selector border-2', {
  variants: {
    size: {
      sm: 'size-5',
      md: 'size-6',
      lg: 'size-7',
    },
    checked: {
      true: 'bg-primary',
      false: 'bg-base-100',
    },
    invalid: {
      true: '',
      false: '',
    },
  },
  compoundVariants: [
    { invalid: true, class: 'border-error' },
    { invalid: false, checked: true, class: 'border-primary' },
    { invalid: false, checked: false, class: 'border-base-300' },
  ],
  defaultVariants: { size: 'md', invalid: false, checked: false },
});

export const radioVariants = cva('items-center justify-center rounded-full border-2 bg-base-100', {
  variants: {
    size: {
      sm: 'size-5',
      md: 'size-6',
      lg: 'size-7',
    },
    checked: {
      true: '',
      false: '',
    },
    invalid: {
      true: '',
      false: '',
    },
  },
  compoundVariants: [
    { invalid: true, class: 'border-error' },
    { invalid: false, checked: true, class: 'border-primary' },
    { invalid: false, checked: false, class: 'border-base-300' },
  ],
  defaultVariants: { size: 'md', invalid: false, checked: false },
});

export const toggleVariants = cva('justify-center rounded-full border-2 px-0.5', {
  variants: {
    size: {
      sm: 'h-6 w-10',
      md: 'h-7 w-12',
      lg: 'h-8 w-14',
    },
    checked: {
      true: 'items-end bg-primary',
      false: 'items-start bg-base-300',
    },
    invalid: {
      true: '',
      false: '',
    },
  },
  compoundVariants: [
    { invalid: true, class: 'border-error' },
    { invalid: false, checked: true, class: 'border-primary' },
    { invalid: false, checked: false, class: 'border-base-300' },
  ],
  defaultVariants: { size: 'md', invalid: false, checked: false },
});
