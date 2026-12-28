import { cn } from '../../lib/cn';
import { formatValue } from '../../lib/format';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { statGridVariants, type StatGridVariants } from './stat-grid.variants';

export interface StatGridProps extends StatGridVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function StatGrid({ fields, record, direction }: StatGridProps) {
  return (
    <div className={cn(statGridVariants({ direction }))}>
      {fields.map((field) => (
        <div key={field.name} className="stat">
          <div className={field.labelHidden ? 'sr-only' : 'stat-title'}>{field.label}</div>
          <div className="stat-value">{formatValue(fieldValue(record, field.name), field.format)}</div>
          {field.help ? <div className="stat-desc">{field.help}</div> : null}
        </div>
      ))}
    </div>
  );
}
