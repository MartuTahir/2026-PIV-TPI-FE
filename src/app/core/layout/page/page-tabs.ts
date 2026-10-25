import { InjectionToken, Signal } from '@angular/core';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

/** The URL tabs of a layout, as `<app-route-tabs>` takes them, and the name of the group they split. */
export interface PageTabsView {
  /** The group the tabs belong to: the `h1` of every tab, so it never repeats the active tab. */
  readonly title: string;
  readonly items: GenericNavTabItem[];
  readonly activeId?: string;
  readonly navLabel: string;
}

/**
 * Tabs a layout (a shell with a `<router-outlet>`) hands to the screen it routes, so `<app-page>`
 * draws them in its header band under the title. Null when the routed screen gets no tabs (a detail
 * screen, a group with one section).
 */
export const PAGE_TABS = new InjectionToken<Signal<PageTabsView | null>>('PAGE_TABS');
