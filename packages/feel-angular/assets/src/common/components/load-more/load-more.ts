import { ChangeDetectionStrategy, Component, type ElementRef, computed, effect, input, output, viewChild } from '@angular/core';
import { messages } from '../../messages';
import { type LoadMoreVariants, loadMoreVariants } from './load-more.variants';

/** What is left of an endless collection. */
export interface MoreState {
  hasNext: boolean;
  loading: boolean;
  onMore: () => void;
}

/** The end of an endless collection: asks for the next page when it scrolls into view, or when pressed. */
@Component({
  selector: 'app-load-more',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (hasNext()) {
      <div class="flex justify-center">
        <button #button type="button" [class]="classes()" [disabled]="loading()" (click)="more.emit()">
          @if (loading()) {
            <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
          }
          {{ messages.loadMore }}
        </button>
      </div>
    }
  `,
})
export class LoadMore {
  readonly hasNext = input.required<boolean>();
  readonly loading = input.required<boolean>();
  readonly appearance = input<LoadMoreVariants['appearance']>();
  readonly size = input<LoadMoreVariants['size']>();
  readonly more = output();

  protected readonly messages = messages;
  protected readonly classes = computed(() => loadMoreVariants({ appearance: this.appearance(), size: this.size() }));
  private readonly button = viewChild<ElementRef<HTMLButtonElement>>('button');

  constructor() {
    effect((onCleanup) => {
      const button = this.button()?.nativeElement;
      if (!button || this.loading() || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.more.emit();
      });
      observer.observe(button);
      onCleanup(() => observer.disconnect());
    });
  }
}
