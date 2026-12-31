import { ChangeDetectionStrategy, Component, Directive, type ElementRef, booleanAttribute, computed, input, model, signal, viewChild } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { uniqueId } from '../../lib/id';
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

/** What every control takes. `hasError` paints it as invalid and sets aria-invalid. */
@Directive({ host: { '[attr.aria-invalid]': 'hasError() || null' } })
abstract class Control {
  readonly size = input<Size>();
  readonly hasError = input(false, { transform: booleanAttribute });
}

/** `<input appInput type="email" [formField]="…" />`: the native element, with the look of the design system. */
@Directive({ selector: 'input[appInput]', host: { '[class]': 'classes()' } })
export class Input extends Control {
  protected readonly classes = computed(() => inputVariants({ size: this.size(), invalid: this.hasError() }));
}

@Directive({ selector: 'textarea[appTextarea]', host: { '[class]': 'classes()' } })
export class Textarea extends Control {
  protected readonly classes = computed(() => textareaVariants({ size: this.size(), invalid: this.hasError() }));
}

@Directive({ selector: 'input[appCheckbox]', host: { type: 'checkbox', '[class]': 'classes()' } })
export class Checkbox extends Control {
  protected readonly classes = computed(() => checkboxVariants({ size: this.size(), invalid: this.hasError() }));
}

@Directive({ selector: 'input[appToggle]', host: { type: 'checkbox', '[class]': 'classes()' } })
export class Toggle extends Control {
  protected readonly classes = computed(() => toggleVariants({ size: this.size(), invalid: this.hasError() }));
}

@Directive({ selector: 'input[appRange]', host: { type: 'range', '[class]': 'classes()' } })
export class Range extends Control {
  protected readonly classes = computed(() => rangeVariants({ size: this.size(), invalid: this.hasError() }));
}

/** `<select appSelect [options]="…" placeholder="Any">`. `selected`: the option chosen when no form holds it. */
@Component({
  selector: 'select[appSelect]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @if (placeholder() !== undefined) {
      <option value="">{{ placeholder() }}</option>
    }
    @for (option of options(); track option.value) {
      <option [value]="option.value" [selected]="option.value === selected()">{{ option.label }}</option>
    }
  `,
})
export class Select extends Control {
  readonly options = input.required<readonly Option[]>();
  readonly placeholder = input<string>();
  readonly selected = input<string>();

  protected readonly classes = computed(() => selectVariants({ size: this.size(), invalid: this.hasError() }));
}

/** Several values of a filter, in a native form: `selected` holds them separated by commas, as the URL does. */
@Component({
  selector: 'select[appFilterSelect]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'classes()' },
  template: `
    @for (option of options(); track option.value) {
      <option [value]="option.value" [selected]="chosen().includes(option.value)">{{ option.label }}</option>
    }
  `,
})
export class FilterSelect {
  readonly options = input.required<readonly Option[]>();
  readonly selected = input('');

  protected readonly chosen = computed(() => this.selected().split(','));
  protected readonly classes = computed(() => multiSelectVariants());
}

/** A control of its own: `[formField]` gives it the value and the disabled state. */
@Directive()
abstract class CustomControl {
  /** The id of the element the label points to. */
  readonly controlId = input(uniqueId('control'));
  readonly size = input<Size>();
  readonly hasError = input(false, { transform: booleanAttribute });
  readonly disabled = input(false);
  /** The id of the text that describes it (its help or its error). */
  readonly describedBy = input<string | null>(null);
  /** Said to a screen reader (aria-required): the asterisk of the label is not read out. */
  readonly mandatory = input(false, { transform: booleanAttribute });

  private readonly control = viewChild<ElementRef<HTMLElement>>('control');

  /** The form moves the focus here when this is its first error. */
  focus(options?: FocusOptions): void {
    this.control()?.nativeElement.focus(options);
  }
}

/** Several values of a list (multiselect). */
@Component({
  selector: 'app-multi-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <select
      #control
      multiple
      [id]="controlId()"
      [class]="classes()"
      [disabled]="disabled()"
      [attr.aria-invalid]="hasError() || null"
      [attr.aria-describedby]="describedBy()"
      [attr.aria-required]="mandatory() || null"
      (change)="pick(control)"
    >
      @for (option of options(); track option.value) {
        <option [value]="option.value" [selected]="value().includes(option.value)">{{ option.label }}</option>
      }
    </select>
  `,
})
export class MultiSelect extends CustomControl implements FormValueControl<string[]> {
  readonly value = model<string[]>([]);
  readonly options = input.required<readonly Option[]>();

  protected readonly classes = computed(() => multiSelectVariants({ size: this.size(), invalid: this.hasError() }));

  protected pick(select: HTMLSelectElement): void {
    this.value.set([...select.selectedOptions].map((option) => option.value));
  }
}

/** A select you type into (combobox): an input with role=combobox and a listbox of role=option. */
@Component({
  selector: 'app-combobox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="relative w-full">
      <input
        #control
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        [id]="controlId()"
        [class]="classes()"
        [value]="shownText()"
        [attr.placeholder]="placeholder() || null"
        [disabled]="disabled()"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId()"
        [attr.aria-activedescendant]="open() && shown()[active()] ? listId() + '-' + active() : null"
        [attr.aria-invalid]="hasError() || null"
        [attr.aria-describedby]="describedBy()"
        [attr.aria-required]="mandatory() || null"
        (input)="type(control.value)"
        (focus)="open.set(true)"
        (blur)="leave()"
        (keydown)="key($event)"
      />
      @if (open() && (shown().length || text())) {
        <ul [id]="listId()" role="listbox" class="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-box bg-base-100 p-1 shadow-md">
          @for (option of shown(); track option.value; let index = $index) {
            <li
              role="option"
              class="cursor-pointer rounded-field px-3 py-2"
              [id]="listId() + '-' + index"
              [class.bg-base-200]="index === active()"
              [attr.aria-selected]="option.value === value()"
              (mousedown)="$event.preventDefault(); pick(option)"
            >
              {{ option.label }}
            </li>
          } @empty {
            <li class="px-3 py-2 text-base-content/60">{{ messages.noOptions }}</li>
          }
        </ul>
      }
    </div>
  `,
})
export class Combobox extends CustomControl implements FormValueControl<string> {
  readonly value = model('');
  readonly options = input.required<readonly Option[]>();
  /** The options come from a search: called with what is typed (the section debounces it). Without it, they are filtered here. */
  readonly search = input<(term: string) => void>();
  readonly placeholder = input<string>();

  protected readonly messages = messages;
  /** What is being typed; null shows the label of the value. */
  protected readonly text = signal<string | null>(null);
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  /** The last option picked: a search replaces the options, and its label must stay. */
  private readonly picked = signal<Option | null>(null);

  protected readonly listId = computed(() => `${this.controlId()}-options`);
  protected readonly classes = computed(() => comboboxVariants({ size: this.size(), invalid: this.hasError() }));
  protected readonly shown = computed(() => {
    const text = this.text()?.toLowerCase();
    return this.search() || !text ? this.options() : this.options().filter((option) => option.label.toLowerCase().includes(text));
  });
  protected readonly shownText = computed(() => {
    const value = this.value();
    const picked = this.picked();
    return this.text() ?? (picked?.value === value ? picked.label : (this.options().find((option) => option.value === value)?.label ?? value));
  });

  protected pick(option: Option): void {
    this.picked.set(option);
    this.value.set(option.value);
    this.text.set(null);
    this.open.set(false);
  }

  protected type(text: string): void {
    this.text.set(text);
    this.open.set(true);
    this.active.set(0);
    this.search()?.(text);
    if (text === '') this.value.set('');
  }

  protected leave(): void {
    this.open.set(false);
    this.text.set(null);
  }

  protected key(event: KeyboardEvent): void {
    const current = this.shown()[this.active()];
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.open.set(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.active.update((index) => Math.max(0, Math.min(this.shown().length - 1, index + step)));
    } else if (event.key === 'Enter' && this.open() && current) {
      event.preventDefault();
      this.pick(current);
    } else if (event.key === 'Escape') this.open.set(false);
  }
}

/** A file input: checks the size, uploads with a progress bar when the design uploads on its own, then shows the name. */
@Component({
  selector: 'app-file-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex flex-col gap-1">
      <input
        #control
        type="file"
        [id]="controlId()"
        [class]="classes()"
        [accept]="accept() ?? ''"
        [multiple]="multiple()"
        [disabled]="disabled()"
        [attr.aria-invalid]="hasError() || problem() !== null || null"
        [attr.aria-busy]="progress() !== null || null"
        [attr.aria-describedby]="describedBy()"
        [attr.aria-required]="mandatory() || null"
        (change)="pick(control.files)"
      />
      @if (progress() !== null) {
        <progress class="progress progress-primary w-full" [value]="progress()" max="1"></progress>
      } @else if (shown()) {
        <span class="text-sm">{{ shown() }}</span>
      }
      @if (problem()) {
        <span class="text-sm text-error">{{ problem() }}</span>
      }
    </div>
  `,
})
export class FileUpload extends CustomControl implements FormValueControl<unknown> {
  /** What the form holds: the File(s), or the reference(s) the upload returned. */
  readonly value = model<unknown>(null);
  readonly accept = input<string>();
  /** Largest size of each file, in bytes: a larger one is refused here, before any upload. */
  readonly maxSize = input<number>();
  readonly multiple = input(false);
  /** Uploads one file on its own (with progress) and resolves its reference; without it the File stays in the form. */
  readonly upload = input<(file: File, onProgress: (fraction: number) => void) => Promise<string>>();

  protected readonly progress = signal<number | null>(null);
  protected readonly problem = signal<string | null>(null);
  private readonly names = signal<string[]>([]);
  protected readonly classes = computed(() => fileInputVariants({ size: this.size(), invalid: this.hasError() || this.problem() !== null }));
  protected readonly shown = computed(() => {
    const value = this.value();
    if (this.names().length) return this.names().join(', ');
    return typeof value === 'string' ? value : '';
  });

  protected async pick(list: FileList | null): Promise<void> {
    const files = [...(list ?? [])];
    const maxSize = this.maxSize();
    const upload = this.upload();
    this.problem.set(null);
    if (!files.length) return;
    if (maxSize !== undefined && files.some((file) => file.size > maxSize)) {
      this.problem.set(messages.tooLarge);
      return;
    }
    if (!upload) {
      this.names.set(files.map((file) => file.name));
      this.value.set(this.multiple() ? files : files[0]);
      return;
    }
    this.progress.set(0);
    try {
      const references: string[] = [];
      for (const file of files) references.push(await upload(file, (fraction) => this.progress.set(fraction)));
      this.names.set(files.map((file) => file.name));
      this.value.set(this.multiple() ? references : references[0]);
    } catch {
      this.problem.set(messages.uploadFailed);
    } finally {
      this.progress.set(null);
    }
  }
}

/** Radios of one field, named by its label (role radiogroup, like Rating). */
@Component({
  selector: 'app-radio-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="flex flex-wrap gap-4" role="radiogroup" [attr.aria-required]="mandatory() || null" [attr.aria-label]="label()">
      @for (option of options(); track option.value) {
        <label class="flex items-center gap-2">
          <input
            #control
            type="radio"
            [name]="controlId()"
            [class]="classes()"
            [value]="option.value"
            [checked]="option.value === value()"
            [disabled]="disabled()"
            (change)="value.set(option.value)"
          />
          <span>{{ option.label }}</span>
        </label>
      }
    </div>
  `,
})
export class RadioGroup extends CustomControl implements FormValueControl<string> {
  readonly value = model('');
  readonly options = input.required<readonly Option[]>();
  readonly label = input.required<string>();

  protected readonly classes = computed(() => radioVariants({ size: this.size(), invalid: this.hasError() }));
}

/** 1..stars as radios. */
@Component({
  selector: 'app-rating',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div role="radiogroup" [attr.aria-required]="mandatory() || null" [class]="classes()" [attr.aria-label]="label()">
      @for (star of values(); track star) {
        <input
          #control
          type="radio"
          class="mask mask-star-2 bg-warning"
          [name]="controlId()"
          [value]="star"
          [checked]="star === value()"
          [disabled]="disabled()"
          [attr.aria-label]="star"
          (change)="value.set(star)"
        />
      }
    </div>
  `,
})
export class Rating extends CustomControl implements FormValueControl<string> {
  readonly value = model('');
  readonly stars = input(5);
  readonly label = input.required<string>();

  protected readonly values = computed(() => Array.from({ length: this.stars() }, (_, index) => String(index + 1)));
  protected readonly classes = computed(() => ratingVariants({ size: this.size() }));
}
