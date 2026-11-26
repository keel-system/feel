import { useId, useState } from 'react';
import { messages } from '../../messages';
import type { ColumnChoice } from '../../sections/section-types';
import { columnToggleVariants, type ColumnToggleVariants } from './column-toggle.variants';

export interface ColumnToggleProps extends ColumnToggleVariants {
  columns: readonly ColumnChoice[];
  onToggle: (field: string) => void;
}

/** The toggleable columns of a table, one checkbox each, behind a button. */
export function ColumnToggle({ columns, onToggle, appearance, size }: ColumnToggleProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="relative">
      <button type="button" className={columnToggleVariants({ appearance, size })} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {messages.columns}
      </button>
      {open ? (
        <ul id={id} className="menu absolute end-0 z-20 mt-1 w-56 rounded-box bg-base-100 shadow-sm">
          {columns.map((column) => (
            <li key={column.field}>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="checkbox checkbox-sm" checked={column.visible} onChange={() => onToggle(column.field)} />
                {column.label}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
