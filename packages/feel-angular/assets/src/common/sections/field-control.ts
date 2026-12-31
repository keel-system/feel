import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FormField as Bound } from '@angular/forms/signals';
import { Button } from '../components/button/button';
import { Checkbox, Combobox, FileUpload, Input, MultiSelect, RadioGroup, Range, Rating, Select, Textarea, Toggle } from '../components/form-controls/form-controls';
import { FormField } from '../components/form-field/form-field';
import type { FormHandle } from '../lib/form';
import { messages } from '../messages';
import type { FieldConfig } from './section-types';

/**
 * One field of the design: its control with label, help and error; a group of fields; or the rows of a repeater.
 * Which fields are disabled or read-only is part of the form (form.describe), not of the template.
 */
@Component({
  selector: 'app-field-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Bound, Button, Checkbox, Combobox, FileUpload, FormField, Input, MultiSelect, RadioGroup, Range, Rating, Select, Textarea, Toggle],
  host: { class: 'contents' },
  template: `
    @let config = field();
    @switch (config.widget) {
      @case ('group') {
        <app-form-field [controlId]="id()" [label]="config.label" [help]="config.help" group>
          @for (child of config.fields ?? []; track child.name) {
            <app-field-control [form]="form()" [field]="child" [name]="child.name" [formId]="formId()" />
          }
        </app-form-field>
      }
      @case ('repeater') {
        <app-form-field [controlId]="id()" [label]="config.label" [help]="config.help" [error]="error()" [required]="config.required ?? false" group>
          @for (row of rows(); track row; let index = $index) {
            <fieldset [attr.aria-label]="config.label + ' ' + (index + 1)" class="flex flex-wrap items-end gap-3 rounded-box border border-base-300 p-3">
              @for (child of config.fields ?? []; track child.name) {
                <app-field-control [form]="form()" [field]="child" [name]="name() + '.' + index + '.' + child.name" [formId]="formId()" />
              }
              <button appButton size="sm" appearance="outline" [disabled]="config.disabled ?? false" (click)="remove(index)">{{ messages.remove }}</button>
            </fieldset>
          }
          <div>
            <button appButton size="sm" [disabled]="full() || (config.disabled ?? false)" (click)="add()">{{ messages.add }}</button>
          </div>
        </app-form-field>
      }
      @case ('hidden') {
        <input type="hidden" [formField]="text()" />
      }
      @default {
        <app-form-field [controlId]="id()" [label]="config.label" [help]="config.help" [error]="error()" [required]="config.required ?? false" [group]="grouped()">
          @switch (config.widget) {
            @case ('textarea') {
              <textarea appTextarea [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [attr.placeholder]="config.placeholder || null" [formField]="text()"></textarea>
            }
            @case ('select') {
              <select appSelect [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [options]="config.options ?? []" [placeholder]="config.placeholder ?? ''" [formField]="text()"></select>
            }
            @case ('multiselect') {
              <app-multi-select [controlId]="id()" [mandatory]="config.required ?? false" [hasError]="wrong()" [describedBy]="hint()" [options]="config.options ?? []" [formField]="list()" />
            }
            @case ('combobox') {
              <app-combobox
                [controlId]="id()"
                [hasError]="wrong()"
                [describedBy]="hint()"
                [mandatory]="config.required ?? false"
                [options]="config.options ?? []"
                [search]="config.onSearch"
                [placeholder]="config.placeholder"
                [formField]="text()"
              />
            }
            @case ('daterange') {
              <div class="flex flex-wrap items-center gap-2">
                <input appInput type="date" [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [formField]="part('from')" />
                <input appInput type="date" [id]="id() + '-to'" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [attr.aria-label]="config.label + ' ' + messages.until" [formField]="part('to')" />
              </div>
            }
            @case ('checkbox') {
              <input appCheckbox type="checkbox" [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [formField]="flag()" />
            }
            @case ('toggle') {
              <input appToggle type="checkbox" [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [formField]="flag()" />
            }
            @case ('radio') {
              <app-radio-group [controlId]="id()" [mandatory]="config.required ?? false" [hasError]="wrong()" [options]="config.options ?? []" [label]="config.label" [formField]="text()" />
            }
            @case ('rating') {
              <app-rating [controlId]="id()" [mandatory]="config.required ?? false" [label]="config.label" [formField]="text()" />
            }
            @case ('range') {
              <input appRange type="range" [id]="id()" [hasError]="wrong()" [attr.aria-describedby]="hint()" [formField]="text()" />
            }
            @case ('file') {
              <app-file-upload
                [controlId]="id()"
                [hasError]="wrong()"
                [describedBy]="hint()"
                [mandatory]="config.required ?? false"
                [accept]="config.accept"
                [maxSize]="config.maxSize"
                [multiple]="config.multiple ?? false"
                [upload]="config.upload"
                [formField]="any()"
              />
            }
            @default {
              <input appInput [type]="type()" [id]="id()" [attr.aria-required]="config.required || null" [hasError]="wrong()" [attr.aria-describedby]="hint()" [attr.placeholder]="config.placeholder || null" [formField]="text()" />
            }
          }
        </app-form-field>
      }
    }
  `,
})
export class FieldControl {
  // Only what every form has: the fields are read by their name, the schema checks the values.
  readonly form = input.required<Pick<FormHandle, 'error' | 'field'>>();
  readonly field = input.required<FieldConfig>();
  /** Path of the value: the field name, or <repeater>.<row>.<name> in a row. */
  readonly name = input.required<string>();
  readonly formId = input.required<string>();

  protected readonly messages = messages;
  protected readonly id = computed(() => `${this.formId()}-${this.name()}`);
  protected readonly error = computed(() => this.form().error(this.name(), this.field().widget === 'daterange'));
  protected readonly wrong = computed(() => this.error() !== null);
  protected readonly hint = computed(() => (this.wrong() ? `${this.id()}-error` : this.field().help ? `${this.id()}-help` : null));
  protected readonly grouped = computed(() => this.field().widget === 'radio' || this.field().widget === 'rating');
  /** HTML input type of a field; datetime is datetime-local. */
  protected readonly type = computed(() => {
    const type = this.field().type ?? 'text';
    return type === 'datetime' ? 'datetime-local' : type;
  });

  protected readonly text = computed(() => this.form().field<string>(this.name()));
  protected readonly flag = computed(() => this.form().field<boolean>(this.name()));
  protected readonly list = computed(() => this.form().field<string[]>(this.name()));
  protected readonly any = computed(() => this.form().field(this.name()));
  protected readonly rows = computed(() => [...this.form().field<Record<string, unknown>[]>(this.name())]);
  protected readonly full = computed(() => this.rows().length >= (this.field().max ?? Infinity));

  protected part(key: 'from' | 'to') {
    return this.form().field<string>(`${this.name()}.${key}`);
  }

  protected add(): void {
    this.changeRows((rows) => [...rows, { ...this.field().row }]);
  }

  protected remove(index: number): void {
    this.changeRows((rows) => rows.filter((_, at) => at !== index));
  }

  private changeRows(change: (rows: Record<string, unknown>[]) => Record<string, unknown>[]): void {
    const state = this.form().field<Record<string, unknown>[]>(this.name())();
    state.value.update(change);
    state.markAsDirty();
  }
}
