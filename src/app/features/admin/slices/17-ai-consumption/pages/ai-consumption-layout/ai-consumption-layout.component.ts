import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, map, startWith } from 'rxjs';

import { GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  AI_CONSUMPTION_SCREENS,
  activeScreenOf,
  screenRoute,
} from '../../data-access/ai-consumption-screens';

/** Prefix of the ids that link each sub-tab to the panel it controls. */
const TABS_ID_PREFIX = 'ai-consumption-tabs';

/**
 * Layout of the "Consumo de IA" tab (Backoffice AI group): the sub-tabs of its screens (summary,
 * provider balance, domains, timeseries and users) above the routed screen. It follows the
 * Backoffice shell: `GenericTabs` keyed by route, a click navigates, and the routed screen is the
 * panel of the active sub-tab.
 *
 * The layout has no heading of its own: every screen opens with its `generic-title`, so whoever
 * moves by headings lands on the screen's name.
 */
@Component({
  selector: 'app-ai-consumption-layout',
  standalone: true,
  imports: [GenericTabs, RouterOutlet, TPipe],
  template: `
    <nav class="screens" [attr.aria-label]="'admin.aiConsumption.nav.label' | t">
      <generic-tabs
        [idPrefix]="tabsIdPrefix"
        [tabs]="tabs()"
        [activeId]="activeRoute()"
        (tabChange)="goTo($event.id)"
      />
    </nav>
    <div
      [attr.role]="panelId() ? 'tabpanel' : null"
      [attr.id]="panelId()"
      [attr.aria-labelledby]="tabId()"
    >
      <router-outlet />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .screens {
      margin-bottom: 1rem;
    }
    generic-tabs {
      display: block;
      overflow-x: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiConsumptionLayoutComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly tabsRef = viewChild(GenericTabs);

  protected readonly tabsIdPrefix = TABS_ID_PREFIX;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Route of the screen on display; the id of its sub-tab. */
  protected readonly activeRoute = computed(() => {
    const screen = activeScreenOf(this.url());
    return screen ? screenRoute(screen) : '';
  });

  /** One sub-tab per screen, in the language of the user. */
  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return AI_CONSUMPTION_SCREENS.map(screen => ({
      id: screenRoute(screen),
      label: this.i18n.t(screen.labelKey),
    }));
  });

  /** Ids that link the routed screen to its sub-tab; null while the tabs are not rendered. */
  protected readonly panelId = computed(() => {
    const tabs = this.tabsRef();
    return tabs && this.activeRoute() ? tabs.panelId(this.activeRoute()) : null;
  });
  protected readonly tabId = computed(() => {
    const tabs = this.tabsRef();
    return tabs && this.activeRoute() ? tabs.tabId(this.activeRoute()) : null;
  });

  /**
   * Opens a screen of the tab.
   *
   * @param route route of the screen.
   */
  protected goTo(route: string): void {
    void this.router.navigateByUrl(route);
  }
}
