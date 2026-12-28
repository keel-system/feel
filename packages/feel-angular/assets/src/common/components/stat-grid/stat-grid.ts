import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatValue } from '../../lib/format';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { type StatGridVariants, statGridVariants } from './stat-grid.variants';

@Component({
  selector: 'app-stat-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div [class]="classes()">
      @for (stat of stats(); track stat.name) {
        <div class="stat">
          <div [class]="stat.labelHidden ? 'sr-only' : 'stat-title'">{{ stat.label }}</div>
          <div class="stat-value">{{ stat.value }}</div>
          @if (stat.help) {
            <div class="stat-desc">{{ stat.help }}</div>
          }
        </div>
      }
    </div>
  `,
})
export class StatGrid {
  readonly fields = input.required<readonly DisplayField[]>();
  readonly record = input.required<object>();
  readonly direction = input<StatGridVariants['direction']>();

  protected readonly stats = computed(() =>
    this.fields().map(({ name, label, labelHidden, help, format }) => ({ name, label, labelHidden, help, value: formatValue(fieldValue(this.record(), name), format) })),
  );
  protected readonly classes = computed(() => statGridVariants({ direction: this.direction() }));
}
