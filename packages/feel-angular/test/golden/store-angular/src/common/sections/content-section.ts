import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import { paragraphsOf } from '../lib/paragraphs';
import { Section } from './section';

@Component({
  selector: 'app-content-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="below() ? undefined : actions()">
      <div class="flex max-w-prose flex-col gap-3">
        @for (paragraph of paragraphs(); track $index) {
          <p>{{ paragraph }}</p>
        }
      </div>
      @if (below(); as below) {
        <div class="flex flex-wrap gap-2"><ng-container [ngTemplateOutlet]="below" /></div>
      }
    </app-section>
  `,
})
export class ContentSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly content = input('');

  protected readonly paragraphs = computed(() => paragraphsOf(this.content()));
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  /** Without a heading to sit beside, the actions follow the text they answer. */
  protected readonly below = computed(() => (this.heading() || this.description() ? undefined : this.actions()));
}
