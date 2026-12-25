import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { Button, ButtonLink } from '../../../../../common/components/button/button';
import { FormSection } from '../../../../../common/sections/form-section';
import { injectProductFormSection } from '../product-edit.logic.gen';

/** Section "product-form" (form) of admin/product-edit. Its logic is generated in injectProductFormSection. */
@Component({
  selector: 'app-admin-product-edit-product-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, Button, ButtonLink, FormSection, RouterLink],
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
          <a appButton variant="ghost" [routerLink]="section.actions.goDashboard.link">
            {{ section.actions.goDashboard.label }}
          </a>
        </ng-template>
      </app-form-section>
    } @else {
      <app-async-boundary [load]="logic.load" />
    }
  `,
})
export class ProductFormSection {
  protected readonly logic = injectProductFormSection();
}
