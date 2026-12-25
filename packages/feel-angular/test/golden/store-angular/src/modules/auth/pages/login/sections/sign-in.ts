import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Button } from '../../../../../common/components/button/button';
import { FormSection } from '../../../../../common/sections/form-section';
import { injectSignInSection } from '../login.logic.gen';

/** Section "sign-in" (form) of auth/login. Its logic is generated in injectSignInSection. */
@Component({
  selector: 'app-auth-login-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormSection],
  host: { class: 'contents' },
  template: `
    @let section = logic.view();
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
  `,
})
export class SignInSection {
  protected readonly logic = injectSignInSection();
}
