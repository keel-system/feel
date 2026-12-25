import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { TabContent, type TabItem } from '../../../../../common/components/tabs/tabs';
import { TabsSection } from '../../../../../common/sections/tabs-section';
import { injectDetailsTabs } from '../product-detail.logic.gen';
import { ProductSection } from './product';
import { ReviewListSection } from './review-list';

/** Section "details" (tabs) of catalog/product-detail. Its logic is generated in injectDetailsTabs. */
@Component({
  selector: 'app-catalog-product-detail-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductSection, ReviewListSection, TabContent, TabsSection],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-tabs-section
      [tabs]="tabs()"
      [active]="section.active"
      (activeChange)="section.setActive($event)"
    >
      <ng-template appTabContent="general">
        <div class="contents" data-feel-section="product">
          <app-catalog-product-detail-product />
        </div>
      </ng-template>
      <ng-template appTabContent="reviews">
        <div class="contents" data-feel-section="review-list">
          <app-catalog-product-detail-review-list />
        </div>
      </ng-template>
    </app-tabs-section>
  `,
})
export class DetailsTabs {
  protected readonly logic = injectDetailsTabs();
  protected readonly tabs = computed<TabItem[]>(() => {
    const view = this.logic.view();
    return [{ id: 'general', label: view.text.tabs.general }, { id: 'reviews', label: view.text.tabs.reviews }];
  });
}
