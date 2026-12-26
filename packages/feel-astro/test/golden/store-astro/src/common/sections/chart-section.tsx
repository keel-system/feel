import { BarChart, type BarChartProps } from '../components/bar-chart/bar-chart';
import { Section, type SectionProps } from './section';

export interface ChartSectionProps extends BarChartProps, Omit<SectionProps, 'children'> {}

export function ChartSection({ title, description, actions, className, ...chart }: ChartSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <BarChart {...chart} />
    </Section>
  );
}
