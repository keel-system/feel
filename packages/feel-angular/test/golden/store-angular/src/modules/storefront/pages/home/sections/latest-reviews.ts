import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { ListSection } from '../../../../../common/sections/list-section';
import { injectLatestReviewsSection } from '../home.logic.gen';

/** Section "latest-reviews" (list) of storefront/home. Its logic is generated in injectLatestReviewsSection. */
@Component({
  selector: 'app-storefront-home-latest-reviews',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, ListSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-list-section
        [heading]="section.text.title"
        [item]="section.item"
        [rows]="section.rows"
        [rowKey]="section.rowKey"
        [empty]="section.empty"
      />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class LatestReviewsSection {
  protected readonly logic = injectLatestReviewsSection();
}
