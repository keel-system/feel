let last = 0;

/** An id no other element of the page has: `readonly id = uniqueId('dialog')`. */
export const uniqueId = (prefix: string): string => `${prefix}-${++last}`;
