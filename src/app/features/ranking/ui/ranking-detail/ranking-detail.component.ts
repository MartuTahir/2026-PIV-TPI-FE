import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import {
  type GenericAchievementBadge,
  GenericAvatar,
  GenericBadge,
  GenericBadgeShowcase,
  GenericButton,
  GenericEmptyState,
  GenericStat,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RankingRow, RankingAnonRow } from '../../data-access/ranking.models';
import {
  activeCutoffs,
  type CheckState,
  inRiskRegularity,
  isCandidatePromotion,
  type PositionGap,
  promotionChecklist,
} from '../../domain/ranking.rules';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import {
  CRITERIA_WITH_VALUE,
  StudentBadge,
} from '../../../roadmap/data-access/badges/badges.models';
import { insigniaArtOf } from '../../../roadmap/ui/badge-icons/insignia-art';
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
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rk-detail">
      <header class="rk-detail-head">
        <span class="rk-detail-avatar">
          <!-- Profile photo (Users); anonymous rows have none, so the kit shows initials. -->
          <generic-avatar size="xl" [src]="row().photoUrl ?? undefined" [name]="displayName()" />
        </span>
        <div class="rk-detail-who">
          @if (identified(); as f) {
            <h3 class="rk-detail-name">{{ f.name }} {{ f.lastName }}</h3>
            @if (f.fileNumber) {
              <p class="rk-detail-file">
                {{ 'ranking.detail.fileNumber' | t: { n: f.fileNumber } }}
              </p>
            }
          } @else {
            <h3 class="rk-detail-name">{{ anon().pseudonym }}</h3>
          }
          <p class="rk-detail-position">
            {{ 'ranking.detail.position' | t }}
            <strong class="tabular">{{ pad(row().position) }}</strong>
            / {{ total() }}
          </p>
        </div>
      </header>

      <div class="rk-detail-grid">
        <generic-stat [label]="'ranking.detail.level' | t" [value]="level()" />
        <generic-stat
          [label]="'ranking.detail.xp' | t"
          [value]="row().xpTotal"
          [bar]="xpPct()"
          [hint]="'ranking.detail.xpHint' | t: { pct: xpPct() }"
        />
        <generic-stat [label]="'ranking.detail.badges' | t" [value]="row().badges" />
        <generic-stat [label]="'ranking.detail.nextPosition' | t" [value]="gapText()" />
        <generic-stat
          [label]="'ranking.detail.lives' | t"
          [value]="row().lives ?? '—'"
          [of]="row().lives === null ? '' : '/ ' + maxLives"
        />
      </div>

      @if (identified(); as f) {
        <!-- Course closing — only with an identified row (the student's own row or staff role) -->
        <section class="rk-detail-closing" aria-labelledby="rk-detail-closing-title">
          <h4 id="rk-detail-closing-title" class="rk-detail-section">
            {{ 'ranking.detail.closing' | t }}
          </h4>
          <div>
            @if (!zonesActive()) {
              <generic-badge tone="neutral">{{ 'ranking.detail.noZones' | t }}</generic-badge>
            } @else if (candidate()) {
              <generic-badge tone="success">{{ 'ranking.detail.candidate' | t }}</generic-badge>
            } @else if (isAtRisk()) {
              <generic-badge tone="danger">{{ 'ranking.detail.risk' | t }}</generic-badge>
            } @else {
              <generic-badge tone="neutral">{{ 'ranking.detail.regular' | t }}</generic-badge>
            }
          </div>

          <!-- What is missing for the promotion, condition by condition (RF-RNK-05). -->
          @if (checklist(); as c) {
            <h5 id="rk-detail-checklist-title" class="rk-detail-label">
              {{ 'ranking.detail.checklist.title' | t }}
            </h5>
            <ul class="rk-detail-checklist" aria-labelledby="rk-detail-checklist-title">
              <li>
                <generic-badge size="sm" [tone]="toneOf(c.zone)">
                  {{ stateLabel(c.zone) }}
                </generic-badge>
                <span class="rk-detail-check-text">
                  {{ 'ranking.detail.checklist.zone' | t }}
                  @if (c.zone === 'unknown') {
                    <small>{{ 'ranking.detail.checklist.zoneOff' | t }}</small>
                  }
                </span>
              </li>
              <li>
                <generic-badge size="sm" [tone]="toneOf(c.lostLives)">
                  {{ stateLabel(c.lostLives) }}
                </generic-badge>
                <span class="rk-detail-check-text">
                  {{ 'ranking.detail.checklist.lostLives' | t }}
                  @if (f.lostLives !== null) {
                    <small>
                      {{ 'ranking.detail.checklist.lostLivesValue' | t: { n: f.lostLives } }}
                    </small>
                  }
                </span>
              </li>
              <li>
                <generic-badge size="sm" [tone]="toneOf(c.mandatory)">
                  {{ stateLabel(c.mandatory) }}
                </generic-badge>
                <span class="rk-detail-check-text">
                  {{ 'ranking.detail.checklist.mandatory' | t }}
                  <small>
                    {{
                      'ranking.detail.checklist.mandatoryValue' | t: { pct: f.mandatoryPassedPct }
                    }}
                  </small>
                </span>
              </li>
            </ul>
          }

          <div class="rk-detail-grid">
            <generic-stat [label]="'ranking.detail.exercises' | t" [value]="f.completedExercises" />
          </div>

          <!-- Badges (HU-22): the kit showcase in read-only mode, with translated chips. Own row, or
               any row for staff (the backend lets the course professor read every student). -->
          @if (canSeeBadges()) {
            @if (noCourse()) {
              <section class="rk-detail-badges" aria-labelledby="rk-badges-no-course">
                <span id="rk-badges-no-course" class="rk-detail-label">
                  {{ 'badges.mine.openFromCourse' | t }}
                </span>
              </section>
            } @else if (hasBadgesError()) {
              <section class="rk-detail-badges" aria-labelledby="rk-badges-earned">
                <span id="rk-badges-earned" class="rk-detail-label">
                  {{ 'badges.mine.earned' | t }}
                </span>
                <generic-empty-state
                  [title]="'badges.mine.errorTitle' | t"
                  [description]="'badges.mine.errorDescription' | t"
                >
                  <generic-button action variant="secondary" size="sm" (click)="retryBadges()">
                    {{ 'badges.mine.retry' | t }}
                  </generic-button>
                </generic-empty-state>
              </section>
            } @else {
              <section class="rk-detail-badges" aria-labelledby="rk-badges-earned">
                <span id="rk-badges-earned" class="rk-detail-label">
                  {{ 'badges.mine.earned' | t }}
                </span>
                @if (earnedShowcase().length > 0) {
                  <generic-badge-showcase
                    [badges]="earnedShowcase()"
                    [interactive]="false"
                    [earnedLabel]="'ranking.detail.earned' | t"
                    [lockedLabel]="'ranking.detail.locked' | t"
                    [badgeLabel]="'ranking.detail.badge' | t"
                  />
                } @else {
                  <generic-empty-state
                    [title]="'badges.mine.emptyTitle' | t"
                    [description]="'badges.mine.emptyDescription' | t"
                  />
                }
              </section>

              @if (pendingShowcase().length > 0) {
                <section class="rk-detail-badges" aria-labelledby="rk-badges-pending">
                  <span id="rk-badges-pending" class="rk-detail-label">
                    {{ 'badges.mine.pending' | t }}
                  </span>
                  <generic-badge-showcase
                    [badges]="pendingShowcase()"
                    [interactive]="false"
                    [earnedLabel]="'ranking.detail.earned' | t"
                    [lockedLabel]="'ranking.detail.locked' | t"
                    [badgeLabel]="'ranking.detail.badge' | t"
                  />
                </section>
              }
            }
          } @else {
            <section class="rk-detail-badges" aria-labelledby="rk-badges-other">
              <span id="rk-badges-other" class="rk-detail-label">
                {{ 'badges.mine.otherStudentsUnavailable' | t }}
              </span>
            </section>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .rk-detail {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .rk-detail-head {
      display: flex;
      align-items: center;
      gap: var(--space-4);
    }

    /* The kit renders avatar images pixelated (made for the pixel sprite): photos look jagged. */
    .rk-detail-avatar ::ng-deep generic-avatar .img {
      image-rendering: auto;
    }

    /* The kit avatar sizes itself (xl = 72px): the box only keeps it centred and unshrunk. */
    .rk-detail-avatar {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
    }

    .rk-detail-who {
      min-width: 0;
    }

    .rk-detail-name {
      margin: 0;
      font-size: var(--fs-h3);
      line-height: 1.25;
      overflow-wrap: anywhere;
    }

    .rk-detail-file,
    .rk-detail-position {
      margin: var(--space-1) 0 0;
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .rk-detail-position strong {
      color: var(--text-primary);
    }

    .rk-detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
      gap: var(--space-2);
    }

    .rk-detail-label {
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .rk-detail-closing {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: var(--border-width) solid var(--border-subtle);
    }

    .rk-detail-section {
      margin: 0;
      font-size: var(--fs-body);
    }

    .rk-detail-checklist {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .rk-detail-checklist li {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
    }

    .rk-detail-check-text {
      display: grid;
    }

    .rk-detail-check-text small {
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .rk-detail-badges {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
  `,
})
export class RankingDetailComponent {
  readonly row = input.required<DetailRow>();

  readonly total = input<number>(0);

  /** PAR-12: a student has at most 3 lives. */
  protected readonly maxLives = 3;

  /** Distance to the position above, measured by the page over the whole list. */
  readonly gap = input<PositionGap | null>(null);

  private readonly badgesData = inject(BadgesDataPort);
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

  /** Earned badges for the UI kit's showcase, with the award date as their description. */
  protected readonly earnedShowcase = computed(() => {
    this.i18n.lang(); // re-translate the descriptions when the language changes
    return this.earnedBadges().map(badge => {
      const date = this.formatDate(badge.grantedIn);
      return this.toShowcase(
        badge,
        true,
        date ? this.i18n.t('badges.mine.earnedOn', { date }) : undefined,
      );
    });
  });
  /** Pending badges, greyed out by the showcase, with the criterion that earns them. */
  protected readonly pendingShowcase = computed(() => {
    this.i18n.lang();
    return this.studentBadgesState().data.pending.map(badge =>
      this.toShowcase(badge, false, this.criterionText(badge)),
    );
  });

  /** Share of the current level already earned (0..100), for the XP stat bar. */
  protected readonly xpPct = computed(() => xpLevelPct(this.row().xpTotal));

  /** Next position in words: first place, tied, or the XP still missing. */
  protected readonly gapText = computed(() => {
    const gap = this.gap();
    this.i18n.lang();
    if (!gap) return '—';
    if (gap.kind === 'top') return this.i18n.t('ranking.detail.gap.top');
    if (gap.kind === 'tied')
      return this.i18n.t('ranking.detail.gap.tied', { position: gap.position });
    return this.i18n.t('ranking.detail.gap.behind', { xp: gap.xp, position: gap.position });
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

  /** Award date in the active language (dd/mm/yyyy in Spanish); empty when unknown. */
  private formatDate(isoDate?: string): string {
    const date = isoDate ? new Date(isoDate) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(this.i18n.lang() === 'en' ? 'en-US' : 'es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  }

  private toShowcase(
    badge: StudentBadge,
    earned: boolean,
    description: string | undefined,
  ): GenericAchievementBadge {
    return {
      id: badge.badgeId,
      label: badge.name,
      art: insigniaArtOf(badge.code),
      earned,
      description,
    };
  }

  private criterionText(badge: StudentBadge): string {
    const key = `badges.criteria.${badge.criterion}`;
    if (!badge.criterion || !this.i18n.has(key)) return badge.description || '';
    const label = this.i18n.t(key);
    return CRITERIA_WITH_VALUE.has(badge.criterion) && badge.valueCriterion != null
      ? `${label}: ${badge.valueCriterion}`
      : label;
  }
}
