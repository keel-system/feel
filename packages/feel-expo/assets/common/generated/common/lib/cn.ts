import { clsx, type ClassValue } from 'clsx';

/** Joins class names. Classes must be literal strings so Tailwind can see them. */
export const cn = (...values: ClassValue[]): string => clsx(values);
