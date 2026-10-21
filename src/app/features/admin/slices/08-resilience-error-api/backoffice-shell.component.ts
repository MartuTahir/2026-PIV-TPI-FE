import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericNavTabItem,
  GenericNavTabLink,
  GenericNavTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
import {
  organizationPathPrefix,
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../../../core/organization/organization-route.util';

import { CourseLookupService } from '../../data-access/course-lookup.service';
import { BackofficeStatusService } from '../07-admin-dashboard-shell/data-access/backoffice-status.service';
import { AdminNotificationCenterComponent } from './admin-notification-center.component';

/** Group of the Backoffice with the sections the user may open. */
interface GroupView extends Omit<BackofficeGroup, 'sections'> {
  sections: BackofficeSection[];
}

/** Where the breadcrumb takes the user back to: the overview of the Backoffice. */
const HOME_ROUTE = '/admin';

/**
 * Layout for the Backoffice (Tema 12) admin routes: the sections of the active group as navigation
 * tabs above the routed screen (the groups themselves live in the shell rail), with the ErrorApi
 * notifications captured by `adminErrorInterceptor` above whichever is active. Each tab is a real
 * link (`GenericNavTabs`), since choosing one changes the URL.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [
    GenericBreadcrumb,
    GenericNavTabLink,
    GenericNavTabs,
    RouterLink,
    RouterOutlet,
    TPipe,
    AdminNotificationCenterComponent,
  ],
  providers: [BackofficeStatusService, CourseLookupService],
  template: `
    @if (activeGroup()) {
      <header class="section-header">
        <generic-breadcrumb
          [items]="breadcrumb()"
          [showHome]="true"
          [homeLabel]="'admin.backoffice.title' | t"
          [navLabel]="'admin.backoffice.nav.location' | t"
          (homeClick)="goTo(homeRoute)"
          (itemClick)="goTo($event.id)"
        />
        <!-- One section left to choose from is no choice: the breadcrumb already says where it is. -->
        @if (tabs().length > 1) {
          <generic-nav-tabs
            [items]="tabs()"
            [activeId]="activeRoute()"
            [navLabel]="'admin.backoffice.nav.sections' | t"
          >
            <!-- The kit asks the link template for its own tab class and aria-current. -->
            <ng-template genericNavTabLink let-item let-active="active">
              <a
                class="tpi-tab"
                [routerLink]="item.href"
                [attr.aria-current]="active ? 'page' : null"
              >
                {{ item.label }}
                @if (item.count !== undefined) {
                  <span class="tpi-count">{{ item.count }}</span>
                }
              </a>
            </ng-template>
          </generic-nav-tabs>
        }
      </header>
    }
    <app-admin-notification-center />
    <router-outlet />
  `,
  styles: `
    :host {
      display: block;
    }
    .section-header {
      margin-bottom: 0.75rem;
    }
    generic-nav-tabs {
      display: block;
      overflow-x: auto;
    }
    generic-breadcrumb {
      display: block;
      margin-bottom: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly status = inject(BackofficeStatusService);
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CourseLookupService);

  protected readonly homeRoute = HOME_ROUTE;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );
  private readonly routePrefix = computed(() => organizationPathPrefix(this.url()));
  private readonly featurePath = computed(() => stripOrganizationRoutePrefix(this.url()));

  private scopeRoute(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }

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
    const path = this.featurePath();
    const prefixOf = (section: BackofficeSection): string => section.match ?? section.route;
    const match = [...SECTIONS]
      .sort((a, b) => prefixOf(b).length - prefixOf(a).length)
      .find(section => path === prefixOf(section) || path.startsWith(`${prefixOf(section)}/`));
    return match?.id ?? '';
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
        href: this.scopeRoute(section.route),
        label: this.i18n.t(section.labelKey),
        ...(count > 0 ? { count } : {}),
      };
    });
  });

  /**
   * Trail from the Backoffice to the current screen: the group, the section the tabs mark and, on a
   * screen that hangs from a section, that screen. Empty on the overview and outside any group.
   * Each item carries the route it leads to as its id; a group leads to its first section.
   */
  protected readonly breadcrumb = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    const group = this.activeGroup();
    const section = SECTIONS.find(candidate => candidate.id === this.activeId());
    if (!group || !section) {
      return [];
    }
    const path = this.featurePath();
    const trail: GenericBreadcrumbItem[] = [
      { id: this.scopeRoute(group.sections[0].route), label: this.i18n.t(group.labelKey) },
      { id: this.scopeRoute(section.route), label: this.i18n.t(section.labelKey) },
    ];
    for (const screen of SUB_SCREENS) {
      const param = matchScreen(path, screen.segments);
      if (param !== null && screen.sectionId === section.id) {
        const name = screen.paramLabelPrefix
          ? this.nameOfCode(screen.paramLabelPrefix, param)
          : screen.paramIsCourse
            ? this.courses.label(param)
            : param;
        trail.push({ id: this.scopeRoute(path), label: this.i18n.t(screen.labelKey, { name }) });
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

  /**
   * Goes to a route of the Backoffice from the breadcrumb.
   *
   * @param route route to navigate to.
   */
  protected goTo(route: string): void {
    void this.router.navigateByUrl(this.scopeRoute(route));
  }
}
