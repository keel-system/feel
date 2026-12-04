import { StatGrid, type StatGridProps } from '../components/stat-grid/stat-grid';
import { Section, type SectionProps } from './section';

export interface StatsSectionProps extends StatGridProps, Omit<SectionProps, 'children'> {}

export function StatsSection({ title, description, actions, className, ...stats }: StatsSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <StatGrid {...stats} />
    </Section>
  );
}
