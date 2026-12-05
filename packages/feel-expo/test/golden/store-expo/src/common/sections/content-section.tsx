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
  return (
    <Section {...section}>
      <View className="gap-3">
        {paragraphsOf(content).map((paragraph) => (
          <Text key={paragraph} className="text-base leading-6 text-base-content">
            {paragraph}
          </Text>
        ))}
      </View>
    </Section>
  );
}
