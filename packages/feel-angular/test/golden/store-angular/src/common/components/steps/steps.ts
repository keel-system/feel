import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type StepsVariants, stepsVariants } from './steps.variants';

export interface StepItem {
  id: string;
  title: string;
}

/** Where a multi-step form is: the current step has aria-current="step". */
@Component({
  selector: 'app-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <ul class="w-full" [class]="classes()">
      @for (step of steps(); track step.id; let index = $index) {
        <li class="step" [class.step-primary]="index <= at()" [attr.aria-current]="index === at() ? 'step' : null">{{ step.title }}</li>
      }
    </ul>
  `,
})
export class Steps {
  readonly steps = input.required<readonly StepItem[]>();
  /** id of the current step: it and the ones before it are highlighted. */
  readonly active = input.required<string>();
  readonly direction = input<StepsVariants['direction']>();

  protected readonly at = computed(() => this.steps().findIndex((step) => step.id === this.active()));
  protected readonly classes = computed(() => stepsVariants({ direction: this.direction() }));
}
