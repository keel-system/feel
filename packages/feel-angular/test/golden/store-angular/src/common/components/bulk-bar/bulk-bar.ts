import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { messages } from '../../messages';
import { type BulkBarVariants, bulkBarVariants } from './bulk-bar.variants';

/** What can be done with the selected rows: the bulkActions of the design go inside. */
@Component({
  selector: 'app-bulk-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (count()) {
      <div role="region" [attr.aria-label]="messages.selected" [class]="classes()">
        <span class="font-medium">{{ count() }} {{ messages.selected }}</span>
        <div class="flex flex-wrap gap-2"><ng-content /></div>
        <button type="button" class="btn btn-ghost btn-sm ms-auto" (click)="cleared.emit()">{{ messages.clearSelection }}</button>
      </div>
    }
  `,
})
export class BulkBar {
  /** How many rows are selected: with none, the bar is not shown. */
  readonly count = input.required<number>();
  readonly appearance = input<BulkBarVariants['appearance']>();
  readonly cleared = output();

  protected readonly messages = messages;
  protected readonly classes = computed(() => bulkBarVariants({ appearance: this.appearance() }));
}
