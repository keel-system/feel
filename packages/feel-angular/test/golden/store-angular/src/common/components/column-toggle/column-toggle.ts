import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { uniqueId } from '../../lib/id';
import { messages } from '../../messages';
import type { ColumnChoice } from '../../sections/section-types';
import { type ColumnToggleVariants, columnToggleVariants } from './column-toggle.variants';

/** The toggleable columns of a table, one checkbox each, behind a button. */
@Component({
  selector: 'app-column-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="relative">
      <button type="button" [class]="classes()" [attr.aria-expanded]="open()" [attr.aria-controls]="id" (click)="open.set(!open())">
        {{ messages.columns }}
      </button>
      @if (open()) {
        <ul [id]="id" class="menu absolute end-0 z-20 mt-1 w-56 rounded-box bg-base-100 shadow-sm">
          @for (column of columns(); track column.field) {
            <li>
              <label class="flex items-center gap-2">
                <input type="checkbox" class="checkbox checkbox-sm" [checked]="column.visible" (change)="toggled.emit(column.field)" />
                {{ column.label }}
              </label>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ColumnToggle {
  readonly columns = input.required<readonly ColumnChoice[]>();
  readonly appearance = input<ColumnToggleVariants['appearance']>();
  readonly size = input<ColumnToggleVariants['size']>();
  /** The field of the column to show or hide. */
  readonly toggled = output<string>();

  protected readonly messages = messages;
  protected readonly id = uniqueId('columns');
  protected readonly open = signal(false);
  protected readonly classes = computed(() => columnToggleVariants({ appearance: this.appearance(), size: this.size() }));
}
