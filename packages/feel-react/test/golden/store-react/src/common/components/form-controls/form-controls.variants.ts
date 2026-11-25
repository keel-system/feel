import { cva } from 'class-variance-authority';

/**
 * Variants of form-controls: Input, Textarea, Select, MultiSelect, Combobox, Checkbox, Toggle, RadioGroup, Range, Rating and FileInput (field widgets).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const inputVariants = cva('input w-full', {
  variants: {
    size: {
      xs: 'input-xs',
      sm: 'input-sm',
      md: 'input-md',
      lg: 'input-lg',
      xl: 'input-xl',
    },
    invalid: {
      true: 'input-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const textareaVariants = cva('textarea w-full', {
  variants: {
    size: {
      xs: 'textarea-xs',
      sm: 'textarea-sm',
      md: 'textarea-md',
      lg: 'textarea-lg',
      xl: 'textarea-xl',
    },
    invalid: {
      true: 'textarea-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const selectVariants = cva('select w-full', {
  variants: {
    size: {
      xs: 'select-xs',
      sm: 'select-sm',
      md: 'select-md',
      lg: 'select-lg',
      xl: 'select-xl',
    },
    invalid: {
      true: 'select-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const multiSelectVariants = cva('select h-auto w-full py-2', {
  variants: {
    size: {
      xs: 'select-xs',
      sm: 'select-sm',
      md: 'select-md',
      lg: 'select-lg',
      xl: 'select-xl',
    },
    invalid: {
      true: 'select-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const comboboxVariants = cva('input w-full', {
  variants: {
    size: {
      xs: 'input-xs',
      sm: 'input-sm',
      md: 'input-md',
      lg: 'input-lg',
      xl: 'input-xl',
    },
    invalid: {
      true: 'input-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const checkboxVariants = cva('checkbox', {
  variants: {
    size: {
      xs: 'checkbox-xs',
      sm: 'checkbox-sm',
      md: 'checkbox-md',
      lg: 'checkbox-lg',
      xl: 'checkbox-xl',
    },
    invalid: {
      true: 'checkbox-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const toggleVariants = cva('toggle', {
  variants: {
    size: {
      xs: 'toggle-xs',
      sm: 'toggle-sm',
      md: 'toggle-md',
      lg: 'toggle-lg',
      xl: 'toggle-xl',
    },
    invalid: {
      true: 'toggle-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const radioVariants = cva('radio', {
  variants: {
    size: {
      xs: 'radio-xs',
      sm: 'radio-sm',
      md: 'radio-md',
      lg: 'radio-lg',
      xl: 'radio-xl',
    },
    invalid: {
      true: 'radio-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const rangeVariants = cva('range w-full', {
  variants: {
    size: {
      xs: 'range-xs',
      sm: 'range-sm',
      md: 'range-md',
      lg: 'range-lg',
      xl: 'range-xl',
    },
    invalid: {
      true: 'range-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});

export const ratingVariants = cva('rating', {
  variants: {
    size: {
      xs: 'rating-xs',
      sm: 'rating-sm',
      md: 'rating-md',
      lg: 'rating-lg',
      xl: 'rating-xl',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export const fileInputVariants = cva('file-input w-full', {
  variants: {
    size: {
      xs: 'file-input-xs',
      sm: 'file-input-sm',
      md: 'file-input-md',
      lg: 'file-input-lg',
      xl: 'file-input-xl',
    },
    invalid: {
      true: 'file-input-error',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    invalid: false,
  },
});
