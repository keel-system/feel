import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { modalVariants, type ModalVariants } from './modal.variants';

export interface ModalProps extends ModalVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** Native <dialog>: focus trap, Escape, its close button and the backdrop close it. */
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
      <div className="modal-box relative">
        {title ? (
          <h2 id={titleId} className="pe-8 text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="py-4">{children}</div>
        {actions ? <div className="modal-action">{actions}</div> : null}
        {/* Last in the dialog, so the focus still starts at its content; the corner is only where it is drawn. */}
        <form method="dialog" className="absolute end-2 top-2">
          <Button type="submit" variant="ghost" size="sm" shape="circle" aria-label={messages.close}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </Button>
        </form>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">{messages.close}</button>
      </form>
    </dialog>
  );
}
