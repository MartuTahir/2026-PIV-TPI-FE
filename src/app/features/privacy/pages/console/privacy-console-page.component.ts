import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericBadge, GenericTabs, GenericTitle, type GenericTabItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService, type Capability } from '../../../../core/services/permissions.service';
import { PrivacyInboxStore } from '../../data-access/privacy-inbox.store';
import type { PrivacyScope } from '../../data-access/privacy.models';
import { AuditTabComponent } from './tabs/audit-tab.component';
import { BatchesTabComponent } from './tabs/batches-tab.component';
import { CalendarTabComponent } from './tabs/calendar-tab.component';
import { InactivityTabComponent } from './tabs/inactivity-tab.component';
import { MaintenanceTabComponent } from './tabs/maintenance-tab.component';
import { InboxTabComponent } from './tabs/inbox-tab.component';
import { PendingTabComponent } from './tabs/pending-tab.component';
import { ProfileTabComponent } from './tabs/profile-tab.component';
import { RetentionTabComponent } from './tabs/retention-tab.component';
import { ServicesTabComponent } from './tabs/services-tab.component';
import { TemplatesTabComponent } from './tabs/templates-tab.component';
import { PrivacyPaneHeadComponent } from '../../ui/pane-head/pane-head.component';

interface ConsoleTab {
  readonly id: string;
  /** Capability that opens the tab; missing means any resolver of the console. */
  readonly capability?: Capability;
  readonly scopes: readonly PrivacyScope[];
}

/**
 * Tabs of the privacy consoles. The organization back office (`admin`) and the platform console
 * (`platform`) share the page: the route says which one, the capabilities say which tabs it opens.
 * Batches and inactivity belong to the organization (the platform answers 403); the sweep, the
 * restore and the chain truncation are infrastructure, so only the platform has them.
 */
/** How many steps each tab explains in its "how does it work" fold. */
const STEP_COUNT: Readonly<Record<string, number>> = {
  inbox: 5,
  pending: 3,
  templates: 5,
  calendar: 4,
  profile: 4,
  retention: 5,
  batches: 6,
  inactivity: 4,
  audit: 4,
  services: 3,
  maintenance: 4,
};

const TABS: readonly ConsoleTab[] = [
  { id: 'inbox', scopes: ['admin', 'platform'] },
  { id: 'pending', scopes: ['admin', 'platform'] },
  { id: 'templates', capability: 'readRetention', scopes: ['admin'] },
  { id: 'templates', capability: 'readPlatformRetention', scopes: ['platform'] },
  { id: 'calendar', capability: 'readRetention', scopes: ['admin'] },
  { id: 'calendar', capability: 'readPlatformRetention', scopes: ['platform'] },
  { id: 'profile', capability: 'writePrivacyProfile', scopes: ['admin'] },
  { id: 'profile', capability: 'readPlatformRetention', scopes: ['platform'] },
  { id: 'retention', capability: 'manageRetentionHolds', scopes: ['admin'] },
  { id: 'retention', capability: 'readPlatformRetention', scopes: ['platform'] },
  { id: 'batches', capability: 'executeDataBatches', scopes: ['admin'] },
  { id: 'inactivity', capability: 'readRetention', scopes: ['admin'] },
  { id: 'services', capability: 'managePlatformPrivacyServices', scopes: ['platform'] },
  { id: 'maintenance', capability: 'executePlatformPrivacyRestores', scopes: ['platform'] },
  { id: 'audit', capability: 'readPrivacyAudit', scopes: ['admin'] },
  { id: 'audit', capability: 'readPlatformPrivacyAudit', scopes: ['platform'] },
];

/**
 * Privacy console of a resolver: inbox, "my pending", templates, calendar, profile, holds, batches,
 * inactivity and audit (and, on the platform, maintenance: sweep, restore and chain truncation). The tab lives in the
 * `?tab=` query, so a link or a reload lands on the same screen.
 */
@Component({
  selector: 'app-privacy-console-page',
  standalone: true,
  imports: [
    AuditTabComponent,
    BatchesTabComponent,
    CalendarTabComponent,
    GenericBadge,
    GenericTabs,
    GenericTitle,
    InactivityTabComponent,
    InboxTabComponent,
    MaintenanceTabComponent,
    PendingTabComponent,
    PrivacyPaneHeadComponent,
    ProfileTabComponent,
    RetentionTabComponent,
    ServicesTabComponent,
    TPipe,
    TemplatesTabComponent,
  ],
  providers: [PrivacyInboxStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './privacy-console-page.component.html',
  styleUrl: './privacy-console-page.component.css',
})
export class PrivacyConsolePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly store = inject(PrivacyInboxStore);

  /** `admin` or `platform`, from the route data. */
  protected readonly scope: PrivacyScope =
    this.route.snapshot.data['privacyScope'] === 'platform' ? 'platform' : 'admin';
  protected readonly tab = signal(this.route.snapshot.queryParamMap.get('tab') ?? 'inbox');

  protected readonly visibleTabs = computed(() =>
    TABS.filter(
      candidate =>
        candidate.scopes.includes(this.scope) &&
        (!candidate.capability || this.permissions.can(candidate.capability)),
    ),
  );

  /**
   * The tab on screen. A tab the person cannot open shows the inbox, but the `?tab=` is not rewritten:
   * the capability snapshot may still be loading, and a deep link must survive it.
   */
  protected readonly activeTab = computed(() =>
    this.visibleTabs().some(item => item.id === this.tab()) ? this.tab() : 'inbox',
  );

  /** The ordered steps of the tab on screen (`privacy.panes.<tab>.steps.1`...). */
  protected readonly paneSteps = computed(() => {
    this.i18n.lang();
    const tab = this.activeTab();
    const count = STEP_COUNT[tab] ?? 0;
    return Array.from({ length: count }, (_, index) =>
      this.i18n.t(`privacy.panes.${tab}.steps.${index + 1}`),
    );
  });

  protected readonly tabItems = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return this.visibleTabs().map(item => ({
      id: item.id,
      label: this.i18n.t(`privacy.console.tabs.${item.id}`),
    }));
  });

  constructor() {
    this.store.setScope(this.scope);
    // Keep the URL on the visible tab, once it is one the person may open.
    effect(() => {
      const current = this.tab();
      const allowed = this.visibleTabs().some(item => item.id === current);
      untracked(() => {
        if (allowed && this.route.snapshot.queryParamMap.get('tab') !== current) {
          void this.router.navigate([], { queryParams: { tab: current }, replaceUrl: true });
        }
      });
    });
  }
}
