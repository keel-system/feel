import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { modalVariants, type ModalVariants } from './modal.variants';

export interface ModalProps extends ModalVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** Native <dialog>: focus trap, Escape and the backdrop close it. */
export function Modal({ open, onClose, title, children, actions, position }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={cn(modalVariants({ position }))} aria-labelledby={title ? titleId : undefined} onClose={onClose}>
      <div className="modal-box">
        {title ? (
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="py-4">{children}</div>
        {actions ? <div className="modal-action">{actions}</div> : null}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">{messages.close}</button>
      </form>
    </dialog>
  );
}
