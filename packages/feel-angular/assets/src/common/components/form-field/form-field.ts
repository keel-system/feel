import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';
import { type FormFieldVariants, formFieldVariants } from './form-field.variants';

/** The label, the help and the error of a control, which goes inside. */
@Component({
  selector: 'app-form-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  host: { class: 'contents' },
  template: `
    <ng-template #control><ng-content /></ng-template>
    <ng-template #name>{{ label() }}@if (required()) {<span aria-hidden="true"> *</span>}</ng-template>
    <ng-template #hint>
      @if (error()) {
        <p [id]="controlId() + '-error'" class="label text-error">{{ error() }}</p>
      } @else if (help()) {
        <p [id]="controlId() + '-help'" class="label">{{ help() }}</p>
      }
    </ng-template>
    @if (group()) {
      <fieldset [class]="classes()">
        @if (label()) {
          <legend class="fieldset-legend"><ng-container [ngTemplateOutlet]="name" /></legend>
        }
        <ng-container [ngTemplateOutlet]="control" />
        <ng-container [ngTemplateOutlet]="hint" />
      </fieldset>
    } @else {
      <div [class]="classes()">
        @if (label()) {
          <label [attr.for]="controlId()" class="fieldset-legend"><ng-container [ngTemplateOutlet]="name" /></label>
        }
        <ng-container [ngTemplateOutlet]="control" />
        <ng-container [ngTemplateOutlet]="hint" />
      </div>
    }
  `,
})
export class FormField {
  /** id of the control the label points to. */
  readonly controlId = input.required<string>();
  readonly label = input<string>();
  readonly help = input<string>();
  readonly error = input<string | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  /** Several controls for one value (radios, rating): fieldset + legend instead of label. */
  readonly group = input(false, { transform: booleanAttribute });
  readonly layout = input<FormFieldVariants['layout']>();

  protected readonly classes = computed(() => formFieldVariants({ layout: this.layout() }));
}
