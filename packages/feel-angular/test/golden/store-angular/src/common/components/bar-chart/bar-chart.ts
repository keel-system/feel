import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { type BarChartVariants, barChartVariants } from './bar-chart.variants';

export interface ChartPoint {
  label: string;
  value: number;
}

const ROW = 28;

/**
 * Horizontal bars in SVG: colors come from the theme (fill-primary…), never from here. The height is fixed
 * (row px per bar) and only the width stretches: a height that followed the width would grow with the screen.
 */
@Component({
  selector: 'app-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <figure class="w-full">
      <svg
        role="img"
        [attr.aria-label]="label()"
        [attr.viewBox]="'0 0 100 ' + height()"
        preserveAspectRatio="none"
        [attr.height]="height()"
        [class]="classes()"
      >
        @for (bar of bars(); track $index) {
          <rect x="0" [attr.y]="bar.y" [attr.width]="bar.width" [attr.height]="bar.height" rx="2" />
        }
      </svg>
      <figcaption class="sr-only">
        <ul>
          @for (bar of bars(); track $index) {
            <li>{{ bar.label }}: {{ bar.text }}</li>
          }
        </ul>
      </figcaption>
      <ul class="mt-2 grid gap-1 text-sm" aria-hidden="true">
        @for (bar of bars(); track $index) {
          <li class="flex justify-between">
            <span>{{ bar.label }}</span>
            <span class="font-medium">{{ bar.text }}</span>
          </li>
        }
      </ul>
    </figure>
  `,
})
export class BarChart {
  readonly points = input.required<readonly ChartPoint[]>();
  readonly label = input.required<string>();
  readonly format = input<Format>();
  readonly tone = input<BarChartVariants['tone']>();

  protected readonly height = computed(() => this.points().length * ROW);
  protected readonly bars = computed(() => {
    const points = this.points();
    const max = Math.max(1, ...points.map((point) => point.value));
    return points.map(({ label, value }, index) => ({
      label,
      text: formatValue(value, this.format()),
      y: index * ROW + 4,
      width: (value / max) * 100,
      height: ROW - 8,
    }));
  });
  protected readonly classes = computed(() => barChartVariants({ tone: this.tone() }));
}
