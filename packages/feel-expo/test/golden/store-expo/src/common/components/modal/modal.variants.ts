import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Variants of modal: Dialog over the screen: centered, a bottom sheet or a side panel (modals of a page, kind modal / sheet / drawer).
 * A new case is a new variant (a new key below), never a new component. Classes are literal Tailwind classes with
 * the names of the theme (src/theme/tokens.ts): never build them (`bg-${tone}`), Tailwind would not see them.
 * Text is styled on the <Text>, never inherited from a <View>: that is why a component has several parts.
 */
export const modalVariants = cva('gap-4 bg-base-100 p-5', {
  variants: {
    position: {
      center: 'max-h-[85%] w-full max-w-lg rounded-box',
      bottom: 'max-h-[90%] rounded-t-box pb-10',
      end: 'h-full w-4/5 max-w-sm pt-14',
    },
  },
  defaultVariants: { position: 'center' },
});

export const modalOverlayVariants = cva('flex-1 bg-neutral/50', {
  variants: {
    position: {
      center: 'items-center justify-center p-4',
      bottom: 'justify-end',
      end: 'flex-row justify-end',
    },
  },
  defaultVariants: { position: 'center' },
});

export type ModalVariants = VariantProps<typeof modalVariants> &
  VariantProps<typeof modalOverlayVariants>;
