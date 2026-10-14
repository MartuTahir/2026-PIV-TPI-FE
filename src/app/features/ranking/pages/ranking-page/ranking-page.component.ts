import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import type { CourseCohortPageResponse } from '../../../courses/data-access/course-cohort.models';
import { AvatarSpriteComponent } from '../../../roadmap/ui/avatar-sprite/avatar-sprite.component';
import { RankingDataPort } from '../../data-access/ranking-data.port';
import type {
  RankingAnonRow,
  RankingRow,
  TiebreakCriterion,
} from '../../data-access/ranking.models';
import { inRiskRegularity, isCandidatePromotion } from '../../domain/ranking.rules';
import { PERCENTILE_HELP } from '../../domain/ranking.rules';

const PAGE_SIZE = 10;
/** Courses of the user offered to pick from when `/ranking` arrives without a course. */
const MY_COURSES_URL = '/course/course-cohorts/me?page=0&size=100';

type Standing = 'promo' | 'regular' | 'risk';

interface Line {
  position: number;
  label: string;
  isMe: boolean;
  avatar: RankingRow['avatar'];
  percentile: number;
  level: number | null;
  xp: number;
  standing: Standing;
  /** Dictionary key of the criterion that settled the XP tie of the row; null when not tied. */
  tiebreakKey: string | null;
}

/** Dictionary key of the header drawn above each zone of the table. */
const ZONE_LABEL: Record<Standing, string> = {
  promo: 'ranking.page.zone.promo',
  regular: 'ranking.page.zone.regular',
  risk: 'ranking.page.zone.risk',
};

/** Dictionary key of the title of the own-position card, by the zone the student is in. */
const ME_TITLE: Record<Standing, string> = {
  promo: 'ranking.page.meTitle.promo',
  regular: 'ranking.page.meTitle.regular',
  risk: 'ranking.page.meTitle.risk',
};

const ZONE_ORDER: Standing[] = ['promo', 'regular', 'risk'];

/** Short text shown under the name of a row tied on XP (HU-25, CA4). */
const TIEBREAK_KEY: Record<TiebreakCriterion, string> = {
  badges: 'ranking.tiebreak.badges',
  lostLives: 'ranking.tiebreak.lostLives',
  completedExercises: 'ranking.tiebreak.completedExercises',
  shared: 'ranking.tiebreak.shared',
};

function standingOf(row: RankingRow | RankingAnonRow): Standing {
  if (isCandidatePromotion(row)) return 'promo';
  return inRiskRegularity(row) ? 'risk' : 'regular';
}

/**
 * Ranking of the cohort (student and staff views). The adapter already trims the view by role, so
 * this page only lays it out: own-position card (students), zone-separated table and pager.
 * The arcade cabinet (`RankingPanelComponent`) stays for the modal the roadmap opens.
 */
@Component({
  selector: 'app-ranking-page',
  imports: [
    GenericTooltip,
    AvatarSpriteComponent,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './ranking-page.component.html',
  styleUrl: './ranking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPageComponent {
  protected readonly percentileHelp = PERCENTILE_HELP;

  private readonly data = inject(RankingDataPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly injector = inject(Injector);

  /** Course of the URL (`/ranking/:courseId`); null when the sidebar opened `/ranking` alone. */
  protected readonly courseId = toSignal(this.route.paramMap.pipe(map(p => p.get('courseId'))), {
    initialValue: null,
  });

  /** Courses of the user, read only while no course is chosen. */
  protected readonly myCourses = inject(HttpGenericService).resource<CourseCohortPageResponse>(
    () => (this.courseId() ? undefined : MY_COURSES_URL),
  );

  /** Courses to pick from, by the name the course shows everywhere else. */
  protected readonly choices = computed(() =>
    (this.myCourses.value()?.content ?? []).map(course => ({
      id: course.id,
      name: cohortDisplayName(course),
    })),
  );

  constructor() {
    // With a single course there is nothing to choose: go straight to its ranking.
    effect(() => {
      const [only, ...rest] = this.choices();
      if (!this.courseId() && only && rest.length === 0) {
        void this.router.navigate(['/ranking', only.id], { replaceUrl: true });
      }
    });
  }

  /** Bumped by `retry()` to refetch the ranking. */
  private readonly reloadCount = signal(0);

  protected readonly page = signal(0);
  protected readonly pageSize = PAGE_SIZE;
  /** One placeholder row per row of a full page. */
  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  /**
   * `undefined` while loading, `null` when the fetch failed. Refetches (back to loading, first
   * page) when `:courseId` changes or the user retries.
   */
  protected readonly view = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map(p => p.get('courseId')),
        distinctUntilChanged(),
      ),
      toObservable(this.reloadCount),
    ]).pipe(
      tap(() => this.page.set(0)),
      // Without a course there is no ranking to read: the course picker shows instead.
      switchMap(([id]) =>
        id
          ? this.data.getRanking(id).pipe(
              catchError(() => of(null)),
              startWith(undefined),
            )
          : of(undefined),
      ),
    ),
  );
  protected readonly loading = computed(() => this.view() === undefined);
  protected readonly staff = computed(() => this.view()?.role === 'TEACHER');
  protected readonly total = computed(() => this.view()?.totalEnrolled ?? 0);

  protected readonly lines = computed<Line[]>(() => {
    const v = this.view();
    if (!v) return [];
    const all =
      v.role === 'TEACHER'
        ? v.rows.map(r => this.toLine(r, `${r.name} ${r.lastName}`, false))
        : v.list.map(r =>
            // The own row shows the translated "you" in the template, never a name.
            'name' in r ? this.toLine(r, '', true) : this.toLine(r, r.pseudonym, false),
          );
    // Group by zone so each header shows once; the sort is stable, so XP order holds inside a zone.
    return all.sort((a, b) => ZONE_ORDER.indexOf(a.standing) - ZONE_ORDER.indexOf(b.standing));
  });

  protected readonly me = computed(() => this.lines().find(l => l.isMe) ?? null);

  /** Dictionary key of the own-position card title; only read while `me()` is set. */
  protected readonly meTitle = computed(() => ME_TITLE[this.me()?.standing ?? 'regular']);

  /** Rows of the current page; `zone` is set on the first row of each run to draw its header. */
  protected readonly pageRows = computed(() => {
    const all = this.lines();
    const start = this.page() * PAGE_SIZE;
    let prev: Standing | null = null;
    return all.slice(start, start + PAGE_SIZE).map(line => {
      const zone = line.standing !== prev ? ZONE_LABEL[line.standing] : '';
      prev = line.standing;
      return { line, zone };
    });
  });

  protected retry(): void {
    this.reloadCount.update(count => count + 1);
  }

  protected goToMe(): void {
    const idx = this.lines().findIndex(l => l.isMe);
    if (idx < 0) return;
    const scroll = (): void =>
      document.querySelector('tr.me')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const target = Math.floor(idx / PAGE_SIZE);
    if (this.page() === target) return scroll();
    this.page.set(target);
    afterNextRender(scroll, { injector: this.injector });
  }

  private toLine(r: RankingRow | RankingAnonRow, label: string, isMe: boolean): Line {
    return {
      position: r.position,
      label,
      isMe,
      avatar: r.avatar,
      percentile: r.percentile,
      level: r.nodeLevel,
      xp: r.xpTotal,
      standing: standingOf(r),
      tiebreakKey: r.tiebreak ? TIEBREAK_KEY[r.tiebreak] : null,
    };
  }
}
