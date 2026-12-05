import { Tabs, type TabsProps } from '../components/tabs/tabs';
import { Section, type SectionProps } from './section';

export interface TabsSectionProps extends TabsProps, Omit<SectionProps, 'children'> {}

/** The active tab is controlled by the screen: keep it in a route param so a link can open it. */
export function TabsSection({ title, description, actions, className, ...tabs }: TabsSectionProps) {
  return (
    <Section title={title} description={description} actions={actions} className={className}>
      <Tabs label={typeof title === 'string' ? title : undefined} {...tabs} />
    </Section>
  );
}
