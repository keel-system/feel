import { useState, type ComponentProps, type KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import type { Option } from '../../sections/section-types';
import {
  checkboxVariants,
  comboboxVariants,
  fileInputVariants,
  inputVariants,
  multiSelectVariants,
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

/** Several values of a list (multiselect): register(name) of React Hook Form reads them as an array. */
export function MultiSelect({
  size,
  invalid,
  className,
  options,
  ...props
}: Omit<ComponentProps<'select'>, 'size' | 'multiple'> & ControlState & { options: readonly Option[] }) {
  return (
    <select multiple className={cn(multiSelectVariants({ size, invalid }), className)} aria-invalid={invalid || undefined} {...props}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export interface ComboboxProps extends ControlState {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: readonly Option[];
  /** The options come from a search: called with what is typed (the section hook debounces it). Without it, the options are filtered here. */
  onSearch?: ((term: string) => void) | undefined;
  disabled?: boolean | undefined;
  placeholder?: string | undefined;
  className?: string;
  'aria-describedby'?: string | undefined;
  'aria-required'?: boolean | undefined;
}

/** A select you type into (combobox): an input with role=combobox and a listbox of role=option. */
export function Combobox({ id, value, onChange, onBlur, options, onSearch, size, invalid, disabled, placeholder, className, 'aria-describedby': describedBy, 'aria-required': required }: ComboboxProps) {
  // What is being typed (null: show the label of the value) and the last option picked (searches replace the options).
  const [text, setText] = useState<string | null>(null);
  const [picked, setPicked] = useState<Option | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = `${id}-options`;
  const shown = onSearch || !text ? options : options.filter((option) => option.label.toLowerCase().includes(text.toLowerCase()));
  const label = picked?.value === value ? picked.label : (options.find((option) => option.value === value)?.label ?? value);
  const pick = (option: Option) => {
    setPicked(option);
    onChange(option.value);
    setText(null);
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const current = shown[active];
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.max(0, Math.min(shown.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && open && current) {
      event.preventDefault();
      pick(current);
    } else if (event.key === 'Escape') setOpen(false);
  };
  return (
    <div className="relative w-full">
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-required={required}
        className={cn(comboboxVariants({ size, invalid }), className)}
        value={text ?? label}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(0);
          onSearch?.(event.target.value);
          if (event.target.value === '') onChange('');
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setText(null);
          onBlur?.();
        }}
        onKeyDown={onKeyDown}
      />
      {open && (shown.length > 0 || text) ? (
        <ul id={listId} role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-box bg-base-100 p-1 shadow-md">
          {shown.length ? (
            shown.map((option, index) => (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === value}
                className={cn('cursor-pointer rounded-field px-3 py-2', index === active && 'bg-base-200')}
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(option);
                }}
              >
                {option.label}
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-base-content/60">{messages.noOptions}</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

export interface FileUploadProps extends ControlState {
  id: string;
  /** What the form holds: the File(s), or the reference(s) the upload returned. */
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  accept?: string | undefined;
  /** Largest size of each file, in bytes: a larger one is refused here, before any upload. */
  maxSize?: number | undefined;
  multiple?: boolean | undefined;
  /** Uploads one file on its own (with progress) and resolves its reference; without it the File stays in the form. */
  upload?: ((file: File, onProgress: (fraction: number) => void) => Promise<string>) | undefined;
  disabled?: boolean | undefined;
  'aria-describedby'?: string | undefined;
  'aria-required'?: boolean | undefined;
}

/** A file input: checks the size, uploads with a progress bar when the design uploads on its own, then shows the name. */
export function FileUpload({ id, value, onChange, onBlur, accept, maxSize, multiple, upload, size, invalid, disabled, 'aria-describedby': describedBy, 'aria-required': required }: FileUploadProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (files: File[]) => {
    setProblem(null);
    if (!files.length) return;
    if (maxSize !== undefined && files.some((file) => file.size > maxSize)) {
      setProblem(messages.tooLarge);
      return;
    }
    if (!upload) {
      setNames(files.map((file) => file.name));
      onChange(multiple ? files : files[0]);
      return;
    }
    setProgress(0);
    try {
      const references: string[] = [];
      for (const file of files) references.push(await upload(file, setProgress));
      setNames(files.map((file) => file.name));
      onChange(multiple ? references : references[0]);
    } catch {
      setProblem(messages.uploadFailed);
    } finally {
      setProgress(null);
    }
  };
  const shown = names.length ? names.join(', ') : typeof value === 'string' ? value : '';
  return (
    <div className="flex flex-col gap-1">
      <input
        id={id}
        type="file"
        className={fileInputVariants({ size, invalid: invalid || problem !== null })}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={invalid || problem !== null || undefined}
        aria-busy={progress !== null || undefined}
        aria-describedby={describedBy}
        aria-required={required}
        onBlur={onBlur}
        onChange={(event) => void pick([...(event.target.files ?? [])])}
      />
      {progress !== null ? <progress className="progress progress-primary w-full" value={progress} max={1} /> : null}
      {progress === null && shown ? <span className="text-sm">{shown}</span> : null}
      {problem ? <span className="text-sm text-error">{problem}</span> : null}
    </div>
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

/** Radios of one field, named by its label (role radiogroup, like Rating); `props` (register(name) of React Hook Form) go to every radio. */
export function RadioGroup({ size, invalid, options, label, 'aria-required': required, ...props }: InputProps & { options: readonly Option[]; label: string }) {
  return (
    <div className="flex flex-wrap gap-4" role="radiogroup" aria-label={label} aria-required={required}>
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
export function Rating({ size, stars = 5, label, 'aria-required': required, ...props }: InputProps & { stars?: number; label: string }) {
  return (
    <div className={ratingVariants({ size })} role="radiogroup" aria-label={label} aria-required={required}>
      {Array.from({ length: stars }, (_, index) => (
        <input key={index} type="radio" value={index + 1} className="mask mask-star-2 bg-warning" aria-label={`${index + 1}`} {...props} />
      ))}
    </div>
  );
}
