import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { messages } from '../../messages';
import { type LoadingVariants, loadingVariants } from './loading.variants';

@Component({
  selector: 'app-loading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex justify-center p-6" role="status" aria-live="polite">
      <span [class]="classes()" aria-hidden="true"></span>
      <span class="sr-only">{{ messages.loading }}</span>
    </div>
  `,
})
export class Loading {
  readonly kind = input<LoadingVariants['kind']>();
  readonly size = input<LoadingVariants['size']>();

  protected readonly messages = messages;
  protected readonly classes = computed(() => loadingVariants({ kind: this.kind(), size: this.size() }));
}

/** Placeholder lines while a section loads (loading: skeleton). */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex flex-col gap-3" role="status" aria-live="polite">
      @for (line of placeholders(); track line) {
        <div class="skeleton h-4 w-full"></div>
      }
      <span class="sr-only">{{ messages.loading }}</span>
    </div>
  `,
})
export class Skeleton {
  readonly lines = input(3);

  protected readonly messages = messages;
  protected readonly placeholders = computed(() => Array.from({ length: this.lines() }, (_, index) => index));
}
