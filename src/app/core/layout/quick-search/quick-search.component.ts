import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericIcon, type GenericIconName, GenericSearchField } from '@2026-p4-fe/ui';

import { courseSwitcherNames } from '../../../features/accounting/pages/accounting-page/course-switcher-names';
import {
  hasCohortWriteRole,
  isCohortStudent,
} from '../../../features/courses/data-access/cohort-context.facade';
import { canViewCohortDashboard } from '../../../features/courses/data-access/cohort-dashboard-access';
import { cohortDisplayName } from '../../../features/courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../features/courses/data-access/courses.service';
import {
  type NavTab,
  PROFESSOR_COURSE_TABS,
  STUDENT_COURSE_TABS,
} from '../../../features/courses/ui/cohort-professor-nav/cohort-professor-nav.component';
import { RegionalFormatService } from '../../format';
import { I18nPort, TPipe } from '../../i18n';
import {
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../organization/organization-route.util';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { injectCurrentUrl, NavItem, primaryRole } from '../navigation/navigation';

interface QuickSearchEntry {
  readonly path: string;
  readonly label: string;
  readonly description?: string;
  readonly icon: GenericIconName;
}

const RECENT_KEY_PREFIX = 'quick-search-recent:';
const MAX_RECENT = 3;
const MAX_RESULTS = 6;

function readRecents(key: string): QuickSearchEntry[] {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(stored) ? (stored as QuickSearchEntry[]).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

/** Case and accents do not count: "programacion" finds "Programación". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * "Ir a…" of the top bar: typing in its field lists, right under it, the courses, the tabs of a
 * course (the one on screen first) and the sections of the session, plus the last picks. Ctrl K or
 * Cmd K focuses it. The courses load the first time it opens. A professor's tabs follow the same
 * rules as the course bar, so nothing here opens on a route that sends the person away.
 */
@Component({
  selector: 'app-quick-search',
  standalone: true,
  imports: [GenericIcon, GenericSearchField, NgTemplateOutlet, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quick-search.component.html',
  styleUrl: './quick-search.component.css',
  host: {
    '(document:keydown.control.k)': 'focusField($event)',
    '(document:keydown.meta.k)': 'focusField($event)',
  },
})
export class QuickSearchComponent {
  /** The session's own destinations, from the shell navigation. */
  readonly destinations = input<readonly NavItem[]>([]);
  readonly routePrefix = input('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly router = inject(Router);
  private readonly url = injectCurrentUrl();
  private readonly permissions = inject(PermissionsService);
  private readonly tokenStore = inject(TokenStoreService);

  protected readonly open = signal(false);
  protected readonly query = signal('');
  /** Per person: a shared browser must not show one account the picks of another. */
  private readonly recentKey = RECENT_KEY_PREFIX + (this.tokenStore.userId() ?? '');
  protected readonly recents = signal(readRecents(this.recentKey));

  /** Stays true after the first opening, so the list is not asked for again. */
  private readonly opened = signal(false);
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => this.opened());

  private readonly entries = computed<QuickSearchEntry[]>(() => {
    if (!this.opened()) return [];
    const currentPath = stripOrganizationRoutePrefix(this.url());
    const cohorts = [...(this.cohorts.value()?.content ?? [])].sort(
      (a, b) =>
        Number(currentPath.startsWith(`/courses/${b.id}`)) -
        Number(currentPath.startsWith(`/courses/${a.id}`)),
    );
    const names = courseSwitcherNames(
      this.i18n,
      this.regionalFormat,
      cohorts.map(cohort => ({
        courseId: cohort.id,
        courseName: cohortDisplayName(cohort),
        startDate: cohort.startDate,
        endDate: cohort.endDate,
      })),
    );
    const courses = cohorts.flatMap((cohort, index): QuickSearchEntry[] => {
      const coursePath = `/courses/${cohort.id}`;
      const name = names[index].name;
      const isStudent = isCohortStudent(null, cohort, primaryRole(this.tokenStore.roles()));
      const tabs = isStudent ? STUDENT_COURSE_TABS : this.professorTabs(cohort);
      return [
        {
          path: this.scoped(coursePath),
          label: name,
          description: this.i18n.t('navbar.quickSearch.course'),
          icon: 'book',
        },
        ...tabs
          .filter(tab => tab.id !== 'general')
          .map(tab => ({
            path: this.scoped(`${coursePath}/${tab.path}`),
            label: this.i18n.t(tab.label),
            description: name,
            icon: tab.icon,
          })),
      ];
    });
    return [
      ...courses,
      ...this.destinations().map((item): QuickSearchEntry => ({
        path: this.scoped(item.path),
        label: this.i18n.t(item.labelKey),
        icon: item.path === '/dashboard' ? 'home' : 'folder',
      })),
    ];
  });

  /** The tabs the course bar would show this professor, without loading their membership. */
  private professorTabs(cohort: Parameters<typeof hasCohortWriteRole>[1]): readonly NavTab[] {
    const role = primaryRole(this.tokenStore.roles());
    const canWrite = hasCohortWriteRole(null, cohort, role);
    const allowed: Partial<Record<string, boolean>> = {
      dashboard: canWrite || canViewCohortDashboard(null, role),
      'teacher-panel': this.permissions.can('viewTeacherPanel'),
      attendance: this.permissions.can('readCourseAttendance'),
      integrity: this.permissions.can('viewAttemptEvidence'),
      market: canWrite,
    };
    return PROFESSOR_COURSE_TABS.filter(tab => allowed[tab.id] ?? true);
  }

  protected readonly results = computed(() => {
    const query = fold(this.query().trim());
    return this.entries()
      .filter(({ label, description }) => fold(`${label} ${description ?? ''}`).includes(query))
      .slice(0, MAX_RESULTS);
  });

  protected focusField(event: Event): void {
    event.preventDefault();
    this.host.nativeElement.querySelector('input')?.focus();
  }

  protected openPanel(): void {
    this.opened.set(true);
    this.open.set(true);
  }

  /** Closes when the focus leaves for something outside, not when it moves to a result. */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!(event.currentTarget as HTMLElement).contains(next)) this.open.set(false);
  }

  /** Enter in the field goes to the first result, the one the panel highlights. */
  protected goToFirst(event: Event): void {
    event.preventDefault();
    const first = this.results()[0];
    if (!first) return;
    this.picked(first);
    void this.router.navigateByUrl(first.path);
  }

  protected picked(entry: QuickSearchEntry): void {
    const recents = [entry, ...this.recents().filter(({ path }) => path !== entry.path)];
    this.recents.set(recents.slice(0, MAX_RECENT));
    localStorage.setItem(this.recentKey, JSON.stringify(this.recents()));
    this.query.set('');
    this.open.set(false);
  }

  /** The arrows walk from the field through the entries, in the order they show. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      // Back to the field first: the result that had the focus goes away with the panel.
      this.host.nativeElement.querySelector('input')?.focus();
      this.open.set(false);
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const form = event.currentTarget as HTMLElement;
    const stops = Array.from(form.querySelectorAll<HTMLElement>('input, a.entry'));
    const current = stops.indexOf(document.activeElement as HTMLElement);
    stops[Math.max(0, Math.min(stops.length - 1, current + step))]?.focus();
  }

  private scoped(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }
}
