import { Text, View } from 'react-native';
import { cn } from '../../lib/cn';
import { stepsStepVariants, stepsVariants, type StepsVariants } from './steps.variants';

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

/** Where a multi-step form is: a bar per step, filled up to the current one. */
export function Steps({ steps, active, direction, className }: StepsProps) {
  const at = steps.findIndex((step) => step.id === active);
  return (
    <View role="list" className={cn(stepsVariants({ direction }), className)}>
      {steps.map((step, index) => (
        <View key={step.id} role="listitem" aria-selected={index === at} className={stepsStepVariants({ direction })}>
          <View className={cn('h-1.5 rounded-full', direction === 'vertical' ? 'w-6' : 'w-full', index <= at ? 'bg-primary' : 'bg-base-300')} />
          <Text className={cn('text-xs', index === at ? 'font-semibold text-base-content' : 'text-base-content/60')}>{step.title}</Text>
        </View>
      ))}
    </View>
  );
}
