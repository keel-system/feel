import { Text, View } from 'react-native';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { FormattedValue } from '../formatted-value/formatted-value';
import { detailViewItemVariants, detailViewVariants, type DetailViewVariants } from './detail-view.variants';

export interface DetailViewProps extends DetailViewVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function DetailView({ fields, record, columns }: DetailViewProps) {
  return (
    <View className={detailViewVariants({ columns })}>
      {fields.map((field) => (
        <View key={field.name} className={detailViewItemVariants({ columns })}>
          {field.labelHidden ? null : <Text className="text-sm text-base-content/70">{field.label}</Text>}
          <FormattedValue value={fieldValue(record, field.name)} format={field.format} className="text-base font-medium" />
        </View>
      ))}
    </View>
  );
}
