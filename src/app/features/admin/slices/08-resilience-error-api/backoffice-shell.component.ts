import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_TABS_HOST, PageTabsHost } from '../../../../core/layout/page/page-tabs';
import { RouteTabsComponent } from '../../../../core/layout/route-tabs/route-tabs.component';
import {
  BreadcrumbService,
  PageCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import {
  BackofficeGroup,
  BackofficeSection,
  GROUPS,
  SECTIONS,
  SUB_SCREENS,
  matchScreen,
} from '../../../../core/layout/navigation/backoffice-catalog';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { snakeToCamel } from '../../../../core/utils/case-converter.util';

import { CourseLookupService } from '../../data-access/course-lookup.service';
import { BackofficeStatusService } from '../07-admin-dashboard-shell/data-access/backoffice-status.service';
import { AdminNotificationCenterComponent } from './admin-notification-center.component';

/** Group of the Backoffice with the sections the user may open. */
interface GroupView extends Omit<BackofficeGroup, 'sections'> {
  sections: BackofficeSection[];
}

/**
 * Layout for the Backoffice (Tema 12) admin routes: the sections of the active group as navigation
 * tabs above the routed screen (the groups themselves live in the shell rail), with the ErrorApi
 * notifications captured by `adminErrorInterceptor` above whichever is active. Each tab is a real
 * link (`GenericNavTabs`), since choosing one changes the URL.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [RouteTabsComponent, RouterOutlet, TPipe, AdminNotificationCenterComponent],
  providers: [
    BackofficeStatusService,
    CourseLookupService,
    {
      provide: PAGE_TABS_HOST,
      // Runs when a screen asks for it, so the class is already defined.
      useFactory: (): PageTabsHost => inject(BackofficeShellComponent).tabsHost,
    },
  ],
  template: `
    <!-- A screen whose app-page draws the tabs in its header takes them; the rest keep them here. -->
    @if (tabsHost.tabs() && !tabsHost.taken()) {
      <header class="section-header">
        <app-route-tabs
          [items]="tabs()"
          [activeId]="activeRoute()"
          align="center"
          [navLabel]="'admin.backoffice.nav.sections' | t"
        />
      </header>
    }
    <app-admin-notification-center />
    <router-outlet />
  `,
  styleUrl: './backoffice-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly status = inject(BackofficeStatusService);
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CourseLookupService);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** The course the screen on display is about, when its path carries one; null otherwise. */
  private readonly courseOnScreen = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    for (const screen of SUB_SCREENS) {
      const param = screen.paramIsCourse ? matchScreen(path, screen.segments) : null;
      if (param) {
        return param;
      }
    }
    return null;
  });

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(this.pageCrumbs);
    // The breadcrumb names that course: ask for its name as soon as the path has it.
    effect(() => {
      const course = this.courseOnScreen();
      if (course) {
        this.courses.request([course]);
      }
    });
  }

  /** The section whose route is the longest prefix of the current URL ("/admin" only matches itself). */
  protected readonly activeId = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const prefixOf = (section: BackofficeSection): string => section.match ?? section.route;
    const match = [...SECTIONS]
      .sort((a, b) => prefixOf(b).length - prefixOf(a).length)
      .find(section => path === prefixOf(section) || path.startsWith(`${prefixOf(section)}/`));
    return match?.id ?? '';
  });

  /**
   * Whether the screen on display hangs from a section (a record, a form, a run): it keeps the
   * group of its section but not the tabs, so the page title is the one thing to read first.
   */
  protected readonly onDetail = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const section = SECTIONS.find(candidate => candidate.id === this.activeId());
    return (
      SUB_SCREENS.some(screen => matchScreen(path, screen.segments) !== null) ||
      (section !== undefined && path.startsWith(`${section.route}/`))
    );
  });

  /** Route of the active section; the id of its tab, so a guard that holds the navigation back
   *  keeps the current section marked. */
  protected readonly activeRoute = computed(
    () => SECTIONS.find(section => section.id === this.activeId())?.route ?? '',
  );

  /** Counter of a section, or 0 when it has nothing to attend to. */
  private countOf(sectionId: string): number {
    if (sectionId === 'alerts') {
      return this.status.activeAlertCount();
    }
    return sectionId === 'ingestion' ? this.status.staleSourceCount() : 0;
  }

  /** Groups with the sections the user can open; a group left without sections is not shown. */
  private readonly groups = computed<GroupView[]>(() =>
    GROUPS.map(group => ({
      ...group,
      sections: group.sections.filter(
        section => !section.capability || this.permissions.can(section.capability),
      ),
    })).filter(group => group.sections.length > 0),
  );

  /** Group of the current screen; none on the overview and on screens outside any group. */
  protected readonly activeGroup = computed(() =>
    this.groups().find(group => group.sections.some(section => section.id === this.activeId())),
  );

  /** Sections of the active group, as tabs. A counter shows only when there is something to attend to. */
  protected readonly tabs = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    return (this.activeGroup()?.sections ?? []).map(section => {
      const count = this.countOf(section.id);
      return {
        id: section.route,
        href: section.route,
        label: this.i18n.t(section.labelKey),
        ...(count > 0 ? { count } : {}),
      };
    });
  });

  /** The tabs the routed screen gets: none on a detail screen or in a group with one section. */
  readonly tabsHost: PageTabsHost = {
    tabs: computed(() =>
      this.activeGroup() && !this.onDetail() && this.tabs().length > 1
        ? {
            items: this.tabs(),
            activeId: this.activeRoute(),
            navLabel: this.i18n.t('admin.backoffice.nav.sections'),
          }
        : null,
    ),
    taken: signal(0),
  };

  /**
   * Crumbs after the group, which the top bar already derives from the rail: the section the tabs
   * mark and, on a screen that hangs from a section, that screen. Empty on the overview and outside
   * any group.
   */
  private readonly pageCrumbs = computed<PageCrumb[]>(() => {
    this.i18n.lang();
    const group = this.activeGroup();
    const section = SECTIONS.find(candidate => candidate.id === this.activeId());
    if (!group || !section) {
      return [];
    }
    const path = this.url().split(/[?#]/)[0];
    const trail: PageCrumb[] = [{ label: this.i18n.t(section.labelKey), path: section.route }];
    for (const screen of SUB_SCREENS) {
      const param = matchScreen(path, screen.segments);
      if (param !== null && screen.sectionId === section.id) {
        const name = screen.paramLabelPrefix
          ? this.nameOfCode(screen.paramLabelPrefix, param)
          : screen.paramIsCourse
            ? this.courses.label(param)
            : param;
        trail.push({ label: this.i18n.t(screen.labelKey, { name }) });
        break;
      }
    }
    return trail;
  });

  /**
   * Translated name of a code taken from the URL (a snake_case domain such as `open_answer_grader`).
   *
   * @param prefix translation prefix of the codes.
   * @param code code as it is in the URL.
   * @returns its name, or the code itself when it has none (an unknown code is shown as it came).
   */
  private nameOfCode(prefix: string, code: string): string {
    const key = `${prefix}.${snakeToCamel(code)}`;
    return this.i18n.has(key) ? this.i18n.t(key) : code;
  }
}
