import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { ListSection } from '../../../../../common/sections/list-section';
import { injectReviewListSection } from '../product-detail.logic.gen';

/** Section "review-list" (list) of catalog/product-detail. Its logic is generated in injectReviewListSection. */
@Component({
  selector: 'app-catalog-product-detail-review-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, ListSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-list-section
        [item]="section.item"
        [rows]="section.rows"
        [rowKey]="section.rowKey"
        [empty]="section.empty"
        [more]="section.more"
      />
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class ReviewListSection {
  protected readonly logic = injectReviewListSection();
}
