import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

<<<<<<< HEAD
import { catchError, of } from 'rxjs';
=======
import { catchError, forkJoin, map, of } from 'rxjs';
>>>>>>> origin/develop

import {
  AppearanceService,
  GenericButtonStyle,
  GenericIcon,
  GenericInsigniaIcon,
  GenericProgress,
  GenericSkeleton,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import { skipErrorToast } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
<<<<<<< HEAD
import { MascotComponent, MascotMood } from '../../../../core/ui/mascot/mascot.component';
=======
import { MascotVisibilityService } from '../../../../core/mascot/mascot-visibility.service';
import { MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { PlatformMascotComponent } from '../../../../core/ui/mascot/platform-mascot.component';
>>>>>>> origin/develop
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import {
  AttemptLifeOutcomeService,
  LIST_LIFE_OUTCOME_OPTIONS,
} from '../../../challenges/data-access/attempt-life-outcome.service';
import { MyAttempt, myAttemptAction } from '../../../challenges/data-access/my-attempts.models';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  StudentCourse,
  hasXpMetrics,
  toStudentCourse,
  xpPercent,
} from '../../../courses/data-access/student-courses.models';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { SurveysService } from '../../../courses/data-access/surveys.service';
import { CourseAuctionsStudentService } from '../../../marketplace/data-access/course-auctions-student.service';
import { CourseGoalsStudentService } from '../../../marketplace/data-access/course-goals-student.service';
import { RankingDataPort } from '../../../ranking/data-access/ranking-data.port';
import { badgeShowcaseItem } from '../../../roadmap/data-access/badges/badge-showcase';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { insignia3dImageOf } from '../../../roadmap/ui/badge-icons/insignia-3d';
import { injectInsigniaThemeKey } from '../../../roadmap/ui/badge-icons/insignia-theme-key';
import { SeenLevels, parseSeenLevels, risenCourse } from '../../data-access/level-memory';
import { studentReminders } from '../../data-access/student-reminders';
import { StudentProgressService } from '../../data-access/student-progress.service';

const TUTORIAL_STEPS = 4;
const LEVELS_FEATURE = 'student-home';
const LEVELS_KEY = 'seen-levels';
const FILL_MS = 900;
const PROGRESS_BLOCKS = 10;
/** From this share of the level on, the course counts as about to level up. */
const NEAR_LEVEL_PERCENT = 80;

/** XP still missing to leave the current level, or `null` when the course does not report it. */
function xpLeft(course: StudentCourse): number | null {
  const stats = course.stats;
  return stats && hasXpMetrics(stats) ? (stats.levelXp ?? 0) - (stats.currentXp ?? 0) : null;
}

/** Longest the home waits for its data before it shows what it has. */
const MAX_WAIT_MS = 4000;

/** Student home: the robot says what comes next, and the page grows with what the student does. */

@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [
    GenericSkeleton,
    RouterLink,
    GenericButtonStyle,
    GenericIcon,
    GenericInsigniaIcon,
    GenericProgress,
    GenericXpBar,
<<<<<<< HEAD
    MascotComponent,
=======
    PlatformMascotComponent,
>>>>>>> origin/develop
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './student-home.component.html',
  styleUrl: './student-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentHomeComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly auth = inject(AuthService);
  private readonly statsService = inject(CourseStudentStatsService);
  private readonly stats = this.statsService.statsByCourse;
  private readonly attemptsService = inject(MyAttemptsService);
<<<<<<< HEAD

  private readonly storage = inject(OrganizationScopedStorageService);
  private readonly appearance = inject(AppearanceService);
=======
  private readonly lifeOutcomes = inject(AttemptLifeOutcomeService);

  private readonly storage = inject(OrganizationScopedStorageService);
  private readonly appearance = inject(AppearanceService);
  protected readonly mascotKind = inject(MascotVisibilityService).appMascot;
>>>>>>> origin/develop

  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly firstName = input('');

  /** Blocks on the progress bars: part of the game look, the sober appearance keeps them plain. */
  protected readonly arcade = computed(() => this.appearance.appearance() === 'arcade');

  protected readonly courseCards = computed(() =>
    this.cohorts().map(cohort => toStudentCourse(cohort, this.stats().get(cohort.id))),
  );

  // Quiet: a failure only hides the blocks that need the attempts.
  protected readonly attempts = this.attemptsService.resource(
    () => ({ page: 0, size: 10, search: '', status: '', type: '' }),
    skipErrorToast,
  );
  private readonly openAttempts = this.attemptsService.resource(
    () => ({ page: 0, size: 1, search: '', status: 'STARTED', type: '' }),
    skipErrorToast,
<<<<<<< HEAD
  );
  // An attempt still provisioning is open too: the student resumes it like a started one.
  private readonly provisioningAttempts = this.attemptsService.resource(
    () => ({ page: 0, size: 1, search: '', status: 'PROVISIONING', type: '' }),
    skipErrorToast,
  );

  protected readonly openAttempt = computed(
    () =>
      [this.openAttempts, this.provisioningAttempts]
        .map(source => (source.hasValue() ? source.value().data[0] : undefined))
        .find(Boolean) ?? null,
  );
  protected readonly results = computed(() =>
    (this.attempts.hasValue() ? this.attempts.value().data : [])
      .filter(attempt => attempt.detail.status === 'COMPLETED' && attempt.detail.score !== null)
      .slice(0, 3),
  );
  /** Where each result opens: its own review, so a row never lands in another course. */
  protected readonly actionOf = myAttemptAction;

  private readonly hasAttempts = computed(
    () => this.attempts.hasValue() && this.attempts.value().data.length > 0,
  );

=======
  );
  // An attempt still provisioning is open too: the student resumes it like a started one.
  private readonly provisioningAttempts = this.attemptsService.resource(
    () => ({ page: 0, size: 1, search: '', status: 'PROVISIONING', type: '' }),
    skipErrorToast,
  );

  protected readonly openAttempt = computed(
    () =>
      [this.openAttempts, this.provisioningAttempts]
        .map(source => (source.hasValue() ? source.value().data[0] : undefined))
        .find(Boolean) ?? null,
  );
  private readonly resultCandidates = computed(() =>
    (this.attempts.hasValue() ? this.attempts.value().data : []).filter(
      attempt => attempt.detail.status === 'COMPLETED' && attempt.detail.score !== null,
    ),
  );
  private readonly confirmedResults = rxResource({
    params: () => this.resultCandidates(),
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
  protected readonly results = computed(() => {
    const confirmed = this.confirmedResults.isLoading()
      ? []
      : this.confirmedResults.hasValue()
        ? this.confirmedResults.value()
        : [];
    return this.resultCandidates()
      .filter(attempt => confirmed.includes(attempt.detail.attemptId))
      .slice(0, 3);
  });
  /** Where each result opens: its own review, so a row never lands in another course. */
  protected readonly actionOf = myAttemptAction;

  private readonly hasAttempts = computed(
    () => this.attempts.hasValue() && this.attempts.value().data.length > 0,
  );

>>>>>>> origin/develop
  /** Courses that report XP, closest to the next level first. */
  protected readonly progress = computed(() =>
    this.courseCards()
      .filter(course => xpLeft(course) !== null)
      .sort((a, b) => (xpLeft(a) ?? 0) - (xpLeft(b) ?? 0)),
  );

  /** Course the robot talks about: the one with the open attempt, or the closest to level up. */
  protected readonly focusCourse = computed(() => {
    const attempt = this.openAttempt();
    const open = attempt && this.courseCards().find(course => course.id === attempt.courseId);
    return open ?? this.progress()[0] ?? this.courseCards()[0] ?? null;
  });

  protected readonly state = computed(() => {
    if (this.courseCards().length === 0) return 'noCourses';
    if (this.levelUp()) return 'levelUp';
    if (this.openAttempt()) return 'attempt';
    // A failed read is not an empty history: it never sends a student back to the first challenge.
    if (this.attempts.isLoading() || this.attempts.error() || this.hasAttempts()) return 'upToDate';
    return 'firstCourse';
  });

  /** Levels of the last visit, read once: the celebration stays for this whole visit. */
  private readonly seenLevels: SeenLevels = parseSeenLevels(
    this.storage.getItem(LEVELS_FEATURE, LEVELS_KEY),
  );
  private readonly currentLevels = computed(() =>
    this.progress().map(course => ({ id: course.id, level: course.stats?.level ?? 0 })),
  );
  private readonly risen = computed(() => risenCourse(this.seenLevels, this.currentLevels()));
  protected readonly levelUp = computed(() => {
    const risen = this.risen();
    const course = risen && this.courseCards().find(card => card.id === risen.id);
    return risen && course ? { level: risen.level, course: course.subject, id: risen.id } : null;
  });

  protected readonly sheetVisible = computed(
    () => !['noCourses', 'firstCourse'].includes(this.state()),
  );

  protected readonly mood = computed<MascotMood>(() =>
    this.tutorialStep() === null && this.state() === 'attempt' ? 'idle' : 'happy',
  );

  protected readonly tutorialStep = signal<number | null>(null);
  protected readonly tutorialLast = computed(() => this.tutorialStep() === TUTORIAL_STEPS);
  protected readonly tutorialSteps = TUTORIAL_STEPS;

  private readonly focusId = computed(() => this.focusCourse()?.id);
  private readonly focusRef = computed(() => {
    const courseId = this.focusId();
    const studentId = this.auth.currentUser()?.id;
    return courseId && studentId ? { courseId, studentId } : undefined;
  });

  private readonly focusProgress = inject(StudentProgressService).progressResource(this.focusRef);
  protected readonly streak = computed(() =>
    this.focusProgress.hasValue() ? (this.focusProgress.value()?.currentStreak ?? 0) : 0,
  );

  private readonly surveys = inject(SurveysService).pendingSurveysResource();
  private readonly auctions = inject(CourseAuctionsStudentService).openAuctions(this.focusId);
  private readonly goals = inject(CourseGoalsStudentService).list(this.focusId);
  private readonly attendance = inject(AttendanceService).myHistory(this.focusId);
  private readonly rankingPort = inject(RankingDataPort);
  private readonly ranking = rxResource({
    params: () => this.focusId(),
    stream: ({ params }) => this.rankingPort.getRanking(params).pipe(catchError(() => of(null))),
  });

  /** Reads the value of a block that failed as "nothing to say", never as an error. */
  protected readonly reminders = computed(() => {
    const ranking = this.ranking.hasValue() ? this.ranking.value() : null;
    return studentReminders(
      {
        courseId: this.focusId(),
        courseName: this.focusCourse()?.subject ?? '',
        survey: this.surveys.hasValue() ? this.surveys.value()?.[0] : null,
        auction: this.auctions.hasValue() ? this.auctions.value()?.[0] : null,
        goals: this.goals.hasValue() ? this.goals.value()?.content : [],
        attendanceFlagged: this.attendance.hasValue() && !!this.attendance.value()?.flagged,
        position: ranking?.role === 'STUDENT' ? ranking.me?.position : null,
      },
      Date.now(),
    );
  });

  private readonly badgesPort = inject(BadgesDataPort);
  private readonly insigniaThemeKey = injectInsigniaThemeKey();
  private readonly badges = rxResource({
    params: () => this.focusRef(),
    stream: ({ params }) =>
      this.badgesPort
        .getStudentBadges(params.courseId, params.studentId)
        .pipe(catchError(() => of({ earned: [], pending: [] }))),
  });
  protected readonly latestBadges = computed(() =>
    [...(this.badges.hasValue() ? (this.badges.value()?.earned ?? []) : [])]
      .sort((a, b) => (b.grantedIn ?? '').localeCompare(a.grantedIn ?? ''))
      .slice(0, 4)
      .map(badge =>
        badgeShowcaseItem(
          this.i18n,
          this.format,
          badge,
          true,
          insignia3dImageOf(badge.code, this.insigniaThemeKey(), badge.iconTier),
        ),
      ),
  );

  protected readonly showStreak = computed(() => this.streak() > 0 && this.reminders().length < 4);
  protected readonly hasReminders = computed(
    () => this.reminders().length > 0 || this.showStreak(),
  );

  /** Share of each bar drawn so far: animates once on arrival in the arcade appearance. */
  private readonly fill = signal(1);
  private fillStarted = false;
  private fillFrame = 0;

  /**
   * The home shows at once when what it reads has arrived, instead of block by block. A slow
   * service does not hold it forever: after MAX_WAIT_MS it shows what it has. Once shown it stays:
   * a later reload (another focus course) never swaps the page back to skeletons.
   */
  private readonly released = signal(false);
  private readonly settled = computed(
    () =>
      !this.statsService.isLoading() &&
      ![
        this.attempts,
        this.openAttempts,
        this.provisioningAttempts,
        this.focusProgress,
        this.surveys,
        this.auctions,
        this.goals,
        this.attendance,
        this.ranking,
        this.badges,
      ].some(source => source.isLoading()),
  );
  protected readonly ready = this.released.asReadonly();

  constructor() {
    const wait = setTimeout(() => this.released.set(true), MAX_WAIT_MS);
    effect(() => {
      if (this.settled()) this.released.set(true);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(wait);
      cancelAnimationFrame(this.fillFrame);
    });
    effect(() => {
      if (this.fillStarted || !this.arcade() || this.progress().length === 0) return;
      this.fillStarted = true;
      if (
        typeof matchMedia === 'function' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      this.fill.set(0);
      const start = performance.now();
      const step = (now: number): void => {
        const done = Math.min(1, (now - start) / FILL_MS);
        // Ease out: fast at first, settling on the real value.
        this.fill.set(1 - (1 - done) ** 3);
        if (done < 1) this.fillFrame = requestAnimationFrame(step);
      };
      this.fillFrame = requestAnimationFrame(step);
    });
    // Saved after every change of the levels, so the same level is celebrated only once.
    effect(() => {
      const current = this.currentLevels();
      if (current.length === 0) return;
      const levels = Object.fromEntries(current.map(course => [course.id, course.level]));
      this.storage.setItem(
        LEVELS_FEATURE,
        LEVELS_KEY,
        JSON.stringify({ ...this.seenLevels, ...levels }),
      );
    });
  }

  protected readonly blocks = PROGRESS_BLOCKS;
  protected readonly blockSlots = Array.from({ length: PROGRESS_BLOCKS }, (_, slot) => slot);

  /** Blocks lit out of ten; 93% lights nine, and a course that just started lights none. */
  protected blocksOf(course: StudentCourse): number {
    return Math.round((this.xpPercentOf(course) / 100) * PROGRESS_BLOCKS);
  }

  protected drawn(value: number | undefined): number {
    return Math.round((value ?? 0) * this.fill());
  }

  protected isNear(course: StudentCourse): boolean {
    return this.xpPercentOf(course) >= NEAR_LEVEL_PERCENT;
  }

  protected xpLeftOf(course: StudentCourse): number {
    return xpLeft(course) ?? 0;
  }

  protected xpPercentOf(course: StudentCourse): number {
    return course.stats ? xpPercent(course.stats) : 0;
  }

  protected courseName(courseId: string): string {
    return this.courseCards().find(course => course.id === courseId)?.name ?? '';
  }

  protected startTutorial(): void {
    this.tutorialStep.set(1);
  }

  protected nextTutorialStep(): void {
    const step = this.tutorialStep() ?? 0;
    this.tutorialStep.set(step >= TUTORIAL_STEPS ? null : step + 1);
  }

  protected closeTutorial(): void {
    this.tutorialStep.set(null);
  }

  protected openAttemptNow(attempt: MyAttempt): void {
    const action = myAttemptAction(attempt);
    if (!action) return;
    // A resumed theoretical attempt carries its course, so it can offer the way back to it.
    void this.router.navigateByUrl(
      action.queryParams
        ? this.router.createUrlTree(['/', ...action.url.split('/').filter(Boolean)], {
            queryParams: action.queryParams,
          })
        : action.url,
    );
  }
}
