import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { GenericDrawer, type GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

export type GuideTabId = 'join' | 'telegram' | 'discord' | 'personal' | 'alerts';

/**
 * Step-by-step guide. Students see how to join a course group and how to
 * receive private notices. Professors see how to set up the course bots.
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
  /** Course-bot steps are for the professor. Students get the join steps. */
  readonly forProfessor = input(false);
  readonly closed = output<void>();
  private readonly requestedTab = signal<GuideTabId | null>(null);
  readonly activeTab = computed<GuideTabId>(() => {
    const allowed = this.tabs().map(tab => tab.id);
    const requested = this.requestedTab();
    if (requested && allowed.includes(requested)) return requested;
    return this.forProfessor() ? 'telegram' : 'join';
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    if (this.forProfessor()) {
      return [
        { id: 'telegram', label: this.i18n.t('notifications.guide.tabs.telegram') },
        { id: 'discord', label: this.i18n.t('notifications.guide.tabs.discord') },
        { id: 'personal', label: this.i18n.t('notifications.guide.tabs.personal') },
        { id: 'alerts', label: this.i18n.t('notifications.guide.tabs.alerts') },
      ];
    }
    return [
      { id: 'join', label: this.i18n.t('notifications.guide.tabs.join') },
      { id: 'personal', label: this.i18n.t('notifications.guide.tabs.personal') },
    ];
  });

  readonly activeTabLabel = computed(() => {
    const tabId = this.activeTab();
    const tab = this.tabs().find(t => t.id === tabId);
    return tab?.label ?? tabId;
  });

  onTabChange(tab: string | GenericTabItem): void {
    const id = typeof tab === 'string' ? tab : tab.id;
    if (
      id === 'join' ||
      id === 'telegram' ||
      id === 'discord' ||
      id === 'personal' ||
      id === 'alerts'
    ) {
      this.requestedTab.set(id);
    }
  }

  handleClose(): void {
    this.open.set(false);
    this.closed.emit();
  }
}
