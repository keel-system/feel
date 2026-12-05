import { Text, View } from 'react-native';
import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { barChartVariants, type BarChartVariants } from './bar-chart.variants';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface BarChartProps extends BarChartVariants {
  points: readonly ChartPoint[];
  label: string;
  format?: Format;
}

/**
 * Horizontal bars, one row per point: label and value as text (what a screen reader reads) and a bar whose width
 * is the share of the largest value. Colors come from the theme (bg-primary…). For lines, areas or axes, draw with
 * react-native-svg (already installed) or a chart library.
 */
export function BarChart({ points, label, format, tone }: BarChartProps) {
  const max = Math.max(1, ...points.map((point) => point.value));
  return (
    <View role="list" aria-label={label} className="gap-3">
      {points.map((point) => (
        <View key={point.label} role="listitem" className="gap-1">
          <View className="flex-row justify-between gap-3">
            <Text className="text-sm text-base-content">{point.label}</Text>
            <Text className="text-sm font-medium text-base-content">{formatValue(point.value, format)}</Text>
          </View>
          <View className="h-4 overflow-hidden rounded-selector bg-base-200">
            <View aria-hidden className={barChartVariants({ tone })} style={{ width: `${Math.max(0, point.value / max) * 100}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}
