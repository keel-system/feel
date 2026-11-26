import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { drawerVariants, type DrawerVariants } from './drawer.variants';

export interface DrawerProps extends DrawerVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** A side panel over the page: a native <dialog> (focus trap, Escape and the backdrop close it). */
export function Drawer({ open, onClose, title, children, actions, side }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={cn(drawerVariants({ side }))} aria-labelledby={title ? titleId : undefined} onClose={onClose}>
      <div className="modal-box flex h-full max-h-screen w-full max-w-md flex-col rounded-none">
        {title ? (
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="flex-1 overflow-y-auto py-4">{children}</div>
        {actions ? <div className="modal-action">{actions}</div> : null}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button type="submit">{messages.close}</button>
      </form>
    </dialog>
  );
}
