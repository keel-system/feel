import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input } from '@angular/core';
import type { UrlTree } from '@angular/router';
import { CardGrid } from '../components/card-grid/card-grid';
import { LoadMore, type MoreState } from '../components/load-more/load-more';
import { type PageState, Pagination } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxConfig } from '../components/search-box/search-box';
import { RowActions } from '../lib/row-slot';
import { Section } from './section';
import type { ItemSlots } from './section-types';

/**
 * Its slots: `<ng-template #actions>` (the toolbar), `<ng-template #filters>` (above the collection; they live in the
 * URL) and `<ng-template [appRowActions]="rows" let-row>`.
 */
@Component({
  selector: 'app-cards-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardGrid, LoadMore, NgTemplateOutlet, Pagination, SearchBox, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      @if (search() || filters()) {
        <div class="flex flex-wrap items-end gap-3">
          @if (search(); as search) {
            <app-search-box
              [value]="search.value"
              [label]="search.label"
              [placeholder]="search.placeholder"
              [live]="search.live ?? false"
              (searched)="search.onSearch($event)"
            />
          }
          @if (filters(); as filters) {
            <ng-container [ngTemplateOutlet]="filters" />
          }
        </div>
      }
      <app-card-grid [item]="item()" [rows]="rows()" [rowKey]="rowKey()" [rowActions]="rowTemplate()" [rowLink]="rowLink()" [empty]="empty()" />
      @if (pagination(); as state) {
        <div class="flex justify-end">
          <app-pagination [page]="state.page" [pageCount]="state.pageCount" [hasNext]="state.hasNext" (pageChange)="state.onPageChange($event)" />
        </div>
      }
      @if (more(); as state) {
        <app-load-more [hasNext]="state.hasNext" [loading]="state.loading" (more)="state.onMore()" />
      }
    </app-section>
  `,
})
export class CardsSection<Row extends object> {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly item = input.required<ItemSlots>();
  readonly rows = input.required<readonly Row[]>();
  readonly rowKey = input.required<(row: Row) => string>();
  /** Where a card leads (rowLink). */
  readonly rowLink = input<(row: Row) => UrlTree>();
  readonly empty = input<string>();
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  readonly search = input<SearchBoxConfig>();
  readonly pagination = input<PageState>();
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  readonly more = input<MoreState>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly filters = contentChild<TemplateRef<unknown>>('filters', { descendants: false });
  private readonly rowSlot = contentChild<RowActions<Row>>(RowActions, { descendants: false });
  protected readonly rowTemplate = computed(() => this.rowSlot()?.template);
}
