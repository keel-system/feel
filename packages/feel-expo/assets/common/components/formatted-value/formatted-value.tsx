import { Image } from 'expo-image';
import { Linking, Text } from 'react-native';
import { cn } from '../../lib/cn';
import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { Badge } from '../badge/badge';

export interface FormattedValueProps {
  value: unknown;
  format?: Format | undefined;
  /** Classes of the text (not of a badge or an image). */
  className?: string;
}

/** One value drawn by its format (columns, detail fields). Never put it inside a <Text>: a badge is a view. */
export function FormattedValue({ value, format = 'text', className }: FormattedValueProps) {
  if (value === null || value === undefined || value === '') return <Text className={cn('text-base-content/50', className)}>—</Text>;
  switch (format) {
    case 'badge':
      return <Badge>{formatValue(value, format)}</Badge>;
    case 'image':
      return <Image source={{ uri: String(value) }} contentFit="cover" className="size-10 rounded-box" />;
    case 'link':
    case 'email': {
      const url = format === 'email' ? `mailto:${String(value)}` : String(value);
      return (
        <Text role="link" onPress={() => void Linking.openURL(url)} className={cn('text-primary underline', className)}>
          {String(value)}
        </Text>
      );
    }
    default:
      return <Text className={cn('text-base-content', className)}>{formatValue(value, format)}</Text>;
  }
}
