import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { cardBodyVariants, cardVariants, type CardVariants } from './card.variants';

export interface CardProps extends CardVariants {
  title?: ReactNode;
  image?: { src: string; alt: string } | null;
  /** Buttons at the bottom of the card. */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Card({ appearance, size, layout, title, image, actions, children, className }: CardProps) {
  return (
    <View className={cn(cardVariants({ appearance, layout }), className)}>
      {image ? (
        <Image
          source={{ uri: image.src }}
          accessibilityLabel={image.alt}
          contentFit="cover"
          className={layout === 'side' ? 'w-28' : 'aspect-video w-full'}
        />
      ) : null}
      <View className={cardBodyVariants({ size })}>
        {typeof title === 'string' && title ? (
          <Text role="heading" className="text-lg font-semibold text-base-content">
            {title}
          </Text>
        ) : (
          (title ?? null)
        )}
        {children}
        {actions ? <View className="flex-row flex-wrap justify-end gap-2 pt-1">{actions}</View> : null}
      </View>
    </View>
  );
}
