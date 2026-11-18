import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { badgeVariants, type BadgeVariants } from './badge.variants';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, BadgeVariants {}

export function Badge({ tone, appearance, size, className, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone, appearance, size }), className)} {...props} />;
}
