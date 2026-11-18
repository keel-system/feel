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
 * Horizontal bars in SVG: colors come from the theme (fill-primary…), never from here. The height is fixed
 * (row px per bar) and only the width stretches: a height that followed the width would grow with the screen.
 */
export function BarChart({ points, label, format, tone }: BarChartProps) {
  const max = Math.max(1, ...points.map((point) => point.value));
  const row = 28;
  return (
    <figure className="w-full">
      <svg role="img" aria-label={label} viewBox={`0 0 100 ${points.length * row}`} preserveAspectRatio="none" height={points.length * row} className={barChartVariants({ tone })}>
        {points.map((point, index) => (
          <rect key={point.label} x="0" y={index * row + 4} width={(point.value / max) * 100} height={row - 8} rx="2" />
        ))}
      </svg>
      <figcaption className="sr-only">
        <ul>
          {points.map((point) => (
            <li key={point.label}>
              {point.label}: {formatValue(point.value, format)}
            </li>
          ))}
        </ul>
      </figcaption>
      <ul className="mt-2 grid gap-1 text-sm" aria-hidden="true">
        {points.map((point) => (
          <li key={point.label} className="flex justify-between">
            <span>{point.label}</span>
            <span className="font-medium">{formatValue(point.value, format)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
