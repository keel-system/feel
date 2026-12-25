import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { paragraphsOf } from '../lib/paragraphs';

/** Its buttons go in `<ng-template #actions>`. */
@Component({
  selector: 'app-hero-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { class: 'contents' },
  template: `
    <section class="hero rounded-box bg-base-200 py-12">
      <div class="hero-content text-center">
        <div class="max-w-xl">
          @if (heading()) {
            <h1 class="text-4xl font-bold">{{ heading() }}</h1>
          }
          @for (paragraph of paragraphs(); track $index) {
            <p class="py-3 text-base-content/80">{{ paragraph }}</p>
          }
          @if (actions(); as actions) {
            <div class="flex flex-wrap justify-center gap-2 pt-3"><ng-container [ngTemplateOutlet]="actions" /></div>
          }
        </div>
      </div>
    </section>
  `,
})
export class HeroSection {
  readonly heading = input<string>();
  readonly content = input('');

  protected readonly paragraphs = computed(() => paragraphsOf(this.content()));
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
