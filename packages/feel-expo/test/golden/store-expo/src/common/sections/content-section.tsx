import { Text, View } from 'react-native';
import { Section, type SectionProps } from './section';

export interface ContentSectionProps extends Omit<SectionProps, 'children'> {
  content?: string;
}

/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
const paragraphsOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export function ContentSection({ content = '', ...section }: ContentSectionProps) {
  // Without a heading to sit under, the actions follow the text they answer.
  const below = section.title || section.description ? null : section.actions;
  return (
    <Section {...section} actions={below ? undefined : section.actions}>
      <View className="gap-3">
        {paragraphsOf(content).map((paragraph) => (
          <Text key={paragraph} className="text-base leading-6 text-base-content">
            {paragraph}
          </Text>
        ))}
      </View>
      {below ? <View className="flex-row flex-wrap gap-2">{below}</View> : null}
    </Section>
  );
}
