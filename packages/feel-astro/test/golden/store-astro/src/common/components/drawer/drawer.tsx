import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import { Button } from '../button/button';
import { drawerVariants, type DrawerVariants } from './drawer.variants';

export interface DrawerProps extends DrawerVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** A side panel over the page: a native <dialog> (focus trap, Escape, its close button and the backdrop close it). */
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
      <div className="modal-box flex h-full max-h-screen w-full max-w-md flex-col rounded-none relative">
        {title ? (
          <h2 id={titleId} className="pe-8 text-lg font-semibold">
            {title}
          </h2>
        ) : null}
        <div className="flex-1 overflow-y-auto py-4">{children}</div>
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
