import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { fieldValue, textOf } from '../../lib/record';
import { messages } from '../../messages';
import type { ColumnConfig, SelectionState, SortState } from '../../sections/section-types';
import { EmptyState } from '../empty-state/empty-state';
import { Checkbox } from '../form-controls/form-controls';
import { FormattedValue } from '../formatted-value/formatted-value';
import { dataTableItemVariants, dataTableVariants, type DataTableVariants } from './data-table.variants';

export interface DataTableProps<Row extends object> extends DataTableVariants {
  columns: readonly ColumnConfig[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Buttons of each row (rowActions). */
  rowActions?: (row: Row) => ReactNode;
  /** Where a row leads (rowLink): wraps its title, e.g. <Link href={…} asChild><Pressable>{content}</Pressable></Link>. */
  rowLink?: (row: Row, content: ReactNode) => ReactNode;
  /** Rows that can be selected (selection): a checkbox each, and one for all of them with mode multiple. */
  selection?: SelectionState | null;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  empty?: ReactNode;
  caption?: ReactNode;
}

const ARROW = { asc: '↑', desc: '↓' } as const;

/**
 * A table on a phone: one card per row. The first visible column is its title; the others are label / value
 * pairs. The sortable columns become a bar of chips above the cards.
 */
export function DataTable<Row extends object>({ columns, rows, rowKey, rowActions, rowLink, selection, sort, onSortChange, empty, caption, size }: DataTableProps<Row>) {
  if (rows.length === 0) return <EmptyState message={empty ?? messages.empty} />;
  const visible = columns.filter((column) => !column.hidden);
  const [titleColumn, ...rest] = visible;
  const sortable = visible.filter((column) => column.sortable);
  const keys = rows.map(rowKey);
  const toggleSort = (field: string) => onSortChange?.({ field, direction: sort?.field === field && sort.direction === 'asc' ? 'desc' : 'asc' });
  const all = selection ? keys.length > 0 && keys.every((key) => selection.selected.includes(key)) : false;
  return (
    <View className={dataTableVariants({ size })}>
      {caption ? <Text className="text-sm text-base-content/70">{caption}</Text> : null}
      {sortable.length > 0 && onSortChange ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {sortable.map((column) => {
            const active = sort?.field === column.field;
            return (
              <Pressable
                key={column.field}
                role="button"
                aria-label={column.label}
                aria-selected={active}
                onPress={() => toggleSort(column.field)}
                className={cn('flex-row items-center gap-1 rounded-selector border px-3 py-1.5', active ? 'border-primary bg-primary/10' : 'border-base-300')}
              >
                <Text className={cn('text-sm', active ? 'font-semibold text-primary' : 'text-base-content')}>{column.label}</Text>
                {active && sort ? <Text className="text-sm text-primary">{ARROW[sort.direction]}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {selection?.mode === 'multiple' ? (
        <Checkbox value={all} aria-label={messages.selectAll} onChange={(on) => selection.onChange(on ? keys : [])}>
          {messages.selectAll}
        </Checkbox>
      ) : null}
      {rows.map((row, index) => {
        const key = keys[index] ?? String(index);
        const title = titleColumn ? (
          <FormattedValue value={fieldValue(row, titleColumn.field)} format={titleColumn.format} className="text-base font-semibold text-base-content" />
        ) : null;
        const picked = selection?.selected.includes(key) ?? false;
        return (
          <View key={key} role="listitem" className={dataTableItemVariants({ size })}>
            <View className="flex-row items-center gap-3">
              {selection ? (
                <Checkbox
                  value={picked}
                  aria-label={`${messages.selectRow} ${titleColumn ? textOf(fieldValue(row, titleColumn.field)) : key}`}
                  onChange={(on) =>
                    selection.onChange(
                      selection.mode === 'single' ? (on ? [key] : []) : on ? [...selection.selected, key] : selection.selected.filter((k) => k !== key),
                    )
                  }
                />
              ) : null}
              <View className="flex-1">{rowLink ? rowLink(row, title) : title}</View>
            </View>
            {rest.map((column) => (
              <View key={column.field} className="flex-row items-center justify-between gap-3">
                <Text className="text-sm text-base-content/70">{column.label}</Text>
                <FormattedValue
                  value={fieldValue(row, column.field)}
                  format={column.format}
                  className={cn('shrink text-sm text-base-content', column.align === 'start' ? 'text-left' : 'text-right')}
                />
              </View>
            ))}
            {rowActions ? <View className="flex-row flex-wrap justify-end gap-2 pt-1">{rowActions(row)}</View> : null}
          </View>
        );
      })}
    </View>
  );
}
