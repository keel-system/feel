import { Section, type SectionProps } from './section';

export interface ContentSectionProps extends Omit<SectionProps, 'children'> {
  content?: string;
}

/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
const paragraphsOf = (text: string): string[] => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export function ContentSection({ content = '', ...section }: ContentSectionProps) {
  return (
    <Section {...section}>
      <div className="flex max-w-prose flex-col gap-3">
        {paragraphsOf(content).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </Section>
  );
}
