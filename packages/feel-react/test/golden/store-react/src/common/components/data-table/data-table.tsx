import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { fieldValue } from '../../lib/record';
import { messages } from '../../messages';
import type { ColumnConfig, SelectionState, SortState } from '../../sections/section-types';
import { EmptyState } from '../empty-state/empty-state';
import { FormattedValue } from '../formatted-value/formatted-value';
import { dataTableVariants, type DataTableVariants } from './data-table.variants';

export interface DataTableProps<Row extends object> extends DataTableVariants {
  columns: readonly ColumnConfig[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Buttons of each row (rowActions). */
  rowActions?: (row: Row) => ReactNode;
  /** Where a row leads (rowLink): wraps its first cell in a link that stretches over the whole row. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  /** Rows that can be selected (selection): a checkbox each, and one for all of them with mode multiple. */
  selection?: SelectionState | null;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  empty?: ReactNode;
  caption?: ReactNode;
}

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

export function DataTable<Row extends object>({ columns, rows, rowKey, rowActions, rowLink, selection, sort, onSortChange, empty, caption, size, zebra }: DataTableProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  const toggle = (field: string) =>
    onSortChange?.({ field, direction: sort?.field === field && sort.direction === 'asc' ? 'desc' : 'asc' });
  const keys = rows.map(rowKey);
  const allSelected = Boolean(selection) && keys.every((key) => selection?.selected.includes(key));
  const select = (key: string) => {
    if (!selection) return;
    const on = selection.selected.includes(key);
    if (selection.mode === 'single') selection.onChange(on ? [] : [key]);
    else selection.onChange(on ? selection.selected.filter((k) => k !== key) : [...selection.selected, key]);
  };
  return (
    <div className="overflow-x-auto">
      <table className={cn(dataTableVariants({ size, zebra }))}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {selection ? (
              <th scope="col" className="w-0">
                {selection.mode === 'multiple' ? (
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    aria-label={messages.selectAll}
                    checked={allSelected}
                    onChange={() => selection.onChange(allSelected ? [] : keys)}
                  />
                ) : (
                  <span className="sr-only">{messages.selectRow}</span>
                )}
              </th>
            ) : null}
            {columns.map((column) => (
              <th
                key={column.field}
                scope="col"
                className={ALIGN[column.align ?? 'start']}
                aria-sort={sort?.field === column.field ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {column.sortable && onSortChange ? (
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => toggle(column.field)}>
                    {column.label}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
            {rowActions ? (
              <th scope="col">
                <span className="sr-only">{messages.actions}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={rowLink ? 'hover relative' : undefined}>
              {selection ? (
                <td className="relative z-10">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    aria-label={messages.selectRow}
                    checked={selection.selected.includes(rowKey(row))}
                    onChange={() => select(rowKey(row))}
                  />
                </td>
              ) : null}
              {columns.map((column, index) => {
                const value = <FormattedValue value={fieldValue(row, column.field)} format={column.format} />;
                return (
                  <td key={column.field} className={ALIGN[column.align ?? 'start']}>
                    {rowLink && index === 0 ? rowLink(row, value) : value}
                  </td>
                );
              })}
              {rowActions ? (
                <td>
                  <div className="relative z-10 flex justify-end gap-2">{rowActions(row)}</div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
