import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type EmptyStateVariants, emptyStateVariants } from './empty-state.variants';

/** What a collection shows without rows. A way out (a button) goes inside. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div [class]="classes()">
      <p class="text-base-content/70">{{ message() }}</p>
      <ng-content />
    </div>
  `,
})
export class EmptyState {
  readonly message = input.required<string>();
  readonly size = input<EmptyStateVariants['size']>();

  protected readonly classes = computed(() => emptyStateVariants({ size: this.size() }));
}
