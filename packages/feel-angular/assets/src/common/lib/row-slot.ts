import { Directive, TemplateRef, inject, input } from '@angular/core';

export interface RowContext<Row> {
  $implicit: Row;
}

/**
 * The buttons of each row of a collection (rowActions), typed with its rows:
 * `<ng-template [appRowActions]="section.rows" let-row>…</ng-template>`.
 */
@Directive({ selector: 'ng-template[appRowActions]' })
export class RowActions<Row extends object> {
  readonly appRowActions = input.required<readonly Row[]>();
  readonly template = inject<TemplateRef<RowContext<Row>>>(TemplateRef);

  static ngTemplateContextGuard<Row extends object>(_directive: RowActions<Row>, _context: unknown): _context is RowContext<Row> {
    return true;
  }
}

/** The template rowActions as a collection component takes it. */
export type RowTemplate<Row> = TemplateRef<RowContext<Row>>;
