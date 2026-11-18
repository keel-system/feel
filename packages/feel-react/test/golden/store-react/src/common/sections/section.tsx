import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface SectionProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Toolbar of the section (actions of the design). */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Frame shared by every section: heading, description and toolbar. */
export function Section({ title, description, actions, children, className }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cn('flex flex-col gap-4', className)}>
      {title || description || actions ? (
        <header className="flex flex-wrap items-end justify-between gap-2">
          <div>
            {title ? (
              <h2 id={id} className="text-lg font-semibold">
                {title}
              </h2>
            ) : null}
            {description ? <p className="text-base-content/70">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}
