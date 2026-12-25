import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button, ButtonLink } from '../../../../../common/components/button/button';
import { RowActions } from '../../../../../common/lib/row-slot';
import { TableSection } from '../../../../../common/sections/table-section';
import { injectLinesSection } from '../cart.logic.gen';

/** Section "lines" (table) of storefront/cart. Its logic is generated in injectLinesSection. */
@Component({
  selector: 'app-storefront-cart-lines',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ButtonLink, RouterLink, RowActions, TableSection],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
    <app-table-section
      [columns]="section.columns"
      [rows]="section.rows"
      [rowKey]="section.rowKey"
      [empty]="section.empty"
    >
      <ng-template [appRowActions]="section.rows" let-row>
        <button appButton variant="ghost" size="sm" (click)="section.rowActions.removeCartItems.run(row)">
          {{ section.rowActions.removeCartItems.label }}
        </button>
      </ng-template>
      <ng-template #actions>
        @if (section.actions.setCartItems.visible) {
          <button appButton variant="ghost" (click)="section.actions.setCartItems.run()">
            {{ section.actions.setCartItems.label }}
          </button>
        }
        @if (section.actions.goHome.visible) {
          <a appButton variant="primary" [routerLink]="section.actions.goHome.link" (click)="section.actions.goHome.track()">
            {{ section.actions.goHome.label }}
          </a>
        }
      </ng-template>
    </app-table-section>
  `,
})
export class LinesSection {
  protected readonly logic = injectLinesSection();
}
