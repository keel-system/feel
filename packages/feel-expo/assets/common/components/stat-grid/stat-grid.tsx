import { Text, View } from 'react-native';
import { formatValue } from '../../lib/format';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { statGridItemVariants, statGridVariants, type StatGridVariants } from './stat-grid.variants';

export interface StatGridProps extends StatGridVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function StatGrid({ fields, record, columns }: StatGridProps) {
  return (
    <View className={statGridVariants({ columns })}>
      {fields.map((field) => (
        <View key={field.name} className={statGridItemVariants({ columns })}>
          <Text className="text-sm text-base-content/70">{field.label}</Text>
          <Text className="text-2xl font-bold text-base-content">{formatValue(fieldValue(record, field.name), field.format)}</Text>
          {field.help ? <Text className="text-xs text-base-content/60">{field.help}</Text> : null}
        </View>
      ))}
    </View>
  );
}
