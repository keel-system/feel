import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of drawer: Panel at a side of the page (modals with kind: drawer): a native dialog, like the modal.
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const drawerVariants = cva('modal', {
  variants: {
    side: {
      end: 'modal-end',
      start: 'modal-start',
    },
  },
  defaultVariants: {
    side: 'end',
  },
});

export type DrawerVariants = VariantProps<typeof drawerVariants>;
