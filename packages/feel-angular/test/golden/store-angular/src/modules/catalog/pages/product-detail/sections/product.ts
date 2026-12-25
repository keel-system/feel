import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { ButtonLink } from '../../../../../common/components/button/button';
import { DetailSection } from '../../../../../common/sections/detail-section';
import { injectProductSection } from '../product-detail.logic.gen';

/** Section "product" (detail) of catalog/product-detail. Its logic is generated in injectProductSection. */
@Component({
  selector: 'app-catalog-product-detail-product',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, ButtonLink, DetailSection, RouterLink],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-detail-section [fields]="section.fields" [record]="section.record">
        <ng-template #actions>
          <a appButton variant="ghost" [routerLink]="section.actions.goProductList.link">
            {{ section.actions.goProductList.label }}
          </a>
        </ng-template>
      </app-detail-section>
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class ProductSection {
  protected readonly logic = injectProductSection();
}
