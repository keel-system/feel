import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { alertVariants, type AlertVariants } from './alert.variants';

export interface AlertProps extends AlertVariants {
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Errors and warnings interrupt (role="alert"); the rest is announced politely. */
export function Alert({ tone, appearance, title, children, actions, className }: AlertProps) {
  const urgent = tone === 'error' || tone === 'warning';
  return (
    <div role={urgent ? 'alert' : 'status'} className={cn(alertVariants({ tone, appearance }), className)}>
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
  );
}
