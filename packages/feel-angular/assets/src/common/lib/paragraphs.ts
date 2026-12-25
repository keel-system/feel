/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
export const paragraphsOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
