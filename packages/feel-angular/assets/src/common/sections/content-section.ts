import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { paragraphsOf } from '../lib/paragraphs';
import { Section } from './section';

@Component({
  selector: 'app-content-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      <div class="flex max-w-prose flex-col gap-3">
        @for (paragraph of paragraphs(); track $index) {
          <p>{{ paragraph }}</p>
        }
      </div>
    </app-section>
  `,
})
export class ContentSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly content = input('');

  protected readonly paragraphs = computed(() => paragraphsOf(this.content()));
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
