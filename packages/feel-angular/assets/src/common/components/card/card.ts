import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { type CardVariants, cardVariants } from './card.variants';

/**
 * `<article appCard heading="Shoes" [image]="{ src, alt }">…</article>`. A title with markup (a link) goes in
 * `<ng-template #title>` and the buttons in `<ng-template #actions>`.
 */
@Component({
  selector: 'article[appCard]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { '[class]': 'classes()' },
  template: `
    @if (image(); as image) {
      <figure><img [src]="image.src" [alt]="image.alt" loading="lazy" /></figure>
    }
    <div class="card-body">
      @if (title(); as title) {
        <h3 class="card-title"><ng-container [ngTemplateOutlet]="title" /></h3>
      } @else if (heading()) {
        <h3 class="card-title">{{ heading() }}</h3>
      }
      <ng-content />
      @if (actions(); as actions) {
        <div class="card-actions justify-end"><ng-container [ngTemplateOutlet]="actions" /></div>
      }
    </div>
  `,
})
export class Card {
  readonly appearance = input<CardVariants['appearance']>();
  readonly size = input<CardVariants['size']>();
  readonly layout = input<CardVariants['layout']>();
  readonly heading = input<string>();
  /** Image on top (or at the side with layout="side"). */
  readonly image = input<{ src: string; alt: string } | null>(null);

  protected readonly title = contentChild<TemplateRef<unknown>>('title', { descendants: false });
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly classes = computed(() => cardVariants({ appearance: this.appearance(), size: this.size(), layout: this.layout() }));
}
