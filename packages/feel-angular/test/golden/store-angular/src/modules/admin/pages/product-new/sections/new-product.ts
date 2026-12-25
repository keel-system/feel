import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AsyncBoundary } from '../../../../../common/components/async-boundary/async-boundary';
import { Button, ButtonLink } from '../../../../../common/components/button/button';
import { Steps } from '../../../../../common/components/steps/steps';
import { messages } from '../../../../../common/messages';
import { FormSection } from '../../../../../common/sections/form-section';
import { injectNewProductSection } from '../product-new.logic.gen';

/** Section "new-product" (form) of admin/product-new. Its logic is generated in injectNewProductSection. */
@Component({
  selector: 'app-admin-product-new-new-product',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AsyncBoundary, Button, ButtonLink, FormSection, RouterLink, Steps],
  host: { class: 'contents' },
  template: `
    @if (logic.view(); as section) {
      <app-form-section
        [form]="logic.form"
        [fields]="section.fields"
        [send]="section.submit"
        [error]="section.alert"
      >
        <ng-template #header>
          <app-steps [steps]="section.wizard.steps" [active]="section.wizard.active" />
        </ng-template>
        <ng-template #actions>
          @if (!section.wizard.first) {
            <button appButton appearance="outline" (click)="section.wizard.back()">{{ common.previous }}</button>
          }
          @if (section.wizard.last) {
            <button appButton type="submit" variant="primary" [loading]="section.pending">
              {{ section.actions.submit.label }}
            </button>
          } @else {
            <button appButton variant="primary" (click)="section.wizard.next()">{{ common.next }}</button>
          }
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
export class NewProductSection {
  protected readonly logic = injectNewProductSection();
  protected readonly common = messages;
}
