import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { StatsSection } from '../../../../../common/sections/stats-section';
import { injectKpisSection } from '../dashboard.logic.gen';

/** Section "kpis" (stats) of admin/dashboard. Its logic is generated in injectKpisSection. */
@Component({
  selector: 'app-admin-dashboard-kpis',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, StatsSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-stats-section [fields]="section.fields" [record]="section.record" />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class KpisSection {
  protected readonly logic = injectKpisSection();
}
