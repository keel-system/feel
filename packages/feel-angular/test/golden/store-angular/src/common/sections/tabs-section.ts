import { ChangeDetectionStrategy, Component, type TemplateRef, contentChild, contentChildren, input, output } from '@angular/core';
import { TabContent, type TabItem, Tabs } from '../components/tabs/tabs';
import { Section } from './section';

/** The active tab is controlled by the page: keep it in a search param so it is shareable. One `<ng-template appTabContent="id">` per tab. */
@Component({
  selector: 'app-tabs-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Section, Tabs],
  host: { class: 'contents' },
  template: `
    <app-section [heading]="heading()" [description]="description()" [toolbar]="actions()">
      <app-tabs [label]="heading()" [tabs]="tabs()" [contents]="contents()" [active]="active()" (activeChange)="activeChange.emit($event)" />
    </app-section>
  `,
})
export class TabsSection {
  readonly heading = input<string>();
  readonly description = input<string>();
  readonly tabs = input.required<readonly TabItem[]>();
  readonly active = input.required<string>();
  readonly activeChange = output<string>();

  protected readonly contents = contentChildren(TabContent);
  protected readonly actions = contentChild<TemplateRef<unknown>>('actions', { descendants: false });
}
