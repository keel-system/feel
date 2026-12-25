import { ChangeDetectionStrategy, Component, type TemplateRef, contentChild, input } from '@angular/core';
import { BarChart, type ChartPoint } from '../components/bar-chart/bar-chart';
import { Section } from './section';
import type { Format } from './section-types';

@Component({
  selector: 'app-chart-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarChart, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      <app-bar-chart [points]="points()" [label]="label()" [format]="format()" />
    </app-section>
  `,
})
export class ChartSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly points = input.required<readonly ChartPoint[]>();
  readonly label = input.required<string>();
  readonly format = input<Format>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
