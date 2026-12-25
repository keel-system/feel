import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, computed, contentChild, input, output } from '@angular/core';
import type { UrlTree } from '@angular/router';
import { BulkBar } from '../components/bulk-bar/bulk-bar';
import { ColumnToggle } from '../components/column-toggle/column-toggle';
import { DataTable } from '../components/data-table/data-table';
import { LoadMore, type MoreState } from '../components/load-more/load-more';
import { type PageState, Pagination } from '../components/pagination/pagination';
import { SearchBox, type SearchBoxConfig } from '../components/search-box/search-box';
import { RowActions } from '../lib/row-slot';
import { Section } from './section';
import type { ColumnChoice, ColumnConfig, SelectionState, SortState } from './section-types';

/**
 * Its slots: `<ng-template #actions>` (the toolbar), `<ng-template #filters>` (above the collection; they live in the
 * URL), `<ng-template #bulkActions>` (shown while there is a selection) and `<ng-template [appRowActions]="rows" let-row>`.
 */
@Component({
  selector: 'app-table-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BulkBar, ColumnToggle, DataTable, LoadMore, NgTemplateOutlet, Pagination, SearchBox, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      @if (search() || filters() || columnToggle()) {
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
          @if (columnToggle(); as choice) {
            <div class="ms-auto"><app-column-toggle [columns]="choice.columns" (toggled)="choice.onToggle($event)" /></div>
          }
        </div>
      }
      @if (selection(); as selection) {
        @if (bulkActions(); as bulkActions) {
          <app-bulk-bar [count]="selection.selected.length" (cleared)="selection.onChange([])">
            <ng-container [ngTemplateOutlet]="bulkActions" />
          </app-bulk-bar>
        }
      }
      <app-data-table
        [columns]="columns()"
        [rows]="rows()"
        [rowKey]="rowKey()"
        [rowActions]="rowTemplate()"
        [rowLink]="rowLink()"
        [selection]="selection()"
        [sort]="sort()"
        [empty]="empty()"
        (sortChange)="sortChange.emit($event)"
      />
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
export class TableSection<Row extends object> {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly columns = input.required<readonly ColumnConfig[]>();
  readonly rows = input.required<readonly Row[]>();
  readonly rowKey = input.required<(row: Row) => string>();
  /** Where a row leads (rowLink). */
  readonly rowLink = input<(row: Row) => UrlTree>();
  readonly empty = input<string>();
  readonly selection = input<SelectionState | null>(null);
  readonly sort = input<SortState | null>();
  readonly sortChange = output<SortState>();
  /** Menu of the columns that can be shown or hidden. */
  readonly columnToggle = input<{ columns: readonly ColumnChoice[]; onToggle: (field: string) => void }>();
  /** Search box of the design (section search), above the collection: what is searched lives in the URL. */
  readonly search = input<SearchBoxConfig>();
  readonly pagination = input<PageState>();
  /** Endless collection (pagination: infinite): the end that loads the next page. */
  readonly more = input<MoreState>();

  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly filters = contentChild<TemplateRef<unknown>>('filters', { descendants: false });
  protected readonly bulkActions = contentChild<TemplateRef<unknown>>('bulkActions', { descendants: false });
  private readonly rowSlot = contentChild<RowActions<Row>>(RowActions, { descendants: false });
  protected readonly rowTemplate = computed(() => this.rowSlot()?.template);
}
