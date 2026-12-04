import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

export interface HeroSectionProps {
  title?: ReactNode;
  content?: string;
  actions?: ReactNode;
}

/** Paragraphs of a static text (blank line = new paragraph). Markdown is not interpreted. */
const paragraphsOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export function HeroSection({ title, content = '', actions }: HeroSectionProps) {
  return (
    <View className="items-center gap-3 rounded-box bg-base-200 px-6 py-10">
      {title ? (
        <Text role="heading" className="text-center text-3xl font-bold text-base-content">
          {title}
        </Text>
      ) : null}
      {paragraphsOf(content).map((paragraph) => (
        <Text key={paragraph} className="text-center text-base text-base-content/80">
          {paragraph}
        </Text>
      ))}
      {actions ? <View className="flex-row flex-wrap justify-center gap-2 pt-2">{actions}</View> : null}
    </View>
  );
}
