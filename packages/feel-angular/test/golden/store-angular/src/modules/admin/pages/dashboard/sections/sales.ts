import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { ChartSection } from '../../../../../common/sections/chart-section';
import { injectSalesSection } from '../dashboard.logic.gen';

/** Section "sales" (chart) of admin/dashboard. Its logic is generated in injectSalesSection. */
@Component({
  selector: 'app-admin-dashboard-sales',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, ChartSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-chart-section
        [heading]="section.text.title"
        [label]="section.text.label"
        [points]="section.points"
        [format]="section.format"
      />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class SalesSection {
  protected readonly logic = injectSalesSection();
}
