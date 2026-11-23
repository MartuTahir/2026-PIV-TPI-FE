import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCourseCard,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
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
import { StudentTourService } from '../../../student-tour/student-tour.service';

const KEY = 'homeSummary.student';
/** Wheel ticks closer than this belong to the same gesture (a mouse wheel spin, a trackpad swipe). */
const WHEEL_GESTURE_GAP_MS = 300;

/** Student home: the greeting, the pending survey reminder and the courses of the student. */
@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [
    GenericButtonStyle,
    GenericCourseCard,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericTitle,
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
  private readonly statsService = inject(CourseStudentStatsService);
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
  private tourStartHandled = false;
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
    afterRenderEffect(() => {
      if (this.tourStartHandled || this.statsLoading()) return;
      this.tourStartHandled = true;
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

  // ── Survey reminder ──────────────────────────────────────

  private readonly pendingSurveys = inject(SurveysService).pendingSurveysResource(() => true);
  /** The survey the reminder talks about: the same one "Mis cursos" picks (see survey-deadline). */
  protected readonly surveyNotice = computed(() => {
    const pending = this.pendingSurveys.hasValue() ? (this.pendingSurveys.value() ?? []) : [];
    return pickPendingSurvey(pending, new Date()) ?? null;
  });
}
