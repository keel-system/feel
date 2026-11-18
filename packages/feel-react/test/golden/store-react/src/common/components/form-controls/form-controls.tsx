import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';
import type { Option } from '../../sections/section-types';
import {
  checkboxVariants,
  fileInputVariants,
  inputVariants,
  radioVariants,
  rangeVariants,
  ratingVariants,
  selectVariants,
  textareaVariants,
  toggleVariants,
} from './form-controls.variants';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
interface ControlState {
  size?: Size;
  /** Paints the control as invalid; also sets aria-invalid. */
  invalid?: boolean;
}
// ComponentProps (not *HTMLAttributes) so the ref of React Hook Form's register() reaches the element.
type InputProps = Omit<ComponentProps<'input'>, 'size'> & ControlState;

export function Input({ size, invalid, className, ...props }: InputProps) {
  return <input className={cn(inputVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Textarea({ size, invalid, className, ...props }: ComponentProps<'textarea'> & ControlState) {
  return <textarea className={cn(textareaVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Select({
  size,
  invalid,
  className,
  options,
  placeholder,
  ...props
}: Omit<ComponentProps<'select'>, 'size'> & ControlState & { options: readonly Option[]; placeholder?: string }) {
  return (
    <select className={cn(selectVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Checkbox({ size, invalid, className, ...props }: InputProps) {
  return <input type="checkbox" className={cn(checkboxVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Toggle({ size, invalid, className, ...props }: InputProps) {
  return <input type="checkbox" className={cn(toggleVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function Range({ size, invalid, className, ...props }: InputProps) {
  return <input type="range" className={cn(rangeVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

export function FileInput({ size, invalid, className, ...props }: InputProps) {
  return <input type="file" className={cn(fileInputVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props} />;
}

/** Radios of one field; `props` (register(name) of React Hook Form) go to every radio. */
export function RadioGroup({ size, invalid, options, ...props }: InputProps & { options: readonly Option[] }) {
  return (
    <div className="flex flex-wrap gap-4">
      {options.map((option) => (
        <label key={option.value} className="flex items-center gap-2">
          <input type="radio" value={option.value} className={radioVariants({ size, invalid })} {...props} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

/** 1..stars as radios. */
export function Rating({ size, stars = 5, label, ...props }: InputProps & { stars?: number; label: string }) {
  return (
    <div className={ratingVariants({ size })} role="radiogroup" aria-label={label}>
      {Array.from({ length: stars }, (_, index) => (
        <input key={index} type="radio" value={index + 1} className="mask mask-star-2 bg-warning" aria-label={`${index + 1}`} {...props} />
      ))}
    </div>
  );
}
