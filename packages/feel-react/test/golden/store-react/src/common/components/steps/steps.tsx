import { cn } from '../../lib/cn';
import { stepsVariants, type StepsVariants } from './steps.variants';

export interface StepItem {
  id: string;
  title: string;
}

export interface StepsProps extends StepsVariants {
  steps: readonly StepItem[];
  /** id of the current step: it and the ones before it are highlighted. */
  active: string;
  className?: string;
}

/** Where a multi-step form is: the current step has aria-current="step". */
export function Steps({ steps, active, direction, className }: StepsProps) {
  const at = steps.findIndex((step) => step.id === active);
  return (
    <ul className={cn(stepsVariants({ direction }), 'w-full', className)}>
      {steps.map((step, index) => (
        <li key={step.id} aria-current={index === at ? 'step' : undefined} className={cn('step', index <= at && 'step-primary')}>
          {step.title}
        </li>
      ))}
    </ul>
  );
}
