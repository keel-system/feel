import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink, type UrlTree } from '@angular/router';
import { fieldValue } from '../../lib/record';
import type { RowTemplate } from '../../lib/row-slot';
import { messages } from '../../messages';
import type { ColumnConfig, SelectionState, SortState } from '../../sections/section-types';
import { EmptyState } from '../empty-state/empty-state';
import { FormattedValue } from '../formatted-value/formatted-value';
import { type DataTableVariants, dataTableVariants } from './data-table.variants';

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, FormattedValue, NgTemplateOutlet, RouterLink],
  host: { class: 'contents' },
  template: `
    @if (rows().length === 0) {
      <app-empty-state [message]="empty() ?? messages.empty" />
    } @else {
      <div class="overflow-x-auto">
        <table [class]="classes()">
          @if (caption()) {
            <caption class="sr-only">{{ caption() }}</caption>
          }
          <thead>
            <tr>
              @if (selection(); as selection) {
                <th scope="col" class="w-0">
                  @if (selection.mode === 'multiple') {
                    <input type="checkbox" class="checkbox checkbox-sm" [attr.aria-label]="messages.selectAll" [checked]="allSelected()" (change)="selectAll()" />
                  } @else {
                    <span class="sr-only">{{ messages.selectRow }}</span>
                  }
                </th>
              }
              @for (column of columns(); track column.field) {
                <th scope="col" [class]="align[column.align ?? 'start']" [attr.aria-sort]="sortOf(column.field)">
                  @if (column.sortable && sort() !== undefined) {
                    <button type="button" class="btn btn-ghost btn-xs" (click)="toggle(column.field)">{{ column.label }}</button>
                  } @else {
                    {{ column.label }}
                  }
                </th>
              }
              @if (rowActions()) {
                <th scope="col"><span class="sr-only">{{ messages.actions }}</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track rowKey()(row)) {
              <tr [class]="rowLink() ? 'hover relative' : ''">
                @if (selection(); as selection) {
                  <td class="relative z-10">
                    <input
                      type="checkbox"
                      class="checkbox checkbox-sm"
                      [attr.aria-label]="messages.selectRow"
                      [checked]="selection.selected.includes(rowKey()(row))"
                      (change)="select(rowKey()(row))"
                    />
                  </td>
                }
                @for (column of columns(); track column.field) {
                  <td [class]="align[column.align ?? 'start']">
                    @if ($first && rowLink(); as link) {
                      <a class="link link-hover after:absolute after:inset-0" [routerLink]="link(row)">
                        <app-formatted-value [value]="fieldValue(row, column.field)" [format]="column.format" />
                      </a>
                    } @else {
                      <app-formatted-value [value]="fieldValue(row, column.field)" [format]="column.format" />
                    }
                  </td>
                }
                @if (rowActions(); as actions) {
                  <td>
                    <div class="relative z-10 flex justify-end gap-2">
                      <ng-container [ngTemplateOutlet]="actions" [ngTemplateOutletContext]="{ $implicit: row }" />
                    </div>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class DataTable<Row extends object> {
  readonly columns = input.required<readonly ColumnConfig[]>();
  readonly rows = input.required<readonly Row[]>();
  readonly rowKey = input.required<(row: Row) => string>();
  /** Buttons of each row (rowActions). */
  readonly rowActions = input<RowTemplate<Row>>();
  /** Where a row leads (rowLink): its first cell is a link that stretches over the whole row. */
  readonly rowLink = input<(row: Row) => UrlTree>();
  /** Rows that can be selected (selection): a checkbox each, and one for all of them with mode multiple. */
  readonly selection = input<SelectionState | null>(null);
  /** The order shown (null: none). Without this input the headers do not sort. */
  readonly sort = input<SortState | null>();
  readonly sortChange = output<SortState>();
  readonly empty = input<string>();
  readonly caption = input<string>();
  readonly size = input<DataTableVariants['size']>();
  readonly zebra = input<DataTableVariants['zebra']>();

  protected readonly messages = messages;
  protected readonly align = ALIGN;
  protected readonly fieldValue = fieldValue;
  protected readonly classes = computed(() => dataTableVariants({ size: this.size(), zebra: this.zebra() }));
  private readonly keys = computed(() => this.rows().map(this.rowKey()));
  protected readonly allSelected = computed(() => {
    const selected = this.selection()?.selected ?? [];
    return this.keys().every((key) => selected.includes(key));
  });

  protected sortOf(field: string): 'ascending' | 'descending' | null {
    const sort = this.sort();
    if (sort?.field !== field) return null;
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  }

  protected toggle(field: string): void {
    const sort = this.sort();
    this.sortChange.emit({ field, direction: sort?.field === field && sort.direction === 'asc' ? 'desc' : 'asc' });
  }

  protected selectAll(): void {
    this.selection()?.onChange(this.allSelected() ? [] : this.keys());
  }

  protected select(key: string): void {
    const selection = this.selection();
    if (!selection) return;
    const on = selection.selected.includes(key);
    if (selection.mode === 'single') selection.onChange(on ? [] : [key]);
    else selection.onChange(on ? selection.selected.filter((one) => one !== key) : [...selection.selected, key]);
  }
}
