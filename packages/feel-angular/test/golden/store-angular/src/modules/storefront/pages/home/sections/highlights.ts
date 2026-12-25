import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { StatsSection } from '../../../../../common/sections/stats-section';
import { injectHighlightsSection } from '../home.logic.gen';

/** Section "highlights" (stats) of storefront/home. Its logic is generated in injectHighlightsSection. */
@Component({
  selector: 'app-storefront-home-highlights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, StatsSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-stats-section
        [heading]="section.text.title"
        [fields]="section.fields"
        [record]="section.record"
      />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class HighlightsSection {
  protected readonly logic = injectHighlightsSection();
}
