import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { tabsVariants, type TabsVariants } from './tabs.variants';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

export interface TabsProps extends TabsVariants {
  tabs: readonly TabItem[];
  /** Controlled by the page (a search param, so the tab is shareable). */
  active: string;
  onChange: (id: string) => void;
  label?: string;
}

export function Tabs({ tabs, active, onChange, label, appearance, size }: TabsProps) {
  const base = useId();
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const move = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (step && next) onChange(next.id);
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className={cn(tabsVariants({ appearance, size }))}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`${base}-${tab.id}-panel`}
            tabIndex={tab.id === current?.id ? 0 : -1}
            className={cn('tab', tab.id === current?.id && 'tab-active')}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {current ? (
        <div role="tabpanel" id={`${base}-${current.id}-panel`} aria-labelledby={`${base}-${current.id}`} className="pt-4">
          {current.content}
        </div>
      ) : null}
    </div>
  );
}
