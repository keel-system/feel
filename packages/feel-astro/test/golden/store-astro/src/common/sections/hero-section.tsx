import type { ReactNode } from 'react';

export interface HeroSectionProps {
  title?: ReactNode;
  content?: string;
  actions?: ReactNode;
}

/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
const paragraphsOf = (text: string): string[] => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export function HeroSection({ title, content = '', actions }: HeroSectionProps) {
  return (
    <section className="hero rounded-box bg-base-200 py-12">
      <div className="hero-content text-center">
        <div className="max-w-xl">
          {title ? <h1 className="text-4xl font-bold">{title}</h1> : null}
          {paragraphsOf(content).map((paragraph) => (
            <p key={paragraph} className="py-3 text-base-content/80">
              {paragraph}
            </p>
          ))}
          {actions ? <div className="flex flex-wrap justify-center gap-2 pt-3">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}
