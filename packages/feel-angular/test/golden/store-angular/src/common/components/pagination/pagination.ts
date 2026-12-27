import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { messages } from '../../messages';
import { type PaginationVariants, paginationVariants } from './pagination.variants';

/** Where a paged collection is and how it moves. */
export interface PageState {
  page: number;
  pageCount?: number | null;
  hasNext?: boolean;
  /** Records in all the pages, when the operation returns it: what a "1-12 of 35" reads. */
  total?: number;
  /** Records per page: the range shown is (page - 1) * pageSize + 1 to min(page * pageSize, total). */
  pageSize?: number;
  onPageChange: (page: number) => void;
}

@Component({
  selector: 'app-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <nav class="join" [attr.aria-label]="messages.pagination">
      <button type="button" [class]="item()" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">{{ messages.previous }}</button>
      <span class="btn-disabled" [class]="item()" aria-current="page">{{ pageCount() ? page() + ' / ' + pageCount() : page() }}</span>
      <button type="button" [class]="item()" [disabled]="!next()" (click)="pageChange.emit(page() + 1)">{{ messages.next }}</button>
    </nav>
  `,
})
export class Pagination {
  /** Current page, from 1. */
  readonly page = input.required<number>();
  /** Known total, when the operation returns it; otherwise hasNext decides. */
  readonly pageCount = input<number | null>();
  readonly hasNext = input<boolean>();
  readonly size = input<PaginationVariants['size']>();
  readonly pageChange = output<number>();

  protected readonly messages = messages;
  protected readonly next = computed(() => this.hasNext() ?? this.page() < (this.pageCount() ?? 0));
  protected readonly item = computed(() => paginationVariants({ size: this.size() }));
}
