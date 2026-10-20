import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';

import { GenericDrawer, type GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

export type GuideTabId = 'telegram' | 'discord' | 'personal' | 'alerts';

/**
 * Interactive instructional drawer detailing step-by-step channel setup,
 * bots, webhooks, 1:1 preferences, and campaign rules.
 */
@Component({
  selector: 'app-notification-guide-drawer',
  standalone: true,
  imports: [GenericDrawer, GenericTabs, OverlayFocusDirective, TPipe],
  templateUrl: './notification-guide-drawer.component.html',
  styleUrl: './notification-guide-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationGuideDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = model(false);
  readonly closed = output<void>();
  readonly activeTab = signal<GuideTabId>('telegram');

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'telegram', label: this.i18n.t('notifications.guide.tabs.telegram') },
      { id: 'discord', label: this.i18n.t('notifications.guide.tabs.discord') },
      { id: 'personal', label: this.i18n.t('notifications.guide.tabs.personal') },
      { id: 'alerts', label: this.i18n.t('notifications.guide.tabs.alerts') },
    ];
  });

  readonly activeTabLabel = computed(() => {
    const tabId = this.activeTab();
    const tab = this.tabs().find(t => t.id === tabId);
    return tab?.label ?? tabId;
  });

  onTabChange(tab: string | GenericTabItem): void {
    const id = typeof tab === 'string' ? tab : tab.id;
    if (id === 'telegram' || id === 'discord' || id === 'personal' || id === 'alerts') {
      this.activeTab.set(id);
    }
  }

  handleClose(): void {
    this.open.set(false);
    this.closed.emit();
  }
}
