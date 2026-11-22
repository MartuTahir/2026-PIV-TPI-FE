import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { GenericButton, GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../../../core/organization/organization-route.util';

export interface NavTab {
  id: string;
  /** i18n key of the tab label. */
  label: string;
  path: string;
  icon: GenericIconName;
  exact?: boolean;
}

/** The course content: the first tab of both the professor and the student navigation. */
const GENERAL_TAB: NavTab = {
  id: 'general',
  label: 'courses.nav.general',
  path: 'general',
  icon: 'folder',
  exact: true,
};

/** Every tab a professor can get; `navTabs` applies the pack and the cohort state. */
export const PROFESSOR_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'dashboard', label: 'courses.nav.dashboard', path: 'dashboard', icon: 'home' },
  {
    id: 'teacher-panel',
    label: 'courses.nav.teacherPanel',
    path: 'teacher-panel',
    icon: 'trending-up',
  },
  {
    id: 'participants',
    label: 'courses.nav.participants',
    path: 'participants',
    icon: 'user',
  },
  { id: 'attendance', label: 'courses.nav.attendance', path: 'attendance', icon: 'check' },
  { id: 'grades', label: 'courses.nav.grades', path: 'grades', icon: 'star' },
  {
    id: 'review-queue',
    label: 'courses.nav.reviewQueue',
    path: 'review-queue',
    icon: 'search',
  },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
  // The staff's tab holds the shop and the movements of the course, so it is named Economía.
  { id: 'market', label: 'courses.nav.economy', path: 'market', icon: 'bag' },
  {
    id: 'ai-consumption',
    label: 'courses.nav.aiConsumption',
    path: 'ai-consumption/providers',
    icon: 'bot',
  },
];

/** Tabs a student sees: Mi progreso holds their attempts, attendance and wellbeing. */
export const STUDENT_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'progress', label: 'courses.nav.myProgress', path: 'progress', icon: 'map' },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'market', label: 'courses.nav.market', path: 'market', icon: 'bag' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
];

/** The student's notebook (llm-service): between the course content and Mi progreso. */
const NOTEBOOK_TAB: NavTab = {
  id: 'notebook',
  label: 'courses.nav.myNotebook',
  path: 'notebook',
  icon: 'book',
};

/** Puts the notebook right after "General", where the student starts reading the course. */
function withNotebookTab(tabs: readonly NavTab[]): NavTab[] {
  const general = tabs.findIndex(tab => tab.id === GENERAL_TAB.id);
  return [...tabs.slice(0, general + 1), NOTEBOOK_TAB, ...tabs.slice(general + 1)];
}

/** The student's AI credits: only listed in a course with AI enabled (see studentCourseTabs). */
const MY_AI_CREDITS_TAB: NavTab = {
  id: 'my-ai-credits',
  label: 'courses.nav.myAiCredits',
  path: 'my-ai-credits',
  icon: 'star',
};

/** Ordered navigation tabs visible to a student in a course, filtered by permissions. */
export function studentCourseTabs(aiEnabled: boolean, hiddenTabs: readonly string[]): NavTab[] {
  // The student's AI credits and notebook exist only in a course with AI enabled, so the tabs
  // join here and not in STUDENT_COURSE_TABS, which the quick search offers for every course.
  const tabs = aiEnabled
    ? [...withNotebookTab(STUDENT_COURSE_TABS), MY_AI_CREDITS_TAB]
    : STUDENT_COURSE_TABS;
  return tabs.filter(tab => !hiddenTabs.includes(tab.id));
}

/**
 * Presentational navigation bar for the professor and student cohort layout.
 * Keyboard accessible, with semantic navigation links and active route highlighting.
 */
@Component({
  selector: 'app-cohort-professor-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, GenericButton, GenericIcon, TPipe],
  template: `
    <nav class="cohort-nav" [attr.aria-label]="'courses.nav.aria' | t">
      <div class="nav-container" #scrollBox (scroll)="updateScrollState()">
        <ul class="nav-list" role="menubar">
          @for (tab of navTabs(); track tab.id) {
            <li
              role="none"
              class="nav-item"
              routerLinkActive
              #activeLink="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
            >
              <a
                class="nav-link"
                role="menuitem"
                [routerLink]="tabLink(tab)"
                [class.active]="tab.id === 'ai-consumption' ? aiAreaActive() : activeLink.isActive"
                [attr.aria-current]="
                  (tab.id === 'ai-consumption' ? aiAreaActive() : activeLink.isActive)
                    ? 'page'
                    : null
                "
                [attr.aria-label]="
                  (tab.id === 'ai-consumption'
                    ? aiEnabled()
                      ? 'courses.settings.aiEnabled'
                      : 'courses.settings.aiDisabled'
                    : tab.label
                  ) | t
                "
              >
                <generic-icon [name]="tab.icon" [size]="16" [label]="tab.label | t" />
                @if (tab.id === 'ai-consumption') {
                  <span
                    class="ai-status"
                    [class.ai-enabled]="aiEnabled()"
                    [class.ai-disabled]="!aiEnabled()"
                  >
                    <span class="ai-dot" aria-hidden="true"></span>
                    {{ tab.label | t }}
                  </span>
                } @else {
                  <span class="nav-label">{{ tab.label | t }}</span>
                }
              </a>
            </li>
          }
        </ul>
      </div>
    </nav>
    <!-- Outside the bar, under its bottom line, so the arrows never take room from the tabs. The row
         is always laid out (only hidden) so the course content does not jump when it shows up. -->
    <div class="scroll-controls" [class.scroll-controls-hidden]="!overflowing()">
      <generic-button
        #startArrow
        variant="quiet"
        size="sm"
        iconOnly
        [disabled]="!canScrollStart()"
        [ariaLabel]="'courses.nav.scrollStart' | t"
        (click)="scrollTabs(-1)"
      >
        <generic-icon name="arrow-left" [size]="14" aria-hidden="true" />
      </generic-button>
      <generic-button
        #endArrow
        variant="quiet"
        size="sm"
        iconOnly
        [disabled]="!canScrollEnd()"
        [ariaLabel]="'courses.nav.scrollEnd' | t"
        (click)="scrollTabs(1)"
      >
        <generic-icon name="arrow-right" [size]="14" aria-hidden="true" />
      </generic-button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .cohort-nav {
      width: 100%;
      max-width: 100%;
      margin: 0;
      padding: 0 2rem;
      background: var(--tpi-surface);
      border-bottom: 2px solid var(--tpi-border);
      box-shadow: 0 2px 4px rgb(0 0 0 / 6%);
    }

    .scroll-controls {
      display: flex;
      justify-content: flex-end;
      gap: 0;
      padding: 0.125rem 2rem 0;
    }

    /* Hidden, not removed: it keeps its height and leaves the tab order and the a11y tree. */
    .scroll-controls-hidden {
      visibility: hidden;
    }

    /* Touch screens (phones, tablets) swipe the bar, so the arrows and their room go away there.
       A laptop with a touchscreen keeps them: its primary pointer is still the mouse/trackpad. */
    @media (hover: none) and (pointer: coarse) {
      .scroll-controls {
        display: none;
      }
    }

    /* The row scrolls sideways, which clips what hangs out of it: the room below keeps the whole
       underline of the active tab (it overlaps the line of the bar by 2px). */
    .nav-container {
      min-width: 0;
      display: flex;
      align-items: center;
      padding-bottom: 2px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .nav-container::-webkit-scrollbar {
      display: none;
    }

    .nav-list {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .nav-item {
      display: inline-block;
    }

    .nav-link {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      /* Inactive tabs stay readable on the dark bar; only the active one takes the accent. */
      color: color-mix(in srgb, var(--tpi-text) 78%, transparent);
      text-decoration: none;
      font-size: var(--fs-body);
      font-weight: 500;
      border-bottom: 3px solid transparent;
      margin-bottom: -2px;
      transition:
        color 0.15s ease,
        border-color 0.15s ease;
      white-space: nowrap;
    }

    /* A neutral underline on hover, so a hovered tab never looks like the active one. */
    .nav-link:hover {
      color: var(--tpi-text);
      border-bottom-color: var(--tpi-border);
    }

    .nav-link:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
      border-radius: 4px;
    }

    .nav-link.active {
      color: var(--tpi-primary);
      border-bottom-color: var(--tpi-primary);
      font-weight: 700;
      background: color-mix(in srgb, var(--tpi-primary) 8%, transparent);
      border-radius: var(--radius-sm, 4px) var(--radius-sm, 4px) 0 0;
    }

    .ai-status {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .ai-enabled {
      color: var(--tpi-success);
    }

    .ai-disabled {
      color: var(--tpi-danger);
    }

    .ai-dot {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    .nav-label {
      display: inline-block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorNavComponent {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly scrollBox = viewChild.required<ElementRef<HTMLElement>>('scrollBox');
  private readonly startArrow = viewChild.required('startArrow', { read: GenericButton });
  private readonly endArrow = viewChild.required('endArrow', { read: GenericButton });
  private readonly startArrowHost = viewChild.required<string, ElementRef<HTMLElement>>(
    'startArrow',
    {
      read: ElementRef,
    },
  );
  private readonly endArrowHost = viewChild.required<string, ElementRef<HTMLElement>>('endArrow', {
    read: ElementRef,
  });
  /** Whether tabs are hidden before / after the visible part of the bar (narrow screens). */
  protected readonly canScrollStart = signal(false);
  protected readonly canScrollEnd = signal(false);
  protected readonly overflowing = computed(() => this.canScrollStart() || this.canScrollEnd());
  private readonly navigation = toSignal(
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)),
  );
  protected readonly scopedRoot = computed(() => {
    this.navigation();
    const prefix = organizationPathPrefix(this.router.url);
    return scopeOrganizationPath(prefix, '/courses');
  });

  constructor() {
    // Re-measure the bar after every render that changes the tabs, and whenever its width changes.
    afterRenderEffect(() => {
      this.navTabs();
      this.updateScrollState();
    });
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.updateScrollState());
      // The box changes with the window; the list changes when the labels do (language, fonts
      // loading late, the AI status) while the box keeps its width.
      afterNextRender(() => {
        const box = this.scrollBox().nativeElement;
        observer.observe(box);
        const list = box.firstElementChild;
        if (list) {
          observer.observe(list);
        }
      });
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  /** Recomputes which arrows are needed from the current scroll position of the bar. */
  protected updateScrollState(): void {
    const box = this.scrollBox().nativeElement;
    // 1px of tolerance: browsers report fractional widths when the page is zoomed.
    const canStart = box.scrollLeft > 1;
    const canEnd = box.scrollLeft + box.clientWidth < box.scrollWidth - 1;
    // A disabled button drops its focus to <body>: hand it to the other arrow once the render has
    // enabled that one (a disabled button cannot take the focus).
    const focused = box.ownerDocument.activeElement;
    const next =
      !canEnd && canStart && this.endArrowHost().nativeElement.contains(focused)
        ? this.startArrow()
        : !canStart && canEnd && this.startArrowHost().nativeElement.contains(focused)
          ? this.endArrow()
          : null;
    this.canScrollStart.set(canStart);
    this.canScrollEnd.set(canEnd);
    if (next) {
      afterNextRender(() => next.focus(), { injector: this.injector });
    }
  }

  /** Moves the bar most of its visible width towards the start (-1) or the end (1). */
  protected scrollTabs(direction: -1 | 1): void {
    const box = this.scrollBox().nativeElement;
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollBy({
      left: direction * box.clientWidth * 0.8,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }

  protected tabLink(tab: NavTab): string[] {
    const root = this.scopedRoot();
    return tab.id === 'ai-consumption'
      ? [root, this.cohortId(), 'ai-consumption', 'providers']
      : [root, this.cohortId(), tab.path];
  }

  readonly aiAreaActive = computed(() => {
    this.navigation();
    const url = stripOrganizationRoutePrefix(this.router.url);
    return url.startsWith(`/courses/${this.cohortId()}/ai-consumption`);
  });
  readonly cohortId = input.required<string>();
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly aiEnabled = input<boolean>(false);
  /** Tabs the member's pack cannot open (their endpoints would answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);
  readonly isArchived = input<boolean>(false);
  /** Whether the user can read the summary tab; off until the layout knows the membership. */
  readonly canViewDashboard = input<boolean>(false);
  /** Whether the user holds the code of the teacher panel; off hides its tab. */
  readonly canViewTeacherPanel = input<boolean>(false);
  /** Whether the user can read attempt evidence: the capability the review queue route asks for. */
  readonly canViewAttemptEvidence = input<boolean>(false);
  readonly navTabs = computed(() => {
    const hidden = this.hiddenTabs();
    if (this.isStudent()) {
      return studentCourseTabs(this.aiEnabled(), hidden);
    }
    return PROFESSOR_COURSE_TABS.filter(
      tab =>
        !hidden.includes(tab.id) &&
        (tab.id !== 'dashboard' || this.canViewDashboard()) &&
        (tab.id !== 'teacher-panel' || this.canViewTeacherPanel()) &&
        (tab.id !== 'review-queue' || this.canViewAttemptEvidence()) &&
        (tab.id !== 'market' || (this.canWrite() && !this.isArchived())),
    );
  });
}
