import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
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
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { catchError, forkJoin, map, of } from 'rxjs';

import {
  GenericAttendanceItem,
  GenericAttendanceWidget,
  GenericBackpackGroup,
  GenericBackpackWidget,
  GenericButtonStyle,
  GenericCourseCard,
  GenericDrawer,
  GenericEmptyState,
  GenericGradedWorkItem,
  GenericGradedWorkWidget,
  GenericIcon,
  GenericPendingSurvey,
  GenericPendingSurveysWidget,
  GenericSkeleton,
  GenericTitle,
  GenericWidgetGrid,
  GenericWidgetLabels,
  GenericWidgetPicker,
  GenericWidgetPickerOption,
  GenericWidgetPickerSelection,
  GenericWidgetSize,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import { skipErrorToast } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  AttemptLifeOutcomeService,
  LIST_LIFE_OUTCOME_OPTIONS,
} from '../../../challenges/data-access/attempt-life-outcome.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import {
  StudentCourse,
  courseCategoryOf,
  hasXpMetrics,
  toStudentCourse,
  xpPercent,
} from '../../../courses/data-access/student-courses.models';
import { SurveysService } from '../../../courses/data-access/surveys.service';
import { pickPendingSurvey } from '../../../courses/data-access/survey-deadline';
import { PendingSurveyNoticeComponent } from '../../../courses/ui/pending-survey-notice/pending-survey-notice.component';
import {
  HOME_WIDGET_KINDS,
  HomeWidget,
  HomeWidgetKind,
  attendancePercent,
  groupBackpack,
  nextWidgetSize,
  parseWidgetLayout,
} from '../../data-access/home-widgets';
import { StudentTourService } from '../../../student-tour/student-tour.service';

const STORAGE_FEATURE = 'student-home';
const LAYOUT_KEY = 'widgets';
const KEY = 'homeSummary.student';
/** Wheel ticks closer than this belong to the same gesture (a mouse wheel spin, a trackpad swipe). */
const WHEEL_GESTURE_GAP_MS = 300;

/** Where the "see all" action of each widget goes; attendance has no page across courses. */
const WIDGET_LINKS: Partial<Record<HomeWidgetKind, string>> = {
  grades: '/attempts',
  surveys: '/courses/surveys',
  backpack: '/accounting/inventory',
};

/** Student home: the courses of the student and the widgets they chose for their summary. */
@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [
    CdkDrag,
    CdkDropList,
    GenericAttendanceWidget,
    GenericBackpackWidget,
    GenericButtonStyle,
    GenericCourseCard,
    GenericDrawer,
    GenericEmptyState,
    GenericGradedWorkWidget,
    GenericIcon,
    GenericPendingSurveysWidget,
    GenericSkeleton,
    GenericTitle,
    GenericWidgetGrid,
    GenericWidgetPicker,
    OverlayFocusDirective,
    PendingSurveyNoticeComponent,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './student-home.component.html',
  styleUrl: './student-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentHomeComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly storage = inject(OrganizationScopedStorageService);
  private readonly statsService = inject(CourseStudentStatsService);
  private readonly lifeOutcomes = inject(AttemptLifeOutcomeService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly accounting = inject(AccountingApiService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly tour = inject(StudentTourService);

  readonly cohorts = input.required<readonly CourseCohortItem[]>();

  protected readonly greeting = computed(() => {
    this.i18n.lang();
    const firstName = this.auth.currentUser()?.firstName?.trim();
    if (!firstName) return this.i18n.t('dashboard.greeting');
    return this.i18n.t('dashboard.greetingNamed', { name: firstName });
  });

  // ── Courses ──────────────────────────────────────────────

  protected readonly statsLoading = this.statsService.isLoading;
  protected readonly courses = computed(() =>
    this.cohorts().map(cohort =>
      toStudentCourse(
        cohort,
        this.statsService.statsByCourse().get(cohort.id),
        undefined,
        undefined,
        undefined,
        this.i18n.locale(),
        this.format,
      ),
    ),
  );

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  protected readonly atStart = signal(true);
  protected readonly atEnd = signal(true);
  private pendingScrollLeft: number | null = null;
  private pendingScrollUntil = 0;
  /** Time stamp of the last wheel tick that scrolled the page rather than the carousel. */
  private lastPageWheelAt = Number.NEGATIVE_INFINITY;

  constructor() {
    // A wheel gesture that starts on the page keeps scrolling the page when the pointer crosses the
    // carousel; only one that starts on the carousel moves it sideways (see onTrackWheel).
    afterNextRender(() => {
      const onPageWheel = (event: WheelEvent): void => {
        if (!this.track()?.nativeElement.contains(event.target as Node)) {
          this.lastPageWheelAt = event.timeStamp;
        }
      };
      document.addEventListener('wheel', onPageWheel, { passive: true });
      this.destroyRef.onDestroy(() => document.removeEventListener('wheel', onPageWheel));
    });
    afterNextRender(() => {
      const hasCourses = this.cohorts().length > 0;
      if (this.tour.startIfPending(hasCourses)) return;
      // `?tour=1` opens it on demand (manual testing, links from help), then leaves the URL. It is
      // read from the route: on a hard load `router.url` is not set yet when the page first renders.
      if (this.route.snapshot.queryParamMap.get('tour') !== '1') return;
      void this.router.navigate([], {
        queryParams: { tour: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.tour.start(hasCourses);
    });
    // The arrows only show when the row overflows, and each one dims at its end.
    // A resize changes the cards per view, so it is watched too.
    afterRenderEffect(onCleanup => {
      this.courses();
      this.updateEdges();
      const el = this.track()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.updateEdges());
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  protected updateEdges(): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    if (this.pendingScrollLeft !== null && Math.abs(el.scrollLeft - this.pendingScrollLeft) <= 2) {
      this.pendingScrollLeft = null;
      this.pendingScrollUntil = 0;
    }
    this.atStart.set(el.scrollLeft <= 1);
    this.atEnd.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }

  protected scrollCourses(direction: 1 | -1): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const now = Date.now();
    // Rapid clicks accumulate from the target rather than canceling smooth scroll mid-card.
    const base =
      this.pendingScrollLeft !== null && now < this.pendingScrollUntil
        ? this.pendingScrollLeft
        : el.scrollLeft;
    // The arrow at its end stays focusable (aria-disabled), so a click there does nothing.
    if (direction === -1 ? base <= 1 : base >= maxScroll - 1) return;

    const reduce = this.prefersReducedMotion();
    const firstCard = el.querySelector<HTMLElement>(':scope > li');
    const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = firstCard ? firstCard.getBoundingClientRect().width + gap : el.clientWidth;
    const next = Math.min(Math.max(0, base + direction * step), maxScroll);

    this.pendingScrollLeft = reduce ? null : next;
    this.pendingScrollUntil = reduce ? 0 : now + 600;

    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ left: next, behavior: reduce ? 'auto' : 'smooth' });
    } else if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: next - el.scrollLeft, behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  /**
   * Translates vertical mouse-wheel ticks inside the carousel into horizontal scrolling while
   * there is room in that direction, releasing vertical page scroll at either end. A gesture that
   * was already scrolling the page (ticks less than WHEEL_GESTURE_GAP_MS apart) is left to the
   * page, so scrolling down the home never gets caught by the carousel on the way.
   */
  protected onTrackWheel(event: WheelEvent): void {
    const el = this.track()?.nativeElement;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || event.deltaY === 0) return;
    if (event.timeStamp - this.lastPageWheelAt < WHEEL_GESTURE_GAP_MS) {
      this.lastPageWheelAt = event.timeStamp;
      return;
    }
    const canScroll = event.deltaY > 0 ? !this.atEnd() : !this.atStart();
    if (!canScroll) {
      // The carousel is at its end: the rest of this gesture belongs to the page.
      this.lastPageWheelAt = event.timeStamp;
      return;
    }
    event.preventDefault();
    this.pendingScrollLeft = null;
    this.pendingScrollUntil = 0;
    el.scrollBy({ left: event.deltaY, behavior: 'auto' });
  }

  /** Kit category of a course, fixed by its id so it matches "Mis cursos". */
  protected categoryOf(courseId: string): number {
    return courseCategoryOf(courseId);
  }

  protected courseHref(course: StudentCourse): string {
    return this.router.serializeUrl(this.router.createUrlTree(['/courses', course.id]));
  }

  /** In-app navigation for a plain click; modified clicks open a new tab as the link would. */
  protected openCourse(event: MouseEvent, course: StudentCourse): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigate(['/courses', course.id]);
  }

  /**
   * The line under the title: the period, and for a course whose enrollment still waits for
   * approval, that it does. Such a course has no level, lives or XP to show yet.
   */
  protected datesOf(course: StudentCourse): string {
    return this.isPending(course)
      ? this.i18n.t(`${KEY}.courses.pendingEnrollment`, { period: course.period })
      : course.period;
  }

  /** The enrollment still waits for approval: the student is not a member of the course yet. */
  protected isPending(course: StudentCourse): boolean {
    return this.statsService.pendingCourseIds()?.has(course.id) === true;
  }

  protected progressOf(course: StudentCourse): number {
    return course.stats ? xpPercent(course.stats) : 0;
  }

  protected progressLabelOf(course: StudentCourse): string {
    const stats = course.stats;
    if (!stats || !hasXpMetrics(stats)) return '';
    return this.i18n.t(`${KEY}.courses.progress`, {
      percent: xpPercent(stats),
      xp: Math.max(0, (stats.levelXp ?? 0) - (stats.currentXp ?? 0)),
    });
  }

  // ── Widgets ──────────────────────────────────────────────

  // Re-read when the organization or account scope resolves or changes, so a late scope
  // never leaves an empty grid whose next save would overwrite the stored layout.
  protected readonly layout = linkedSignal<HomeWidget[]>(() => {
    this.storage.scope();
    return parseWidgetLayout(this.storage.getItem(STORAGE_FEATURE, LAYOUT_KEY));
  });
  protected readonly pickerOpen = signal(false);

  private has(kind: HomeWidgetKind): boolean {
    return this.layout().some(widget => widget.id === kind);
  }

  protected readonly pickerOptions = computed<GenericWidgetPickerOption[]>(() =>
    HOME_WIDGET_KINDS.filter(kind => !this.has(kind)).map(kind => ({
      id: kind,
      title: this.i18n.t(`${KEY}.widgets.${kind}.title`),
      description: this.i18n.t(`${KEY}.widgets.${kind}.description`),
    })),
  );

  protected addWidget(selection: GenericWidgetPickerSelection): void {
    const id = HOME_WIDGET_KINDS.find(kind => kind === selection.id);
    if (!id || this.has(id)) return;
    this.animateBentoLayout(() => {
      this.saveLayout([...this.layout(), { id, size: selection.size }]);
    }, id);
    this.pickerOpen.set(false);
  }

  protected resizeWidget(id: HomeWidgetKind, size?: GenericWidgetSize): void {
    const current = this.layout().find(widget => widget.id === id);
    if (!current) return;
    const nextSize = size ?? nextWidgetSize(current.size);
    if (nextSize === current.size) return;
    this.animateBentoLayout(() => {
      this.saveLayout(
        this.layout().map(widget => (widget.id === id ? { ...widget, size: nextSize } : widget)),
      );
    });
  }

  protected removeWidget(id: HomeWidgetKind): void {
    const index = this.layout().findIndex(widget => widget.id === id);
    const layout = this.layout().filter(widget => widget.id !== id);
    this.animateBentoLayout(() => this.saveLayout(layout));
    void this.announcer.announce(
      this.i18n.t(`${KEY}.widgets.removed`, { title: this.titleOf(id) }),
    );
    // The menu that removed it is gone; focus the widget now in its place, or the empty box.
    const next = layout[Math.min(index, layout.length - 1)];
    this.focusAfterRender(
      next ? `[data-widget="${next.id}"] .grip` : 'generic-widget-grid[empty] button',
    );
  }

  /**
   * Records slot coordinates before a layout change and runs a FLIP transition afterwards so
   * resized, keyboard-moved, or newly added widgets settle cleanly without snapping.
   */
  private animateBentoLayout(mutate: () => void, addedId?: HomeWidgetKind): void {
    if (this.prefersReducedMotion()) {
      mutate();
      return;
    }
    const before = new Map<string, DOMRect>();
    for (const slot of this.host.nativeElement.querySelectorAll<HTMLElement>(
      '.slot[data-widget]',
    )) {
      const key = slot.getAttribute('data-widget');
      if (key) before.set(key, slot.getBoundingClientRect());
    }
    mutate();
    afterNextRender(
      () => {
        for (const slot of this.host.nativeElement.querySelectorAll<HTMLElement>(
          '.slot[data-widget]',
        )) {
          if (typeof slot.animate !== 'function') continue;
          const key = slot.getAttribute('data-widget');
          if (!key) continue;
          const after = slot.getBoundingClientRect();
          if (key === addedId) {
            slot.animate(
              [
                { opacity: 0, transform: 'translateY(8px) scale(0.985)' },
                { opacity: 1, transform: 'none' },
              ],
              { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
            );
            continue;
          }
          const prev = before.get(key);
          if (!prev) continue;
          const dx = prev.left - after.left;
          const dy = prev.top - after.top;
          const resized =
            Math.abs(prev.width - after.width) > 2 || Math.abs(prev.height - after.height) > 2;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && !resized) continue;
          slot.animate(
            [
              {
                opacity: resized ? 0.88 : 1,
                transform: `translate(${dx}px, ${dy}px)${resized ? ' scale(0.985)' : ''}`,
              },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          );
        }
      },
      { injector: this.injector },
    );
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  /** A widget dropped in another place of the grid. */
  protected dropWidget(event: CdkDragDrop<unknown>): void {
    if (event.previousIndex === event.currentIndex) return;
    const layout = [...this.layout()];
    moveItemInArray(layout, event.previousIndex, event.currentIndex);
    this.saveLayout(layout);
  }

  /** Keyboard alternative to dragging: the arrows on the grip move the widget one place. */
  protected onGripKey(event: KeyboardEvent, id: HomeWidgetKind): void {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    // Alt/Ctrl/Meta + arrow belong to the browser (back, forward, word jumps).
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const layout = [...this.layout()];
    const from = layout.findIndex(widget => widget.id === id);
    if (from < 0) return;
    // At either end it stays put, and the announcement says where it is.
    const to = Math.min(Math.max(from + step, 0), layout.length - 1);
    if (to !== from) {
      moveItemInArray(layout, from, to);
      this.animateBentoLayout(() => this.saveLayout(layout));
      // Moving the widget in the DOM drops focus; give it back to the same grip.
      this.focusAfterRender(`[data-widget="${id}"] .grip`);
    }
    void this.announcer.announce(
      this.i18n.t(`${KEY}.widgets.moved`, {
        title: this.titleOf(id),
        position: to + 1,
        total: layout.length,
      }),
    );
  }

  protected moveLabelOf(id: HomeWidgetKind, index: number): string {
    return this.i18n.t(`${KEY}.widgets.move`, {
      title: this.titleOf(id),
      position: index + 1,
      total: this.layout().length,
    });
  }

  /** Example data of the picker previews, with the student's own course names when there are. */
  protected readonly samples = computed(() => {
    const t = (key: string): string => this.i18n.t(`${KEY}.widgets.preview.${key}`);
    const names = this.courses().map(course => course.name);
    const course = (index: number): string => names[index] ?? t('course');
    return {
      grades: [
        { id: 'g1', title: t('grade1'), subtitle: course(0), score: 95, maxScore: 100 },
        { id: 'g2', title: t('grade2'), subtitle: course(1), score: 78, maxScore: 100 },
      ] satisfies GenericGradedWorkItem[],
      attendance: [
        { id: 'a1', course: course(0), percent: 92, category: 1 },
        { id: 'a2', course: course(1), percent: 75, category: 2 },
      ] satisfies GenericAttendanceItem[],
      surveys: [
        { id: 's1', title: t('survey'), detail: course(0) },
      ] satisfies GenericPendingSurvey[],
      backpack: [
        {
          id: 'b1',
          course: course(0),
          category: 1,
          items: [
            { id: 'i1', label: t('item1'), quantity: 2 },
            { id: 'i2', label: t('item2'), quantity: 1 },
          ],
        },
      ] satisfies GenericBackpackGroup[],
    };
  });

  protected openWidgetPage(id: HomeWidgetKind): void {
    const link = WIDGET_LINKS[id];
    if (link) void this.router.navigateByUrl(link);
  }

  protected actionLabelOf(id: HomeWidgetKind): string {
    return WIDGET_LINKS[id] ? this.i18n.t(`${KEY}.widgets.${id}.action`) : '';
  }

  private saveLayout(layout: HomeWidget[]): void {
    this.layout.set(layout);
    this.storage.setItem(STORAGE_FEATURE, LAYOUT_KEY, JSON.stringify(layout));
  }

  protected readonly widgetLabels = computed<GenericWidgetLabels>(() => ({
    menu: (title: string): string => this.i18n.t(`${KEY}.widgets.menu`, { title }),
    resize: this.i18n.t(`${KEY}.widgets.resize`),
    remove: this.i18n.t(`${KEY}.widgets.remove`),
    sizes: {
      mini: this.i18n.t(`${KEY}.widgets.sizes.mini`),
      medium: this.i18n.t(`${KEY}.widgets.sizes.medium`),
      large: this.i18n.t(`${KEY}.widgets.sizes.large`),
    },
  }));

  protected readonly pickerLabels = computed(() => {
    const sizes: Record<GenericWidgetSize, string> = {
      mini: this.i18n.t(`${KEY}.widgets.sizes.mini`),
      medium: this.i18n.t(`${KEY}.widgets.sizes.medium`),
      large: this.i18n.t(`${KEY}.widgets.sizes.large`),
    };
    return {
      sizeGroup: (title: string): string => this.i18n.t(`${KEY}.widgets.sizeGroup`, { title }),
      sizes,
      add: this.i18n.t(`${KEY}.widgets.addOne`),
      addFor: (title: string, size: string): string =>
        this.i18n.t(`${KEY}.widgets.addFor`, { title, size }),
      empty: this.i18n.t(`${KEY}.widgets.allAdded`),
    };
  });

  /** Texts every widget needs: its empty message and the name of its loading state. */
  protected labelsOf(id: HomeWidgetKind): { empty: string; loading: string } {
    return {
      empty: this.i18n.t(`${KEY}.widgets.${id}.empty`),
      loading: this.i18n.t(`${KEY}.widgets.loading`, {
        title: this.i18n.t(`${KEY}.widgets.${id}.title`),
      }),
    };
  }

  protected titleOf(id: HomeWidgetKind): string {
    return this.i18n.t(`${KEY}.widgets.${id}.title`);
  }

  private courseNameOf(cohortId: string): string {
    return this.courses().find(course => course.id === cohortId)?.name ?? '';
  }

  // Memoize per-widget presence as booleans so reordering/resizing layout never re-fires resource params.
  private readonly hasGrades = computed(() => this.has('grades'));
  private readonly hasAttendance = computed(() => this.has('attendance'));
  private readonly hasBackpack = computed(() => this.has('backpack'));
  private readonly gradedQuery = computed(() =>
    this.hasGrades()
      ? ({ page: 0, size: 10, search: '', status: 'COMPLETED', type: '' } as const)
      : undefined,
  );

  // Each widget reads its data only while it is on the home. A widget that cannot load shows
  // its empty state and the rest of the home stays usable, so these reads are quiet.

  // error-toast-exempt: a failed read leaves the grades widget empty on purpose.
  private readonly gradedAttempts = inject(MyAttemptsService).resource(
    () => this.gradedQuery(),
    skipErrorToast,
  );
  private readonly gradeCandidates = computed(() =>
    (this.gradedAttempts.hasValue() ? (this.gradedAttempts.value()?.data ?? []) : []).filter(
      attempt => attempt.detail.score !== null,
    ),
  );
  /** A score counts only once its life outcome is confirmed, as in the attempts list. */
  private readonly confirmedGrades = rxResource({
    params: () => this.gradeCandidates(),
    stream: ({ params }) =>
      params.length
        ? forkJoin(
            params.map(attempt =>
              this.lifeOutcomes
                .resolve(attempt.detail.attemptId, LIST_LIFE_OUTCOME_OPTIONS)
                .pipe(
                  map(outcome => (outcome.kind === 'confirmed' ? attempt.detail.attemptId : null)),
                ),
            ),
          )
        : of([]),
  });
  protected readonly gradesLoading = computed(
    () => this.gradedAttempts.isLoading() || this.confirmedGrades.isLoading(),
  );
  protected readonly grades = computed<GenericGradedWorkItem[]>(() => {
    const confirmed = this.confirmedGrades.hasValue() ? this.confirmedGrades.value() : [];
    return this.gradeCandidates()
      .filter(attempt => confirmed.includes(attempt.detail.attemptId))
      .map(attempt => {
        const day = attempt.detail.completedAt ?? attempt.detail.submittedAt;
        const course = this.courseNameOf(attempt.courseId);
        return {
          id: attempt.detail.attemptId,
          title: attempt.title ?? this.i18n.t(`${KEY}.widgets.grades.untitled`),
          subtitle: day ? `${course} · ${this.format.date(day)}` : course,
          score: attempt.detail.effectiveScore ?? attempt.detail.score,
          maxScore: 100,
        };
      });
  });

  /**
   * Courses a per-course widget reads: the ones whose enrollment is validated. A pending one is
   * skipped, since Course and Accounting answer 403 for it, and nothing is read until it is known
   * which ones are pending.
   */
  private readonly validatedCourseIds = computed<string[] | undefined>(() => {
    const pending = this.statsService.pendingCourseIds();
    if (!pending) return undefined;
    return this.cohorts()
      .map(cohort => cohort.id)
      .filter(id => !pending.has(id));
  });
  private readonly attendanceCourseIds = computed(() =>
    this.hasAttendance() ? this.validatedCourseIds() : undefined,
  );
  private readonly backpackCourseIds = computed(() =>
    this.hasBackpack() ? this.validatedCourseIds() : undefined,
  );

  /** A per-course widget on the home that still waits to know which courses are pending. */
  private waitsForCourses(kind: HomeWidgetKind): boolean {
    return this.has(kind) && this.statsService.pendingCourseIds() === undefined;
  }

  private readonly attendanceHistory = rxResource({
    params: () => this.attendanceCourseIds(),
    stream: ({ params }) =>
      params.length
        ? forkJoin(
            params.map(id =>
              // error-toast-exempt: a course whose attendance cannot be read is left out.
              this.attendanceService.getMyHistory(id).pipe(
                map(history => ({ id, history })),
                catchError(() => of(null)),
              ),
            ),
          )
        : of([]),
  });
  protected readonly attendance = computed<GenericAttendanceItem[]>(() => {
    if (!this.attendanceHistory.hasValue()) return [];
    return this.courses().flatMap(course => {
      const entry = (this.attendanceHistory.value() ?? []).find(item => item?.id === course.id);
      const percent = entry ? attendancePercent(entry.history) : null;
      if (!entry || percent === null) return [];
      return [
        {
          id: course.id,
          course: course.name,
          percent,
          detail: this.i18n.t(`${KEY}.widgets.attendance.detail`, {
            absences: entry.history.absences,
            classes: entry.history.classesGiven,
          }),
          category: this.categoryOf(course.id),
        },
      ];
    });
  });
  protected readonly attendanceLabels = computed(() => ({
    ...this.labelsOf('attendance'),
    barFor: (course: string): string => this.i18n.t(`${KEY}.widgets.attendance.barFor`, { course }),
  }));

  // Always read: the reminder at the top shows even when the surveys widget is not on the home.
  private readonly pendingSurveys = inject(SurveysService).pendingSurveysResource(() => true);
  /** The survey the reminder talks about: the same one "Mis cursos" picks (see survey-deadline). */
  protected readonly surveyNotice = computed(() => {
    const pending = this.pendingSurveys.hasValue() ? (this.pendingSurveys.value() ?? []) : [];
    return pickPendingSurvey(pending, new Date()) ?? null;
  });
  protected readonly surveys = computed<GenericPendingSurvey[]>(() =>
    (this.pendingSurveys.hasValue() ? (this.pendingSurveys.value() ?? []) : []).map(survey => ({
      id: survey.surveyId,
      title: survey.title,
      detail: survey.subjectName,
    })),
  );
  protected readonly surveysLabels = computed(() => ({
    ...this.labelsOf('surveys'),
    pending: this.i18n.t(`${KEY}.widgets.surveys.pending`),
    subtitle: this.i18n.t(`${KEY}.widgets.surveys.subtitle`),
  }));

  private readonly inventories = rxResource({
    params: () => this.backpackCourseIds(),
    stream: ({ params }) =>
      params.length
        ? forkJoin(
            params.map(id =>
              this.accounting.getMyItems(id).pipe(
                map(inventory => ({ id, items: groupBackpack(inventory.items ?? []) })),
                // error-toast-exempt: a course whose items cannot be read is left out.
                catchError(() => of(null)),
              ),
            ),
          )
        : of([]),
  });
  protected readonly backpack = computed<GenericBackpackGroup[]>(() => {
    if (!this.inventories.hasValue()) return [];
    return this.courses().flatMap(course => {
      const entry = (this.inventories.value() ?? []).find(item => item?.id === course.id);
      return entry?.items.length
        ? [
            {
              id: course.id,
              course: course.name,
              category: this.categoryOf(course.id),
              items: entry.items,
            },
          ]
        : [];
    });
  });
  protected readonly backpackLabels = computed(() => ({
    ...this.labelsOf('backpack'),
    total: (count: number): string => this.i18n.t(`${KEY}.widgets.backpack.total`, { count }),
    more: (count: number): string => this.i18n.t(`${KEY}.widgets.backpack.more`, { count }),
    itemsOf: (course: string): string => this.i18n.t(`${KEY}.widgets.backpack.itemsOf`, { course }),
  }));

  protected readonly gradesLabels = computed(() => ({
    ...this.labelsOf('grades'),
    delivered: this.i18n.t(`${KEY}.widgets.grades.delivered`),
  }));

  protected readonly attendanceLoading = computed(
    () => this.waitsForCourses('attendance') || this.attendanceHistory.isLoading(),
  );
  protected readonly surveysLoading = this.pendingSurveys.isLoading;
  protected readonly backpackLoading = computed(
    () => this.waitsForCourses('backpack') || this.inventories.isLoading(),
  );
}
