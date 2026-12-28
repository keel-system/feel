import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of modal: Dialog over the page (modals: of a page, kind: open).
 * A new case is a new variant (a new key below), never a new component. Classes are literal
 * @feel-system/ui classes: never build them (`btn-${tone}`), Tailwind would not see them.
 */
export const modalVariants = cva('modal', {
  variants: {
    position: {
      middle: 'modal-middle',
      top: 'modal-top',
      bottom: 'modal-bottom justify-items-center',
      responsive: 'modal-bottom justify-items-center sm:modal-middle',
    },
  },
  defaultVariants: {
    position: 'responsive',
  },
});

export type ModalVariants = VariantProps<typeof modalVariants>;
