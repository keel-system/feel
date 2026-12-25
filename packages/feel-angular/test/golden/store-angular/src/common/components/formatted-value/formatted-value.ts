import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatValue } from '../../lib/format';
import type { Format } from '../../sections/section-types';
import { Badge } from '../badge/badge';

/** One value rendered by its format (columns, detail fields). */
@Component({
  selector: 'app-formatted-value',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge],
  host: { class: 'contents' },
  template: `
    @if (list(); as items) {
      <!-- A list (steps, tags): one item per line, each in the format of the field. Numbered or with bullets is the call of the view. -->
      <ul class="list-disc space-y-1 ps-5">
        @for (item of items; track $index) {
          <li><app-formatted-value [value]="item" [format]="format()" /></li>
        }
      </ul>
    } @else if (empty()) {
      <span class="text-base-content/50">—</span>
    } @else {
      @switch (format()) {
        @case ('badge') {
          <span appBadge>{{ text() }}</span>
        }
        @case ('image') {
          <img class="size-10 rounded-box object-cover" [src]="raw()" alt="" loading="lazy" />
        }
        @case ('link') {
          <a class="link link-primary" [href]="raw()" target="_blank" rel="noreferrer">{{ raw() }}</a>
        }
        @case ('email') {
          <a class="link" [href]="'mailto:' + raw()">{{ raw() }}</a>
        }
        @default {
          {{ text() }}
        }
      }
    }
  `,
})
export class FormattedValue {
  readonly value = input.required<unknown>();
  readonly format = input<Format>();

  protected readonly list = computed(() => {
    const value = this.value();
    return Array.isArray(value) && value.length ? (value as readonly unknown[]) : null;
  });
  protected readonly empty = computed(() => {
    const value = this.value();
    return value === null || value === undefined || value === '' || Array.isArray(value);
  });
  protected readonly raw = computed(() => String(this.value()));
  protected readonly text = computed(() => formatValue(this.value(), this.format()));
}
