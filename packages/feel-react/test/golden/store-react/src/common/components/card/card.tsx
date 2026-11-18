import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { cardVariants, type CardVariants } from './card.variants';

export interface CardProps extends CardVariants {
  title?: ReactNode;
  /** Image on top (or at the side with layout="side"). */
  image?: { src: string; alt: string } | null;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Card({ appearance, size, layout, title, image, actions, children, className }: CardProps) {
  return (
    <article className={cn(cardVariants({ appearance, size, layout }), className)}>
      {image ? (
        <figure>
          <img src={image.src} alt={image.alt} loading="lazy" />
        </figure>
      ) : null}
      <div className="card-body">
        {title ? <h3 className="card-title">{title}</h3> : null}
        {children}
        {actions ? <div className="card-actions justify-end">{actions}</div> : null}
      </div>
    </article>
  );
}
