import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SectionLoad } from '../../lib/section-load';
import { messages } from '../../messages';
import { Alert } from '../alert/alert';
import { Loading, Skeleton } from '../loading/loading';

/**
 * What a section shows instead of its view while its reads load or when they fail: the rest of the page keeps working,
 * and Retry asks again only for what failed.
 */
@Component({
  selector: 'app-async-boundary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Alert, Loading, Skeleton],
  host: { class: 'contents' },
  template: `
    @if (load().error()) {
      <app-alert tone="error">
        {{ messages.error }}
        <ng-template #actions>
          <button type="button" class="btn btn-sm" (click)="load().retry()">{{ messages.retry }}</button>
        </ng-template>
      </app-alert>
    } @else if (loading() === 'skeleton') {
      <app-skeleton />
    } @else {
      <app-loading />
    }
  `,
})
export class AsyncBoundary {
  readonly load = input.required<SectionLoad>();
  /** loading: of the section in the design. */
  readonly loading = input<'spinner' | 'skeleton'>('spinner');

  protected readonly messages = messages;
}
