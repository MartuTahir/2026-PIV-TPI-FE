import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import {
  GenericBadge,
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericDropdown,
  GenericIcon,
  type GenericIconName,
  GenericMenuItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';

import { BackofficeStatusService } from '../07-admin-dashboard-shell/data-access/backoffice-status.service';
import { AdminNotificationCenterComponent } from './admin-notification-center.component';

interface BackofficeSection {
  id: string;
  /** Translation key of the section's name. */
  labelKey: string;
  route: string;
  /** Capability the section's route requires; the section is hidden without it. */
  capability?: Capability;
  /** Prefix that keeps the section active, when it spans several routes. */
  match?: string;
}

interface BackofficeGroup {
  id: string;
  /** Translation key of the group's name. */
  labelKey: string;
  icon: GenericIconName;
  sections: BackofficeSection[];
}

/** Section a group row of the navigation shows, with the counter that goes next to it. */
interface SectionView extends BackofficeSection {
  /** Number of things that need attention in the section; the counter is hidden at 0. */
  count: number;
  /** Translation key of the sentence a screen reader reads for the counter. */
  countKey: string;
}

interface GroupView {
  id: string;
  labelKey: string;
  icon: GenericIconName;
  sections: SectionView[];
}

const NAV = 'admin.backoffice.sections';

/** Overview of the Backoffice. It is not part of any group: it is the way back to the dashboard. */
const HOME_SECTION: BackofficeSection = {
  id: 'home',
  labelKey: 'admin.backoffice.nav.home',
  route: '/admin',
};

/** Sections of the Backoffice, grouped by what the admin does in them. */
const GROUPS: readonly BackofficeGroup[] = [
  {
    id: 'accounts',
    labelKey: 'admin.backoffice.groups.accounts',
    icon: 'users',
    sections: [
      {
        id: 'admins',
        labelKey: `${NAV}.admins`,
        route: '/admin/admins',
        capability: 'editGlobalConfig',
      },
      { id: 'users', labelKey: `${NAV}.users`, route: '/admin/users', capability: 'manageUsers' },
      {
        id: 'whitelist',
        labelKey: `${NAV}.whitelist`,
        route: '/admin/whitelist',
        capability: 'manageWhitelist',
      },
    ],
  },
  {
    id: 'config',
    labelKey: 'admin.backoffice.groups.config',
    icon: 'sliders',
    sections: [
      {
        id: 'parameters',
        labelKey: `${NAV}.parameters`,
        route: '/admin/parameters',
        capability: 'editGlobalConfig',
      },
      {
        id: 'providers',
        labelKey: `${NAV}.providers`,
        route: '/admin/llm/providers',
        capability: 'editGlobalConfig',
      },
      {
        id: 'models',
        labelKey: `${NAV}.models`,
        route: '/admin/llm/models',
        capability: 'editGlobalConfig',
      },
      {
        id: 'calibration',
        labelKey: `${NAV}.calibration`,
        route: '/admin/llm/golden-set/profile',
        match: '/admin/llm/golden-set',
        capability: 'editGlobalConfig',
      },
    ],
  },
  {
    id: 'monitoring',
    labelKey: 'admin.backoffice.groups.monitoring',
    icon: 'eye',
    sections: [
      {
        id: 'alerts',
        labelKey: `${NAV}.alerts`,
        route: '/admin/alerts',
        capability: 'editGlobalConfig',
      },
      {
        id: 'ingestion',
        labelKey: `${NAV}.ingestion`,
        route: '/admin/ingestion',
        capability: 'editGlobalConfig',
      },
      {
        id: 'teacher-panel',
        labelKey: `${NAV}.teacherPanel`,
        route: '/admin/reports/teacher',
        capability: 'viewTeacherPanel',
      },
      {
        id: 'kpis',
        labelKey: `${NAV}.kpis`,
        route: '/admin/reports/kpis',
        capability: 'editGlobalConfig',
      },
    ],
  },
  {
    id: 'reports',
    labelKey: 'admin.backoffice.groups.reports',
    icon: 'scroll',
    sections: [
      {
        id: 'report-builder',
        labelKey: `${NAV}.reportBuilder`,
        route: '/admin/reports/builder',
        capability: 'editGlobalConfig',
      },
      {
        id: 'audit',
        labelKey: `${NAV}.audit`,
        route: '/admin/audit',
        capability: 'editGlobalConfig',
      },
    ],
  },
];

const SECTIONS: readonly BackofficeSection[] = [
  HOME_SECTION,
  ...GROUPS.flatMap(group => group.sections),
];

/** Counter shown next to the sections that have something to attend to. */
const COUNTERS: Readonly<Record<string, string>> = {
  alerts: 'admin.backoffice.counts.activeAlerts',
  ingestion: 'admin.backoffice.counts.staleSources',
};

/**
 * Screens that hang from a section: where they live (a segment starting with a colon takes any value),
 * the section they belong to and the translation key of the name of the screen, which receives the
 * value of that segment as `name`.
 */
const SUB_SCREENS: readonly {
  segments: readonly string[];
  sectionId: string;
  labelKey: string;
}[] = [
  {
    segments: ['admin', 'parameters', ':key', 'history'],
    sectionId: 'parameters',
    labelKey: 'admin.backoffice.screens.parameterHistory',
  },
  {
    segments: ['admin', 'llm', 'golden-set', 'runs'],
    sectionId: 'calibration',
    labelKey: 'admin.backoffice.screens.goldenSetRuns',
  },
  {
    segments: ['admin', 'llm', 'golden-set', 'cases'],
    sectionId: 'calibration',
    labelKey: 'admin.backoffice.screens.goldenSetCases',
  },
  {
    segments: ['admin', 'reports', 'teacher', ':courseId'],
    sectionId: 'teacher-panel',
    labelKey: 'admin.backoffice.screens.course',
  },
  {
    segments: ['admin', 'users', 'new'],
    sectionId: 'users',
    labelKey: 'admin.backoffice.screens.userCreate',
  },
  {
    segments: ['admin', 'users', ':id', 'role'],
    sectionId: 'users',
    labelKey: 'admin.backoffice.screens.userRole',
  },
  {
    segments: ['admin', 'users', ':id', 'delete'],
    sectionId: 'users',
    labelKey: 'admin.backoffice.screens.userDelete',
  },
];

/**
 * Decodes a URL segment; a badly encoded one (for example `%E0%A4%A`) is returned as it came,
 * because `decodeURIComponent` throws on it and the breadcrumb must not break the layout.
 *
 * @param segment URL segment as it arrived.
 * @returns the decoded segment, or the raw one when it cannot be decoded.
 */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Matches a path against the location of a screen.
 *
 * @param path path of the current URL, without query or fragment.
 * @param segments location of the screen; a segment starting with a colon takes any value.
 * @returns the value of the colon segment ('' when there is none), or null when it does not match.
 */
export function matchScreen(path: string, segments: readonly string[]): string | null {
  const parts = path.split('/').filter(part => part !== '');
  if (parts.length !== segments.length) {
    return null;
  }
  let param = '';
  for (let index = 0; index < segments.length; index++) {
    if (segments[index].startsWith(':')) {
      param = safeDecode(parts[index]);
    } else if (segments[index] !== parts[index]) {
      return null;
    }
  }
  return param;
}

/** Browser storage key for whether the admin hid the navigation. It holds a preference, nothing sensitive. */
const NAV_HIDDEN_KEY = 'tpi.backoffice.navHidden';

/** Whether the admin left the navigation hidden last time; shown when storage cannot be read. */
function readNavHidden(): boolean {
  try {
    return localStorage.getItem(NAV_HIDDEN_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Where the breadcrumb takes the user back to: the overview of the Backoffice. */
const HOME_ROUTE = '/admin';

/**
 * Layout for the Backoffice (Tema 12) admin routes: a navigation with the sections grouped by task, next to the
 * routed screen, with the ErrorApi notifications captured by `adminErrorInterceptor` above whichever is active.
 * Below 1100px the navigation becomes a "Go to" menu so the screen keeps the whole width.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [
    GenericBadge,
    GenericBreadcrumb,
    GenericDropdown,
    GenericIcon,
    RouterLink,
    RouterOutlet,
    TPipe,
    AdminNotificationCenterComponent,
  ],
  providers: [BackofficeStatusService],
  template: `
    <div class="layout" [class.nav-hidden]="navHidden()">
      <header class="title-row">
        <h1>{{ 'admin.backoffice.title' | t }}</h1>
        <button
          type="button"
          class="nav-toggle"
          aria-controls="backoffice-nav"
          [attr.aria-expanded]="!navHidden()"
          [attr.aria-label]="
            (navHidden() ? 'admin.backoffice.nav.show' : 'admin.backoffice.nav.hide') | t
          "
          [title]="(navHidden() ? 'admin.backoffice.nav.show' : 'admin.backoffice.nav.hide') | t"
          (click)="toggleNav()"
        >
          <generic-icon name="chevron" [size]="16" />
        </button>
        <generic-dropdown
          class="go-to"
          [label]="'admin.backoffice.nav.goTo' | t"
          [items]="menuItems()"
          (itemSelect)="goTo($event.id)"
        />
      </header>

      <nav
        id="backoffice-nav"
        class="side"
        [hidden]="navHidden()"
        [attr.aria-label]="'admin.backoffice.nav.label' | t"
      >
        <a
          class="nav-link home"
          [routerLink]="home.route"
          [attr.aria-current]="activeId() === home.id ? 'page' : null"
        >
          <generic-icon name="home" [size]="16" />
          <span>{{ home.labelKey | t }}</span>
        </a>
        @for (group of groups(); track group.id) {
          <div class="group">
            <button
              type="button"
              class="group-toggle"
              [attr.aria-expanded]="isOpen(group.id)"
              [attr.aria-controls]="'nav-' + group.id"
              (click)="setOpen(group.id, !isOpen(group.id))"
            >
              <generic-icon [name]="group.icon" [size]="16" />
              <span class="group-label">{{ group.labelKey | t }}</span>
              <generic-icon class="caret" name="chevron" [size]="14" />
            </button>
            <ul class="section-list" [id]="'nav-' + group.id" [hidden]="!isOpen(group.id)">
              @for (section of group.sections; track section.id) {
                <li>
                  <a
                    class="nav-link"
                    [routerLink]="section.route"
                    [attr.aria-current]="section.id === activeId() ? 'page' : null"
                  >
                    <span>{{ section.labelKey | t }}</span>
                    @if (section.count > 0) {
                      <generic-badge [tone]="section.id === 'alerts' ? 'danger' : 'gold'">
                        {{ section.count }}
                        <span class="visually-hidden">
                          {{ section.countKey | t: { count: section.count } }}
                        </span>
                      </generic-badge>
                    }
                  </a>
                </li>
              }
            </ul>
          </div>
        }
      </nav>

      <div class="content">
        @if (breadcrumb().length > 0) {
          <generic-breadcrumb
            [items]="breadcrumb()"
            [showHome]="true"
            [homeLabel]="'admin.backoffice.title' | t"
            [navLabel]="'admin.backoffice.nav.location' | t"
            (homeClick)="goTo(homeRoute)"
            (itemClick)="goTo($event.id)"
          />
        }
        <app-admin-notification-center />
        <router-outlet />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .layout {
      display: grid;
      grid-template-columns: 14.5rem minmax(0, 1fr);
      grid-template-areas:
        'title content'
        'side content';
      grid-template-rows: auto 1fr;
      gap: 0.75rem 1.5rem;
      align-items: start;
    }
    .title-row {
      grid-area: title;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .nav-toggle {
      display: inline-grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: none;
      color: var(--tpi-text-secondary);
      cursor: pointer;
    }
    .nav-toggle:hover {
      background: var(--tpi-surface);
      color: var(--tpi-text);
    }
    .nav-toggle:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    /* The chevron points right: back towards the content to hide the menu, out of it to show it. */
    .nav-toggle generic-icon {
      transform: rotate(180deg);
    }
    .nav-hidden .nav-toggle generic-icon {
      transform: none;
    }
    .layout.nav-hidden {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'title'
        'content';
      grid-template-rows: auto;
    }
    .nav-hidden .title-row {
      justify-content: flex-start;
    }
    h1 {
      margin: 0;
      font-size: 1.125rem;
    }
    .go-to {
      display: none;
    }
    .side {
      grid-area: side;
      display: flex;
      flex-direction: column;
      min-width: 0;
      padding-right: 1rem;
      border-right: 1px solid var(--tpi-border);
    }
    .content {
      grid-area: content;
      min-width: 0;
    }
    .group {
      margin-top: 0.75rem;
    }
    .group-toggle {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      padding: 0.375rem 0.625rem;
      border: 0;
      border-radius: 0.5rem;
      background: none;
      color: var(--tpi-text-secondary);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
    }
    .group-toggle:hover {
      color: var(--tpi-text);
    }
    .group-toggle:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .group-label {
      flex: 1;
    }
    .caret {
      transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    /* The chevron points right while the group is closed and down once it is open. */
    .group-toggle[aria-expanded='true'] .caret {
      transform: rotate(90deg);
    }
    .section-list {
      display: flex;
      flex-direction: column;
      gap: 0.0625rem;
      margin: 0.125rem 0 0;
      padding: 0;
      list-style: none;
    }
    .section-list .nav-link {
      padding-left: 2.125rem;
    }
    .nav-link {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.4375rem 0.625rem;
      border-radius: 0.5rem;
      color: var(--tpi-text-secondary);
      font-size: 0.875rem;
      text-decoration: none;
    }
    .nav-link.home {
      justify-content: flex-start;
      font-weight: 600;
    }
    .nav-link:hover {
      background: var(--tpi-surface);
      color: var(--tpi-text);
    }
    .nav-link[aria-current='page'] {
      background: color-mix(in srgb, var(--tpi-primary) 14%, transparent);
      color: var(--tpi-text);
      font-weight: 600;
    }
    .nav-link:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .caret {
        transition: none;
      }
    }
    generic-breadcrumb {
      display: block;
      margin-bottom: 0.75rem;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @media (width < 1100px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas:
          'title'
          'content';
        grid-template-rows: auto;
      }
      .go-to {
        display: block;
      }
      .nav-toggle {
        display: none;
      }
      .side {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly status = inject(BackofficeStatusService);
  private readonly i18n = inject(I18nPort);

  protected readonly home = HOME_SECTION;

  /** Whether the admin hid the navigation to give the screen the whole width; kept per browser. */
  protected readonly navHidden = signal(readNavHidden());
  protected readonly homeRoute = HOME_ROUTE;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** The section whose route is the longest prefix of the current URL ("/admin" only matches itself). */
  protected readonly activeId = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const prefixOf = (section: BackofficeSection): string => section.match ?? section.route;
    const match = [...SECTIONS]
      .sort((a, b) => prefixOf(b).length - prefixOf(a).length)
      .find(section => path === prefixOf(section) || path.startsWith(`${prefixOf(section)}/`));
    return match?.id ?? '';
  });

  private readonly activeGroupId = computed(
    () =>
      GROUPS.find(group => group.sections.some(section => section.id === this.activeId()))?.id ??
      '',
  );

  /** Groups the user has open; the one with the current section is always opened on arrival. */
  private readonly openGroups = linkedSignal<string, readonly string[]>({
    source: this.activeGroupId,
    computation: (activeGroup, previous) => {
      const open = previous?.value ?? [];
      return activeGroup && !open.includes(activeGroup) ? [...open, activeGroup] : open;
    },
  });

  /** Counter of a section, or 0 when it has nothing to attend to. */
  private countOf(sectionId: string): number {
    if (sectionId === 'alerts') {
      return this.status.activeAlertCount();
    }
    return sectionId === 'ingestion' ? this.status.staleSourceCount() : 0;
  }

  /** Groups with the sections the user can open; a group left without sections is not shown. */
  protected readonly groups = computed<GroupView[]>(() =>
    GROUPS.map(group => ({
      id: group.id,
      labelKey: group.labelKey,
      icon: group.icon,
      sections: group.sections
        .filter(section => !section.capability || this.permissions.can(section.capability))
        .map(section => ({
          ...section,
          count: this.countOf(section.id),
          countKey: COUNTERS[section.id] ?? '',
        })),
    })).filter(group => group.sections.length > 0),
  );

  /** Every section the user can open, for the "Go to" menu of narrow screens. */
  protected readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [HOME_SECTION, ...this.groups().flatMap(group => group.sections)].map(section => ({
      id: section.route,
      label: this.i18n.t(section.labelKey),
    }));
  });

  /**
   * Trail back to the overview on a screen that hangs from a section: the section, then the screen.
   * Empty on the overview and on a section itself, where the navigation already marks the location.
   * Each item carries the route it leads to as its id.
   */
  protected readonly breadcrumb = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    const path = this.url().split(/[?#]/)[0];
    const section = SECTIONS.find(candidate => candidate.id === this.activeId());
    if (!section || path === HOME_ROUTE) {
      return [];
    }
    const sectionCrumb = { id: section.route, label: this.i18n.t(section.labelKey) };
    for (const screen of SUB_SCREENS) {
      const param = matchScreen(path, screen.segments);
      if (param !== null && screen.sectionId === section.id) {
        return [sectionCrumb, { id: path, label: this.i18n.t(screen.labelKey, { name: param }) }];
      }
    }
    return [];
  });

  /**
   * Whether a group of the navigation is open.
   *
   * @param groupId group to look up.
   */
  protected isOpen(groupId: string): boolean {
    return this.openGroups().includes(groupId);
  }

  /**
   * Remembers that the user opened or closed a group.
   *
   * @param groupId group that changed.
   * @param open whether it is now open.
   */
  protected setOpen(groupId: string, open: boolean): void {
    this.openGroups.update(groups =>
      open
        ? [...groups.filter(id => id !== groupId), groupId]
        : groups.filter(id => id !== groupId),
    );
  }

  /** Hides the navigation, or shows it again, and remembers the choice. */
  protected toggleNav(): void {
    this.navHidden.update(hidden => !hidden);
    try {
      localStorage.setItem(NAV_HIDDEN_KEY, String(this.navHidden()));
    } catch {
      // Storage blocked (private mode): the choice lasts until the page is reloaded.
    }
  }

  /**
   * Goes to a route of the Backoffice from the breadcrumb or the "Go to" menu.
   *
   * @param route route to navigate to.
   */
  protected goTo(route: string): void {
    void this.router.navigateByUrl(route);
  }
}
