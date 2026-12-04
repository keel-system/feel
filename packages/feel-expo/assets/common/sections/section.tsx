import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../lib/cn';

export interface SectionProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Toolbar of the section (actions of the design). */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Frame shared by every section: heading, description and toolbar. */
export function Section({ title, description, actions, children, className }: SectionProps) {
  return (
    <View role="region" aria-label={typeof title === 'string' ? title : undefined} className={cn('gap-4', className)}>
      {title || description || actions ? (
        <View className="gap-2">
          {title ? (
            <Text role="heading" className="text-xl font-semibold text-base-content">
              {title}
            </Text>
          ) : null}
          {description ? <Text className="text-base text-base-content/70">{description}</Text> : null}
          {actions ? <View className="flex-row flex-wrap gap-2">{actions}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
