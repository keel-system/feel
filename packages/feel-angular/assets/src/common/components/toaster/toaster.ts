import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { messages } from '../../messages';
import { ToastStore } from '../../stores/toast.store';
import { Alert } from '../alert/alert';

/** Mounted once in the root. Show a toast with `inject(ToastStore).show(…)`. */
@Component({
  selector: 'app-toaster',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Alert],
  host: { class: 'contents' },
  template: `
    @if (store.toasts().length) {
      <div class="toast toast-end toast-bottom z-50">
        @for (toast of store.toasts(); track toast.id) {
          <app-alert [tone]="toast.tone" appearance="solid">
            {{ toast.message }}
            <ng-template #actions>
              <button type="button" class="btn btn-ghost btn-xs" (click)="store.dismiss(toast.id)">{{ messages.close }}</button>
            </ng-template>
          </app-alert>
        }
      </div>
    }
  `,
})
export class Toaster {
  protected readonly store = inject(ToastStore);
  protected readonly messages = messages;
}
