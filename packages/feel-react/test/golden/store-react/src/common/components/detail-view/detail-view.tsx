import { cn } from '../../lib/cn';
import { fieldValue } from '../../lib/record';
import type { DisplayField } from '../../sections/section-types';
import { FormattedValue } from '../formatted-value/formatted-value';
import { detailViewVariants, type DetailViewVariants } from './detail-view.variants';

export interface DetailViewProps extends DetailViewVariants {
  fields: readonly DisplayField[];
  record: object;
}

export function DetailView({ fields, record, columns }: DetailViewProps) {
  return (
    <dl className={cn(detailViewVariants({ columns }))}>
      {fields.map((field) => (
        <div key={field.name}>
          <dt className={field.labelHidden ? 'sr-only' : 'text-sm text-base-content/70'}>{field.label}</dt>
          <dd className="font-medium">
            <FormattedValue value={fieldValue(record, field.name)} format={field.format} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
