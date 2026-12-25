import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { messages } from '../../messages';
import { ConfirmStore } from '../../stores/confirm.store';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';

const VARIANT = { default: 'primary', warning: 'warning', error: 'error' } as const;

/** Mounted once in the root. Ask with `await confirm('Delete?')` (injectConfirm, stores/confirm.store). */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Modal],
  host: { class: 'contents' },
  template: `
    @let request = store.request();
    <app-modal [open]="request !== null" [heading]="request?.title ?? messages.confirmTitle" (closed)="store.answer(false)">
      {{ request?.message }}
      <ng-template #actions>
        <button appButton appearance="outline" (click)="store.answer(false)">{{ request?.cancelLabel ?? messages.cancel }}</button>
        <button appButton [variant]="variant[request?.tone ?? 'default']" (click)="store.answer(true)">
          {{ request?.confirmLabel ?? messages.confirm }}
        </button>
      </ng-template>
    </app-modal>
  `,
})
export class ConfirmDialog {
  protected readonly store = inject(ConfirmStore);
  protected readonly messages = messages;
  protected readonly variant = VARIANT;
}
