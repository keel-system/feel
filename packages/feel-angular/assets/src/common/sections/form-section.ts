import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type TemplateRef, contentChild, input } from '@angular/core';
import { Alert } from '../components/alert/alert';
import type { FormHandle } from '../lib/form';
import { uniqueId } from '../lib/id';
import { FieldControl } from './field-control';
import { Section } from './section';
import type { FieldConfig } from './section-types';

/**
 * A form of the design: its fields, the error of the last submit and its buttons (`<ng-template #actions>`, below the
 * fields). What goes above them (the steps of a multi-step form), in `<ng-template #header>`.
 */
@Component({
  selector: 'app-form-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Alert, FieldControl, NgTemplateOutlet, Section],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()">
      <form novalidate class="flex max-w-2xl flex-col gap-2" (submit)="$event.preventDefault(); form().submit(send())">
        @if (header(); as header) {
          <ng-container [ngTemplateOutlet]="header" />
        }
        @if (error()) {
          <app-alert tone="error">{{ error() }}</app-alert>
        }
        @for (field of fields(); track field.name) {
          <app-field-control [form]="form()" [field]="field" [name]="field.name" [formId]="formId" />
        }
        @if (actions(); as actions) {
          <div class="flex flex-wrap justify-end gap-2 pt-2"><ng-container [ngTemplateOutlet]="actions" /></div>
        }
      </form>
    </app-section>
  `,
})
export class FormSection<Values extends object, Output> {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly form = input.required<FormHandle<Values, Output>>();
  readonly fields = input.required<readonly FieldConfig[]>();
  /** What to do with the values, already validated. */
  readonly send = input.required<(values: Output) => unknown>();
  /** Error of the last submit (on.error.alert). */
  readonly error = input<string | null>(null);

  protected readonly formId = uniqueId('form');
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
  protected readonly header = contentChild<TemplateRef<unknown>>('header', { descendants: false });
}
