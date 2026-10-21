import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import {
  GenericAvatar,
  GenericBadge,
  GenericBadgeShowcase,
  GenericButton,
  GenericEmptyState,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RankingOrder, RankingRow, RankingAnonRow } from '../../data-access/ranking.models';
import {
  activeCutoffs,
  type CheckState,
  inRiskRegularity,
  isCandidatePromotion,
  type PositionGap,
  promotionChecklist,
} from '../../domain/ranking.rules';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { StudentBadge } from '../../../roadmap/data-access/badges/badges.models';
import { badgeShowcaseItem } from '../../../roadmap/data-access/badges/badge-showcase';
import { RoadmapDataPort } from '../../../roadmap/data-access/roadmap/roadmap-data.port';
import { StreakComponent } from '../../../roadmap/ui/streak/streak.component';
import { xpLevelPct } from './xp-bar';

type DetailRow = RankingRow | RankingAnonRow;

function isIdentified(f: DetailRow): f is RankingRow {
  return 'name' in f;
}

/**
 * Detail of a ranking row (RF-RNK-07), built with the UI kit (stats, badges and the badge
 * showcase). Visibility is already resolved in the data:
 *  - identified row (`name` present) → the adapter sent it because it is the student's own
 *    row or because the role is PROFESOR → identity and course closing are shown.
 *  - anonymous row → only stats (level, XP, badges, next position); lives only come for
 *    identified rows, read by the page from the student's progress.
 * This component does not decide anything about privacy again: it renders what it received.
 */
@Component({
  selector: 'app-ranking-detail',
  imports: [
    GenericBadge,
    GenericBadgeShowcase,
    GenericButton,
    GenericEmptyState,
    GenericStat,
    GenericAvatar,
    GenericTitle,
    StreakComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ranking-detail.component.html',
  styleUrl: './ranking-detail.component.css',
})
export class RankingDetailComponent {
  readonly row = input.required<DetailRow>();

  readonly total = input<number>(0);

  /** Ranking order mode: 'XP' or 'SCORE' (T-45.11). */
  readonly order = input<RankingOrder>('XP');

  /**
   * Most lives in the course (PAR-12), which Backoffice sets per course. Null while unknown: the
   * lives are then shown alone, never against a made-up maximum.
   */
  readonly maxLives = input<number | null>(null);

  /** Distance to the position above, measured by the page over the whole list. */
  readonly gap = input<PositionGap | null>(null);

  private readonly badgesData = inject(BadgesDataPort);
  private readonly roadmapData = inject(RoadmapDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  protected readonly identified = computed(() => {
    const f = this.row();
    return isIdentified(f) ? f : null;
  });
  protected readonly anon = computed(() => this.row() as RankingAnonRow);

  /** Name the avatar falls back to (its initials): the student's, or the pseudonym. */
  protected readonly displayName = computed(() => {
    const f = this.identified();
    return f ? `${f.name} ${f.lastName}` : this.anon().pseudonym;
  });
  private readonly route = inject(ActivatedRoute, { optional: true });

  private readonly paramMap = this.route?.paramMap
    ? toSignal(this.route.paramMap, { initialValue: this.route.snapshot?.paramMap })
    : signal(this.route?.snapshot?.paramMap ?? null);
  private readonly queryParamMap = this.route?.queryParamMap
    ? toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot?.queryParamMap })
    : signal(this.route?.snapshot?.queryParamMap ?? null);

  // The course comes only from the URL (/ranking/:courseId). There is no silent fallback to the
  // seed course: the real backend would reject it. Without a course, no badges are requested.
  protected readonly courseCohortId = computed(() => {
    const params = this.paramMap();
    const query = this.queryParamMap();
    return params?.get('courseId') ?? params?.get('id') ?? query?.get('courseId') ?? null;
  });
  protected readonly noCourse = computed(() => !this.courseCohortId());

  protected readonly isMe = computed(() => {
    const f = this.identified();
    if (!f) return false;
    const user = this.auth.currentUser();
    // Staff would request badges with their own id and get 403 student.not-enrolled.
    if (user && user.role.toLowerCase() !== 'student') return false;
    return f.studentId === user?.id;
  });

  /** Staff session: the backend lets the course professor read the badges of every student. */
  private readonly isStaff = computed(() => {
    const role = this.auth.currentUser()?.role;
    return !!role && role.toLowerCase() !== 'student';
  });

  /** Badges show on the own row, and on any row the staff opens. */
  protected readonly canSeeBadges = computed(
    () => !!this.identified() && (this.isMe() || this.isStaff()),
  );

  /** The list of earned badges, with its total, is on screen: the plain count is not needed. */
  protected readonly showsBadgeList = computed(
    () => this.canSeeBadges() && !this.noCourse() && !this.hasBadgesError(),
  );

  private readonly badgesQuery = computed(() => {
    const courseId = this.courseCohortId();
    const f = this.identified();
    if (!courseId || !f || !this.canSeeBadges()) {
      return null;
    }
    // Own row: the session id (the fixture id may differ). Staff: the id of the row they opened.
    const studentId = this.isMe() ? (this.auth.currentUser()?.id ?? f.studentId) : f.studentId;
    return { courseId, studentId };
  });

  protected readonly reloadCount = signal(0);

  /** Own row: the streak is the student's; staff: the streak of the row they opened. */
  protected readonly canSeeStreak = computed(
    () => !!this.identified() && (this.isMe() || this.isStaff()),
  );

  private readonly streakQuery = computed(() => {
    const courseId = this.courseCohortId();
    const f = this.identified();
    if (!courseId || !f || !this.canSeeStreak()) {
      return null;
    }
    // Own row: the session id (the fixture id may differ). Staff: the id of the row they opened.
    const studentId = this.isMe() ? (this.auth.currentUser()?.id ?? f.studentId) : f.studentId;
    return { courseId, studentId };
  });

  /**
   * The streak HUD needs three states, not a number: while it loads, when it honestly opens a
   * row it cannot read (no query), and when the request fails, the current streak is not zero —
   * it is unknown, and saying "no streak" would be a lie (WCAG 3.3.1). `null` data means unknown.
   */
  protected readonly streakState = toSignal(
    combineLatest([toObservable(this.streakQuery), toObservable(this.reloadCount)]).pipe(
      switchMap(([query]) => {
        if (!query) {
          return of({ loading: false, error: false, data: null });
        }
        return this.roadmapData.getProgress(query.studentId, query.courseId).pipe(
          map(progress => ({
            loading: false,
            error: false,
            data: { current: progress.currentStreak, max: progress.maxStreak },
          })),
          catchError(() => of({ loading: false, error: true, data: null })),
          startWith({ loading: true, error: false, data: null }),
        );
      }),
    ),
    { initialValue: { loading: false, error: false, data: null } },
  );

  protected readonly streakLoading = computed(() => this.streakState().loading);
  protected readonly streakData = computed(() => this.streakState().data);

  private readonly studentBadgesState = toSignal(
    combineLatest([toObservable(this.badgesQuery), toObservable(this.reloadCount)]).pipe(
      switchMap(([query]) => {
        if (!query) {
          return of({
            loading: false,
            error: false,
            data: { earned: [] as StudentBadge[], pending: [] as StudentBadge[] },
          });
        }
        return this.badgesData.getStudentBadges(query.courseId, query.studentId).pipe(
          map(data => ({ loading: false, error: false, data })),
          catchError(() =>
            of({
              loading: false,
              error: true,
              data: { earned: [] as StudentBadge[], pending: [] as StudentBadge[] },
            }),
          ),
          startWith({
            loading: true,
            error: false,
            data: { earned: [] as StudentBadge[], pending: [] as StudentBadge[] },
          }),
        );
      }),
    ),
    {
      initialValue: {
        loading: false,
        error: false,
        data: { earned: [] as StudentBadge[], pending: [] as StudentBadge[] },
      },
    },
  );

  protected readonly badgesLoading = computed(() => this.studentBadgesState().loading);
  protected readonly hasBadgesError = computed(() => this.studentBadgesState().error);
  protected readonly earnedBadges = computed(() => this.studentBadgesState().data.earned);

  protected retryBadges(): void {
    this.reloadCount.update(c => c + 1);
  }

  /** Earned badges for the UI kit's showcase: why each one was earned and when. */
  protected readonly earnedShowcase = computed(() => {
    this.i18n.lang(); // re-translate the descriptions when the language changes
    return this.earnedBadges().map(badge => badgeShowcaseItem(this.i18n, badge, true));
  });
  /** Pending badges, greyed out by the showcase, with the criterion that earns them. */
  protected readonly pendingShowcase = computed(() => {
    this.i18n.lang();
    return this.studentBadgesState().data.pending.map(badge =>
      badgeShowcaseItem(this.i18n, badge, false),
    );
  });

  /** Share of the current level already earned (0..100), for the XP stat bar. */
  protected readonly xpPct = computed(() => xpLevelPct(this.row().xpTotal));

  /** Formatted average score or "Sin nota" placeholder when null/unavailable (T-45.11). */
  protected readonly scoreValue = computed<string | number>(() => {
    this.i18n.lang();
    const s = this.row().avgScore;
    return s ?? this.i18n.t('ranking.detail.noScore');
  });

  /** Bar percentage for average score (0..100) or undefined if no score (T-45.11). */
  protected readonly scoreBar = computed<number | undefined>(() => {
    const s = this.row().avgScore;
    return s ?? undefined;
  });

  /** Hint for score stat card (T-45.11). */
  protected readonly scoreHint = computed<string>(() => {
    this.i18n.lang();
    const s = this.row().avgScore;
    return s != null
      ? this.i18n.t('ranking.detail.scoreHint')
      : this.i18n.t('ranking.detail.noScoreHint');
  });

  /** Next position in words: first place, tied, or the XP/score still missing. */
  protected readonly gapText = computed(() => {
    const gap = this.gap();
    this.i18n.lang();
    if (!gap) return '—';
    if (gap.kind === 'top') return this.i18n.t('ranking.detail.gap.top');
    if (gap.kind === 'tied') {
      return this.order() === 'SCORE'
        ? this.i18n.t('ranking.detail.gap.tiedScore', { position: gap.position })
        : this.i18n.t('ranking.detail.gap.tied', { position: gap.position });
    }
    if (this.order() === 'SCORE') {
      return this.i18n.t('ranking.detail.gap.behindScore', {
        score: gap.score ?? 0,
        position: gap.position,
      });
    }
    return this.i18n.t('ranking.detail.gap.behind', {
      xp: gap.xp ?? 0,
      position: gap.position,
    });
  });

  /** Promotion conditions of an identified row (own or staff), one by one. */
  protected readonly checklist = computed(() => {
    const f = this.identified();
    return f ? promotionChecklist(f, this.total()) : null;
  });

  protected toneOf(state: CheckState): 'success' | 'gold' | 'neutral' {
    return state === 'ok' ? 'success' : state === 'pending' ? 'gold' : 'neutral';
  }

  protected stateLabel(state: CheckState): string {
    this.i18n.lang();
    return this.i18n.t(`ranking.detail.checklist.${state}`);
  }

  /** RF-RNK-09: below 10 enrolled there are no zones, so no row is candidate, regular or at risk. */
  protected readonly zonesActive = computed(() => activeCutoffs(this.total()));

  protected readonly candidate = computed(() => {
    const f = this.identified();
    return f ? isCandidatePromotion(f) : false;
  });
  protected readonly isAtRisk = computed(() => {
    const f = this.identified();
    return f ? inRiskRegularity(f) : false;
  });

  /** Level of the row, or a dash when the source did not bring it. */
  protected level(): string {
    const level = this.row().nodeLevel;
    return level === null ? '—' : this.pad(level);
  }

  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }
}
