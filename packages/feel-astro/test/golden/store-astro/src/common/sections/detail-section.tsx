import { DetailView, type DetailViewProps } from '../components/detail-view/detail-view';
import { Section, type SectionProps } from './section';

export interface DetailSectionProps extends DetailViewProps, Omit<SectionProps, 'children'> {}

export function DetailSection({ title, description, actions, className, ...detail }: DetailSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <DetailView {...detail} />
    </Section>
  );
}
