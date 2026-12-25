import { ChangeDetectionStrategy, Component, type TemplateRef, contentChild, input } from '@angular/core';
import { DetailView } from '../components/detail-view/detail-view';
import { Section } from './section';
import type { DisplayField } from './section-types';

@Component({
  selector: 'app-detail-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DetailView, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      <app-detail-view [fields]="fields()" [record]="record()" />
    </app-section>
  `,
})
export class DetailSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly fields = input.required<readonly DisplayField[]>();
  readonly record = input.required<object>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
