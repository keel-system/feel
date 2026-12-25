import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { Button } from '../../../../../common/components/button/button';
import { FormSection } from '../../../../../common/sections/form-section';
import { injectQuickFormSection } from '../product-list.logic.gen';

/** Section "quick-form" (form) of catalog/product-list. Its logic is generated in injectQuickFormSection. */
@Component({
  selector: 'app-catalog-product-list-quick-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, Button, FormSection],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-form-section
        [form]="logic.form"
        [fields]="section.fields"
        [send]="section.submit"
        [error]="section.alert"
      >
        <ng-template #actions>
          <button appButton type="submit" variant="primary" [loading]="section.pending">
            {{ section.actions.submit.label }}
          </button>
        </ng-template>
      </app-form-section>
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class QuickFormSection {
  /** The section asks to close the modal it is in. */
  readonly closed = output();
  protected readonly logic = injectQuickFormSection({ close: () => this.closed.emit() });
}
