import { ChangeDetectionStrategy, Component, type TemplateRef, contentChild, input } from '@angular/core';
import { StatGrid } from '../components/stat-grid/stat-grid';
import { Section } from './section';
import type { DisplayField } from './section-types';

@Component({
  selector: 'app-stats-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatGrid, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      <app-stat-grid [fields]="fields()" [record]="record()" />
    </app-section>
  `,
})
export class StatsSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly fields = input.required<readonly DisplayField[]>();
  readonly record = input.required<object>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
