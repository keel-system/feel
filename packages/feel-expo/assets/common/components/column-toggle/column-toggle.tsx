import { useState } from 'react';
import { View } from 'react-native';
import { messages } from '../../messages';
import type { ColumnChoice } from '../../sections/section-types';
import { Button } from '../button/button';
import { Checkbox } from '../form-controls/form-controls';
import { Modal } from '../modal/modal';
import { columnToggleVariants, type ColumnToggleVariants } from './column-toggle.variants';

export interface ColumnToggleProps extends ColumnToggleVariants {
  columns: readonly ColumnChoice[];
  onToggle: (field: string) => void;
}

/** The toggleable columns of a table, one checkbox each, in a bottom sheet behind a button. */
export function ColumnToggle({ columns, onToggle, size }: ColumnToggleProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" aria-expanded={open} onPress={() => setOpen(true)}>
        {messages.columns}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={messages.columns}
        position="bottom"
        actions={<Button onPress={() => setOpen(false)}>{messages.done}</Button>}
      >
        <View className={columnToggleVariants({ size })}>
          {columns.map((column) => (
            <Checkbox key={column.field} value={column.visible} aria-label={column.label} onChange={() => onToggle(column.field)}>
              {column.label}
            </Checkbox>
          ))}
        </View>
      </Modal>
    </>
  );
}
