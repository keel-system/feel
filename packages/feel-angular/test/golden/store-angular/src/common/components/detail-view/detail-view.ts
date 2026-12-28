import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { FormattedValue } from '../formatted-value/formatted-value';
import { type DetailViewVariants, detailViewVariants } from './detail-view.variants';

@Component({
  selector: 'app-detail-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormattedValue],
  host: { class: 'contents' },
  template: `
    <dl [class]="classes()">
      @for (field of fields(); track field.name) {
        <div>
          <dt [class]="field.labelHidden ? 'sr-only' : 'text-sm text-base-content/70'">{{ field.label }}</dt>
          <dd class="font-medium"><app-formatted-value [value]="fieldValue(record(), field.name)" [format]="field.format" /></dd>
        </div>
      }
    </dl>
  `,
})
export class DetailView {
  readonly fields = input.required<readonly DisplayField[]>();
  readonly record = input.required<object>();
  readonly columns = input<DetailViewVariants['columns']>();

  protected readonly fieldValue = fieldValue;
  protected readonly classes = computed(() => detailViewVariants({ columns: this.columns() }));
}
