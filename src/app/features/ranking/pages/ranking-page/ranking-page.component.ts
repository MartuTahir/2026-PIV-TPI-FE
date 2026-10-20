import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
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
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericContentCard,
  GenericDisclosure,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericProgress,
  GenericSelect,
  type GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import type { CourseCohortPageResponse } from '../../../courses/data-access/course-cohort.models';
import {
  RankingDataPort,
  RankingLoadError,
  type RankingFailure,
} from '../../data-access/ranking-data.port';
import type {
  RankingAnonRow,
  RankingGroup,
  RankingOrder,
  RankingRow,
  TiebreakCriterion,
} from '../../data-access/ranking.models';
import {
  activeCutoffs,
  inRiskRegularity,
  isCandidatePromotion,
  positionGap,
  type PositionGap,
} from '../../domain/ranking.rules';
import { RankingDetailComponent } from '../../ui/ranking-detail/ranking-detail.component';
import { RankingOrderSelectorComponent } from '../../ui/ranking-order-selector/ranking-order-selector.component';

const PAGE_SIZE = 10;
/** Courses of the user offered to pick from when `/ranking` arrives without a course. */
const MY_COURSES_URL = '/course/course-cohorts/me?page=0&size=100';

type Standing = 'promo' | 'regular' | 'risk';

/**
 * Message of each failure (T-45.7). Only the ones that may pass on a second try offer to retry;
 * the rest point to the course picker.
 */
const FAILURE_TEXT: Record<RankingFailure, { title: string; body: string; retry: boolean }> = {
  forbidden: {
    title: 'ranking.page.error.forbidden.title',
    body: 'ranking.page.error.forbidden.body',
    retry: false,
  },
  notFound: {
    title: 'ranking.page.error.notFound.title',
    body: 'ranking.page.error.notFound.body',
    retry: false,
  },
  unavailable: {
    title: 'ranking.page.error.unavailable.title',
    body: 'ranking.page.error.unavailable.body',
    retry: true,
  },
  network: {
    title: 'ranking.page.error.network.title',
    body: 'ranking.page.error.network.body',
    retry: true,
  },
  unknown: {
    title: 'ranking.page.error.unknown.title',
    body: 'ranking.page.error.unknown.body',
    retry: true,
  },
};

interface DataNotice {
  tone: 'info' | 'warning';
  key: string;
  params?: { date?: string; time: string };
}

interface Line {
  position: number;
  label: string;
  isMe: boolean;
  /** Profile photo; only identified rows have one (RF-RNK-03). */
  photoUrl: string | null;
  level: number | null;
  xp: number;
  avgScore: number | null;
  badges: number;
  /** Only staff rows carry it (RF-RNK-03). */
  fileNumber: string | null;
  mandatoryPct: number;
  lostLives: number | null;
  standing: Standing;
  /** Dictionary key of the criterion that settled the XP tie of the row; null when not tied. */
  tiebreakKey: string | null;
  /** Row as the adapter sent it, already trimmed by role; the detail renders it as is. */
  row: RankingRow | RankingAnonRow;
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
  reachedFirst: 'ranking.tiebreak.reachedFirst',
  shared: 'ranking.tiebreak.shared',
};

function standingOf(row: RankingRow | RankingAnonRow): Standing {
  if (isCandidatePromotion(row)) return 'promo';
  return inRiskRegularity(row) ? 'risk' : 'regular';
}

/**
 * Ranking of the cohort (student and staff views). The adapter already trims the view by role, so
 * this page only lays it out: own-position card (students), zone-separated table and pager. A row
 * (or "see my detail") opens its detail (RF-RNK-07) in a side drawer, keeping the table in sight.
 */
@Component({
  selector: 'app-ranking-page',
  imports: [
    RouterLink,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericContentCard,
    GenericDisclosure,
    GenericDrawer,
    GenericEmptyState,
    GenericPagination,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    GenericTitle,
    OverlayFocusDirective,
    RankingDetailComponent,
    RankingOrderSelectorComponent,
    TPipe,
  ],
  templateUrl: './ranking-page.component.html',
  styleUrl: './ranking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPageComponent {
  private readonly data = inject(RankingDataPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  /**
   * Load state of each photo url. Only the ones that loaded are drawn: a broken or expired url
   * (presigned, ~1 h) shows the initials instead of the browser's broken-image icon.
   */
  private readonly photoState = signal<ReadonlyMap<string, 'ok' | 'failed'>>(new Map());
  private readonly photoPending = new Set<string>();
  private ownPhotoRetried = false;

  /** Course of the URL (`/ranking/:courseId`); null when the sidebar opened `/ranking` alone. */
  protected readonly courseId = toSignal(this.route.paramMap.pipe(map(p => p.get('courseId'))), {
    initialValue: null,
  });

  /** Courses of the user, read always so the active course name can be displayed. */
  protected readonly myCourses = inject(HttpGenericService).resource<CourseCohortPageResponse>(
    () => MY_COURSES_URL,
  );

  /** Courses to pick from, by the name the course shows everywhere else. */
  protected readonly choices = computed(() =>
    (this.myCourses.value()?.content ?? []).map(course => ({
      id: course.id,
      name: cohortDisplayName(course),
    })),
  );

  /** Name of the course currently being viewed; null when not found in myCourses. */
  private readonly breadcrumbBinding = inject(BreadcrumbService).bindPageCrumbs(() => {
    const name = this.courseName();
    return name ? [{ label: name }] : [];
  });

  protected readonly courseName = computed(() => {
    const id = this.courseId();
    if (!id) return null;
    return this.choices().find(c => c.id === id)?.name ?? null;
  });

  /** Name of the commission currently selected; null when 'All course' or not found. */
  protected readonly groupName = computed(() => {
    const groupId = this.selectedGroup();
    if (!groupId) return null;
    return this.groupOptions().find(g => g.id === groupId)?.name ?? null;
  });

  constructor() {
    // With a single course there is nothing to choose: go straight to its ranking.
    effect(() => {
      const [only, ...rest] = this.choices();
      if (!this.courseId() && only && rest.length === 0) {
        void this.router.navigate(['/ranking', only.id], { replaceUrl: true });
      }
    });
    // Preloads every photo on screen (and the open row's) to know which ones really load.
    effect(() => {
      const urls = this.lines().map(line => this.urlOf(line));
      const sel = this.selected();
      if (sel) urls.push(this.urlOf({ isMe: this.isOwn(sel), photoUrl: sel.photoUrl ?? null }));
      for (const url of urls) if (url) this.preload(url);
    });
  }

  /** Url to draw for a row. The own row follows the session, which refreshes an expired url. */
  private urlOf(row: { isMe: boolean; photoUrl: string | null }): string | null {
    return row.isMe ? (this.auth.currentUser()?.avatarUrl ?? row.photoUrl) : row.photoUrl;
  }

  private isOwn(row: RankingRow | RankingAnonRow): boolean {
    const id = this.auth.currentUser()?.id;
    return !!id && 'studentId' in row && row.studentId === id;
  }

  /** Photo of a line only once it loaded; undefined shows the initials. */
  protected photoOf(line: { isMe: boolean; photoUrl: string | null }): string | undefined {
    const url = this.urlOf(line);
    return url && this.photoState().get(url) === 'ok' ? url : undefined;
  }

  private preload(url: string): void {
    if (this.photoState().has(url) || this.photoPending.has(url) || typeof Image === 'undefined') {
      return;
    }
    this.photoPending.add(url);
    const done = (state: 'ok' | 'failed'): void => {
      this.photoPending.delete(url);
      this.photoState.update(map => new Map(map).set(url, state));
      // The session url expired: ask once for a fresh one, as the top bar does.
      if (
        state === 'failed' &&
        url === this.auth.currentUser()?.avatarUrl &&
        !this.ownPhotoRetried
      ) {
        this.ownPhotoRetried = true;
        this.auth.refreshAvatarUrl();
      }
    };
    const img = new Image();
    img.onload = (): void => done('ok');
    img.onerror = (): void => done('failed');
    img.src = url;
  }

  /** Bumped by `retry()` to refetch the ranking. */
  private readonly reloadCount = signal(0);

  protected readonly page = signal(0);
  protected readonly pageSize = PAGE_SIZE;
  /** One placeholder row per row of a full page. */
  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  protected readonly selectedGroup = toSignal(
    this.route.queryParamMap.pipe(
      map(q => q.get('group') ?? ''),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  /**
   * The ranking, or why it failed; `undefined` while loading. Refetches (back to loading, first
   * page) when `:courseId` changes, group changes, or the user retries.
   */
  private readonly result = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map(p => p.get('courseId')),
        distinctUntilChanged(),
      ),
      this.route.queryParamMap.pipe(
        map(q => q.get('group')),
        distinctUntilChanged(),
      ),
      toObservable(this.reloadCount),
    ]).pipe(
      tap(() => this.page.set(0)),
      // Without a course there is no ranking to read: the course picker shows instead.
      switchMap(([id, group]) =>
        id
          ? this.data.getRanking(id, group).pipe(
              catchError((error: unknown) =>
                of({ failure: error instanceof RankingLoadError ? error.kind : 'unknown' }),
              ),
              startWith(undefined),
            )
          : of(undefined),
      ),
    ),
  );
  /** `undefined` while loading, `null` when the fetch failed. */
  protected readonly view = computed(() => {
    const result = this.result();
    return result && 'failure' in result ? null : result;
  });
  /** Message of the failure; null unless the fetch failed. */
  protected readonly failure = computed(() => {
    const result = this.result();
    return result && 'failure' in result ? FAILURE_TEXT[result.failure] : null;
  });
  protected readonly loading = computed(() => this.result() === undefined);

  /** Last received available groups, preserved across reloads and failures. */
  protected readonly groupOptions = linkedSignal<
    { courseId: string | null; groups: RankingGroup[] | undefined },
    RankingGroup[]
  >({
    source: () => ({ courseId: this.courseId(), groups: this.view()?.availableGroups }),
    computation: (source, prev) => {
      if (prev && prev.source.courseId !== source.courseId) {
        return source.groups ?? [];
      }
      return source.groups ?? prev?.value ?? [];
    },
  });

  /** Dropdown options: "Whole course" option first, then one option per group. */
  protected readonly selectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const allLabel = this.i18n.t('ranking.page.group.all');
    return [
      { value: '', label: allLabel },
      ...this.groupOptions().map(g => ({ value: g.id, label: g.name })),
    ];
  });

  protected onGroupChange(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { group: value || null },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Notice above the table when the backend could not build a full, current view (T-45.7):
   * `DEGRADED` lacks some data, `STALE` comes from its cache, with the date when not from today.
   * It returns a key, not a text, so the template translates it again when the language changes.
   */
  protected readonly dataNotice = computed<DataNotice | null>(() => {
    const v = this.view();
    if (v?.dataStatus === 'DEGRADED')
      return { tone: 'info', key: 'ranking.page.dataStatus.degraded' };
    if (v?.dataStatus !== 'STALE') return null;
    const built = new Date(v.generatedAt ?? '');
    // A missing or unreadable time still warns, without it.
    if (isNaN(built.getTime()))
      return { tone: 'warning', key: 'ranking.page.dataStatus.staleNoTime' };
    const locale = this.i18n.locale();
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(built);
    if (built.toDateString() === new Date().toDateString()) {
      return { tone: 'warning', key: 'ranking.page.dataStatus.staleToday', params: { time } };
    }
    const date = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(built);
    return { tone: 'warning', key: 'ranking.page.dataStatus.stale', params: { date, time } };
  });
  protected readonly staff = computed(() => this.view()?.role === 'TEACHER');
  protected readonly total = computed(() => this.view()?.totalEnrolled ?? 0);

  /** Ranking order mode: 'XP' (total XP) or 'SCORE' (average score) (T-45.11). */
  protected readonly currentOrder = computed<RankingOrder>(() => this.view()?.rankingOrder ?? 'XP');

  /** Roadmap ID that owns the ranking order configuration (T-45.11). */
  protected readonly roadmapId = computed<string | null>(() => this.view()?.roadmapId ?? null);

  /** Whether a ranking order PATCH mutation is currently in flight (T-45.11). */
  protected readonly isOrderSaving = signal(false);

  /** Whether the last ranking order PATCH mutation failed (T-45.11). */
  protected readonly orderError = signal(false);

  private pendingOrder: RankingOrder | null = null;

  protected onOrderSelected(order: RankingOrder): void {
    const rid = this.roadmapId();
    if (!rid || this.isOrderSaving()) return;

    this.pendingOrder = order;
    this.saveOrder(rid, order);
  }

  protected onOrderRetry(): void {
    const rid = this.roadmapId();
    if (!rid || !this.pendingOrder || this.isOrderSaving()) return;
    this.saveOrder(rid, this.pendingOrder);
  }

  protected onOrderCancel(): void {
    this.orderError.set(false);
    this.pendingOrder = null;
  }

  private saveOrder(roadmapId: string, order: RankingOrder): void {
    this.isOrderSaving.set(true);
    this.orderError.set(false);

    this.data
      .updateRankingOrder(roadmapId, order)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isOrderSaving.set(false);
          this.orderError.set(false);
          this.pendingOrder = null;
          this.retry();
        },
        error: () => {
          this.isOrderSaving.set(false);
          this.orderError.set(true);
        },
      });
  }

  /**
   * RF-RNK-09: with fewer than 10 enrolled there are no P90/P10 zones, so the table drops the zone
   * headers and the state column and only orders by the active criterion (XP or score).
   */
  protected readonly zonesActive = computed(() => activeCutoffs(this.total()));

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
    // Group by zone so each header shows once; the sort is stable, so order holds inside a zone.
    return all.sort((a, b) => ZONE_ORDER.indexOf(a.standing) - ZONE_ORDER.indexOf(b.standing));
  });

  protected readonly me = computed(() => this.lines().find(l => l.isMe) ?? null);

  /** Every row of the cohort as the adapter sent it, to measure the gap to the next position. */
  private readonly allRows = computed<(RankingRow | RankingAnonRow)[]>(() => {
    const v = this.view();
    if (!v) return [];
    return v.role === 'TEACHER' ? v.rows : v.list;
  });

  /** XP or Score the student needs to reach the position above (own-position card). */
  protected readonly meGap = computed<PositionGap | null>(() => {
    const m = this.me();
    return m ? positionGap(m.row, this.allRows(), this.currentOrder()) : null;
  });

  /**
   * Bar of the own-position card: own primary metric against the metric of the position above.
   * Full (`done`) when the student is first or tied, since there is nothing left to earn to move up.
   */
  protected readonly meBar = computed<{ target: number; done: boolean } | null>(() => {
    const m = this.me();
    const gap = this.meGap();
    if (!m || !gap) return null;
    if (gap.kind !== 'behind') {
      const current = this.currentOrder() === 'SCORE' ? (m.row.avgScore ?? 0) : m.xp;
      return { target: Math.max(current, 1), done: true };
    }
    if (this.currentOrder() === 'SCORE') {
      const score = m.row.avgScore ?? 0;
      return {
        target: Math.min(100, Math.round((score + (gap.score ?? 0)) * 10) / 10),
        done: false,
      };
    }
    return { target: m.xp + (gap.xp ?? 0), done: false };
  });

  /** Columns of the table, to span the zone headers across all of them. */
  protected readonly columns = computed(
    () => (this.staff() ? 9 : 6) - (this.zonesActive() ? 0 : 1),
  );

  /** Dictionary key of the own-position card title; only read while `me()` is set. */
  protected readonly meTitle = computed(() => ME_TITLE[this.me()?.standing ?? 'regular']);

  /** Rows of the current page; `zone` is set on the first row of each run to draw its header. */
  protected readonly pageRows = computed(() => {
    const all = this.lines();
    const start = this.page() * PAGE_SIZE;
    const zones = this.zonesActive();
    let prev: Standing | null = null;
    return all.slice(start, start + PAGE_SIZE).map(line => {
      const zone = zones && line.standing !== prev ? ZONE_LABEL[line.standing] : '';
      prev = line.standing;
      return { line, zone };
    });
  });

  /** Row whose detail is open in the side drawer; null when it is closed. */
  protected readonly selected = signal<RankingRow | RankingAnonRow | null>(null);

  /**
   * Current lives of the open row. The ranking endpoint does not bring them, so they are read from
   * the student's progress, only for identified rows (own row, or any row for staff): anonymous
   * rows never ask (RF-RNK-03). `undefined` while loading, null when unavailable.
   */
  private readonly selectedLives = toSignal(
    toObservable(this.selected).pipe(
      switchMap(sel => {
        const courseId = this.courseId();
        if (!sel || !('studentId' in sel) || !courseId) return of(null);
        return this.data.getCurrentLives(courseId, sel.studentId).pipe(
          catchError(() => of(null)),
          startWith(undefined),
        );
      }),
    ),
  );

  /**
   * Most lives in the course (PAR-12, set by Backoffice per course), read with the open row's
   * lives so the detail does not show a fixed maximum. Null when unavailable.
   */
  protected readonly selectedMaxLives = toSignal(
    toObservable(this.selected).pipe(
      switchMap(sel => {
        const courseId = this.courseId();
        if (!sel || !('studentId' in sel) || !courseId) return of(null);
        return this.data
          .getMaxLives(courseId, sel.studentId, this.isOwn(sel))
          .pipe(catchError(() => of(null)));
      }),
    ),
    { initialValue: null },
  );

  /** Open row with its real current lives, as the detail shows it. */
  protected readonly selectedRow = computed<RankingRow | RankingAnonRow | null>(() => {
    const sel = this.selected();
    if (!sel) return null;
    const lives = this.selectedLives();
    const photoUrl = this.photoOf({ isMe: this.isOwn(sel), photoUrl: sel.photoUrl ?? null });
    return { ...sel, lives: lives ?? null, photoUrl: photoUrl ?? null };
  });

  /** Gap of the row whose detail is open. */
  protected readonly selectedGap = computed<PositionGap | null>(() => {
    const sel = this.selected();
    return sel ? positionGap(sel, this.allRows(), this.currentOrder()) : null;
  });

  protected openDetail(line: Line): void {
    this.selected.set(line.row);
  }

  /**
   * The course card is a real link (`href`); a plain click navigates inside the app, while
   * Ctrl/Cmd/Shift or the middle button keep the browser's default and open a new tab.
   */
  protected openCourse(event: MouseEvent, courseId: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigate(['/ranking', courseId]);
  }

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
      photoUrl: r.photoUrl ?? null,
      level: r.nodeLevel,
      xp: r.xpTotal,
      avgScore: r.avgScore ?? null,
      badges: r.badges,
      fileNumber: 'fileNumber' in r ? r.fileNumber : null,
      mandatoryPct: r.mandatoryPassedPct,
      lostLives: r.lostLives,
      standing: standingOf(r),
      tiebreakKey: r.tiebreak ? TIEBREAK_KEY[r.tiebreak] : null,
      row: r,
    };
  }
}
