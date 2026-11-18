import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { Badge } from '../badge/badge';

/** One value rendered by its format (columns, detail fields). */
export function FormattedValue({ value, format = 'text' }: { value: unknown; format?: Format | undefined }) {
  if (value === null || value === undefined || value === '') return <span className="text-base-content/50">—</span>;
  switch (format) {
    case 'badge':
      return <Badge>{formatValue(value, format)}</Badge>;
    case 'image':
      return <img className="size-10 rounded-box object-cover" src={String(value)} alt="" loading="lazy" />;
    case 'link':
      return (
        <a className="link link-primary" href={String(value)} target="_blank" rel="noreferrer">
          {String(value)}
        </a>
      );
    case 'email':
      return (
        <a className="link" href={`mailto:${String(value)}`}>
          {String(value)}
        </a>
      );
    default:
      return <>{formatValue(value, format)}</>;
  }
}
