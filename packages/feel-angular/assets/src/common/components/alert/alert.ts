import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { type AlertVariants, alertVariants } from './alert.variants';

/** Errors and warnings interrupt (role="alert"); the rest is announced politely. Buttons go in `<ng-template #actions>`. */
@Component({
  selector: 'app-alert',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { class: 'contents' },
  template: `
    <div [attr.role]="urgent() ? 'alert' : 'status'" [class]="classes()">
      <div>
        @if (heading()) {
          <p class="font-semibold">{{ heading() }}</p>
        }
        <div><ng-content /></div>
      </div>
      @if (actions(); as actions) {
        <div class="flex gap-2"><ng-container [ngTemplateOutlet]="actions" /></div>
      }
    </div>
  `,
})
export class Alert {
  readonly tone = input<AlertVariants['tone']>();
  readonly appearance = input<AlertVariants['appearance']>();
  readonly heading = input<string>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly urgent = computed(() => this.tone() === 'error' || this.tone() === 'warning');
  protected readonly classes = computed(() => alertVariants({ tone: this.tone(), appearance: this.appearance() }));
}
