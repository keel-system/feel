import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { Badge } from '../../../../../common/components/badge/badge';
import { Button, ButtonLink } from '../../../../../common/components/button/button';
import { RowActions } from '../../../../../common/lib/row-slot';
import { TableSection } from '../../../../../common/sections/table-section';
import { injectProductsSection } from '../product-list.logic.gen';

/** Section "products" (table) of catalog/product-list. Its logic is generated in injectProductsSection. */
@Component({
  selector: 'app-catalog-product-list-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, Badge, Button, ButtonLink, RouterLink, RowActions, TableSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-table-section
        [columns]="section.columns"
        [rows]="section.rows"
        [rowKey]="section.rowKey"
        [sort]="section.sort"
        (sortChange)="section.setSort($event)"
        [search]="section.searchBox"
        [rowLink]="section.rowLink"
        [empty]="section.empty"
        [columnToggle]="section.columnToggle"
        [selection]="section.selection"
      >
        <ng-template [appRowActions]="section.rows" let-row>
          <a appButton variant="ghost" size="sm" [routerLink]="section.rowActions.goProductDetail.link(row)">
            {{ section.rowActions.goProductDetail.label }}
          </a>
          <a appButton variant="ghost" size="sm" [routerLink]="section.rowActions.openPreview.link(row)">
            {{ section.rowActions.openPreview.label }}
          </a>
          <button appButton variant="ghost" size="sm" (click)="section.rowActions.addCartItems.run(row)">
            {{ section.rowActions.addCartItems.label }}
          </button>
          @if (section.rowActions.deleteProduct.visible(row)) {
            <button appButton size="sm" variant="error" [loading]="section.rowActions.deleteProduct.pending" (click)="section.rowActions.deleteProduct.run(row)">
              {{ section.rowActions.deleteProduct.label }}
            </button>
          }
        </ng-template>
        <ng-template #bulkActions>
          <button appButton [loading]="section.bulkActions.archiveProducts.pending" (click)="section.bulkActions.archiveProducts.run()">
            {{ section.bulkActions.archiveProducts.label }}
          </button>
        </ng-template>
        <ng-template #actions>
          <button appButton variant="primary" (click)="opened.emit(section.actions.openQuickCreate.modal)">
            {{ section.actions.openQuickCreate.label }}
          </button>
          <button appButton (click)="section.actions.downloadExportProducts.run()">
            {{ section.actions.downloadExportProducts.label }}
          </button>
          <a appButton variant="ghost" [routerLink]="section.actions.goCart.link">
            {{ section.actions.goCart.label }}
            @if (section.actions.goCart.badge) {
              <span appBadge size="sm">{{ section.actions.goCart.badge }}</span>
            }
          </a>
        </ng-template>
      </app-table-section>
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class ProductsSection {
  /** The modal the section asks to open. */
  readonly opened = output<'quick-create'>();
  protected readonly logic = injectProductsSection();
}
