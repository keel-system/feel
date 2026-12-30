import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { tabsTabVariants, tabsTextVariants, tabsVariants, type TabsVariants } from './tabs.variants';

export interface TabItem {
  id: string;
  label: string;
  /** A second line under the label: it describes the tab, the label alone names it. */
  detail?: string;
  /** Its content holds a form: once shown it stays mounted, out of sight, so what was typed is not lost. */
  keep?: boolean;
  content: ReactNode;
}

export interface TabsProps extends Omit<TabsVariants, 'active'> {
  tabs: readonly TabItem[];
  /** Controlled by the screen (a route param, so a link can open a tab). */
  active: string;
  onChange: (id: string) => void;
  label?: string;
}

export function Tabs({ tabs, active, onChange, label, appearance, size }: TabsProps) {
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const [kept, setKept] = useState<readonly string[]>([]);
  if (current?.keep && !kept.includes(current.id)) setKept([...kept, current.id]);
  return (
    <View>
      <View role="tablist" aria-label={label} className={tabsVariants({ appearance, size })}>
        {tabs.map((tab) => {
          const selected = tab.id === current?.id;
          return (
            <Pressable
              key={tab.id}
              role="tab"
              aria-selected={selected}
              aria-label={tab.label}
              onPress={() => onChange(tab.id)}
              className={tabsTabVariants({ appearance, size, active: selected })}
            >
              <Text className={tabsTextVariants({ size, active: selected })}>{tab.label}</Text>
              {tab.detail ? <Text className={tabsTextVariants({ size: 'sm', active: selected })}>{tab.detail}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {tabs
        .filter((tab) => tab.id === current?.id || (tab.keep && kept.includes(tab.id)))
        .map((tab) => (
          <View key={tab.id} role="tabpanel" aria-label={tab.label} className={tab.id === current?.id ? 'pt-4' : 'hidden'}>
            {tab.content}
          </View>
        ))}
    </View>
  );
}
