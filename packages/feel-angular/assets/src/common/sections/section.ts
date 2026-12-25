import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { uniqueId } from '../lib/id';

/** Frame shared by every section: heading, description and toolbar (`<ng-template #actions>`). */
@Component({
  selector: 'app-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { class: 'contents' },
  template: `
    <section class="flex flex-col gap-4" [attr.aria-labelledby]="heading() ? id : null">
      @if (heading() || description() || actions()) {
        <header class="flex flex-wrap items-end justify-between gap-2">
          <div>
            @if (heading()) {
              <h2 [id]="id" class="text-lg font-semibold">{{ heading() }}</h2>
            }
            @if (description()) {
              <p class="text-base-content/70">{{ description() }}</p>
            }
          </div>
          @if (actions(); as actions) {
            <div class="flex flex-wrap gap-2"><ng-container [ngTemplateOutlet]="actions" /></div>
          }
        </header>
      }
      <ng-content />
    </section>
  `,
})
export class Section {
  readonly heading = input<string>();
  readonly description = input<string>();
  /** The toolbar, when another section component already read it from its content. */
  readonly toolbar = input<TemplateRef<unknown>>();

  protected readonly id = uniqueId('section');
  private readonly slot = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly actions = computed(() => this.toolbar() ?? this.slot());
}
