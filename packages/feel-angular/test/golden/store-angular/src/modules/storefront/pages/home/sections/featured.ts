import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { ButtonLink } from '../../../../../common/components/button/button';
import { RowActions } from '../../../../../common/lib/row-slot';
import { CardsSection } from '../../../../../common/sections/cards-section';
import { injectFeaturedSection } from '../home.logic.gen';

/** Section "featured" (cards) of storefront/home. Its logic is generated in injectFeaturedSection. */
@Component({
  selector: 'app-storefront-home-featured',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, ButtonLink, CardsSection, RouterLink, RowActions],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-cards-section
        [heading]="section.text.title"
        [item]="section.item"
        [rows]="section.rows"
        [rowKey]="section.rowKey"
        [rowLink]="section.rowLink"
        [empty]="section.empty"
        [pagination]="section.pagination"
      >
        <ng-template [appRowActions]="section.rows" let-row>
          <a appButton variant="ghost" size="sm" [routerLink]="section.rowActions.goProductDetail.link(row)">
            {{ section.rowActions.goProductDetail.label }}
          </a>
        </ng-template>
      </app-cards-section>
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class FeaturedSection {
  protected readonly logic = injectFeaturedSection();
}
