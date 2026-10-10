import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import {
  GenericAchievementBadge,
  GenericBadgeShowcase,
  GenericButton,
  GenericEmptyState,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CURRENT_STUDENT_ID } from '../../data-access/mocks/ranking.seed';
import { RankingRow, RankingAnonRow } from '../../data-access/ranking.models';
import { inRiskRegularity, isCandidatePromotion } from '../../domain/ranking.rules';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import {
  CRITERIA_WITH_VALUE,
  StudentBadge,
} from '../../../roadmap/data-access/badges/badges.models';
import { AvatarSpriteComponent } from '../../../roadmap/ui/avatar-sprite/avatar-sprite.component';
import { insigniaArtOf } from '../../../roadmap/ui/badge-icons/insignia-art';
import { LivesComponent } from '../../../roadmap/ui/lives/lives.component';
import { StreakComponent } from '../../../roadmap/ui/streak/streak.component';
import { xpBarMaskTransform } from './xp-bar';
import { PERCENTILE_HELP } from '../../domain/ranking.rules';

type DetailRow = RankingRow | RankingAnonRow;

function isIdentified(f: DetailRow): f is RankingRow {
  return 'name' in f;
}

/**
 * Detail of a ranking row (RF-RNK-07), videogame HUD style. Visibility
 * is already resolved in the data:
 *  - identified row (`name` present) → the adapter sent it because it is the student's own
 *    row or because the role is PROFESOR → identity and audit are shown.
 *  - anonymous row → only stats (XP, node, percentile, badges, lives, coins).
 * This component does not decide anything about privacy again: it renders what it received.
 */
@Component({
  selector: 'app-ranking-detail',
  imports: [
    GenericTooltip,
    GenericBadgeShowcase,
    GenericButton,
    GenericEmptyState,
    StreakComponent,
    LivesComponent,
    AvatarSpriteComponent,
    TPipe,
  ],
  template: `
    <div class="rk-hud">
      <!-- Profile: hexagonal shield + identity -->
      <div style="display:flex;align-items:center;gap:1rem">
        <span class="rk-shield">
          <app-avatar-sprite label="" [config]="row().avatar" [height]="108" />
        </span>
        <div style="min-width:0">
          @if (identified(); as f) {
            <div
              class="console-font"
              style="font-size:1.6rem;line-height:1.2;letter-spacing:0.04em;text-transform:uppercase;color:var(--rk-ink)"
            >
              {{ f.name }} {{ f.lastName }}
            </div>
            @if (f.fileNumber) {
              <div class="console-font rk-neon-primary" style="font-size:1rem">
                Legajo {{ f.fileNumber }}
              </div>
            }
          } @else {
            <div
              class="console-font"
              style="font-size:1.6rem;letter-spacing:0.04em;text-transform:uppercase;color:var(--rk-ink)"
            >
              {{ anon().pseudonym }}
            </div>
          }
          <div class="rk-plate">
            <span class="rk-plate__k">PUESTO</span>
            <span class="rk-plate__v tabular">{{ pad(row().position) }} / {{ total() }}</span>
          </div>
        </div>
      </div>

      <!-- HUD: LEVEL · XP · PERCENTILE -->
      <div style="display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:0.5rem">
        <div class="rk-stat" style="align-items:center;justify-content:center;text-align:center">
          <span class="rk-stat__label">NIVEL ACTUAL</span>
          <span class="rk-stat__value rk-neon-primary">{{ level() }}</span>
        </div>
        <div class="rk-stat">
          <div style="display:flex;justify-content:space-between;align-items:baseline">
            <span class="rk-stat__label">XP TOTAL</span>
            <span class="title-font tabular" style="font-size:0.7rem">{{ row().xpTotal }}</span>
          </div>
          <span class="rk-xpbar" aria-hidden="true">
            <span class="rk-xpbar__mask" [style.transform]="xpMaskTransform()"></span>
          </span>
        </div>
        <div class="rk-stat" style="align-items:center;justify-content:center;text-align:center">
          <generic-tooltip #pctlTip [text]="percentileHelp" position="bottom">
            <span
              class="rk-stat__label"
              tabindex="0"
              [attr.aria-describedby]="pctlTip.visible() ? pctlTip.tooltipId : null"
            >
              PERCENTIL
            </span>
          </generic-tooltip>
          <span class="rk-stat__value rk-neon-accent">P{{ row().percentile }}</span>
        </div>
      </div>

      <!-- Inventory: coins + lives + streak -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.6rem">
        <div class="rk-stat" style="flex-direction:row;align-items:center;gap:0.6rem">
          <span class="rk-coin" aria-hidden="true"></span>
          <span class="rk-stat__label">MONEDAS</span>
          <span class="title-font tabular" style="margin-left:auto;font-size:0.8rem">
            {{ row().coins ?? '—' }}
          </span>
        </div>
        <div class="rk-stat" style="flex-direction:row;align-items:center;gap:0.6rem">
          <span class="rk-stat__label">VIDAS</span>
          <span style="margin-left:auto">
            @let lives = row().lives;
            @if (lives !== null) {
              <app-lives [current]="lives" [size]="20" />
            } @else {
              <span class="dim-50 tabular" style="font-size:0.7rem">—</span>
            }
          </span>
        </div>
        <div class="rk-stat" style="flex-direction:row;align-items:center;gap:0.6rem">
          <span class="rk-stat__label">RACHA</span>
          <span style="margin-left:auto"><app-streak /></span>
        </div>
      </div>

      @if (identified(); as f) {
        <!-- Audit / closing — only with an identified row (the student's own row or staff role) -->
        <div class="rk-audit">
          <span class="rk-stat__label">CIERRE DEL CURSO</span>
          <div class="rk-audit__grid">
            <div class="rk-stat">
              <span class="rk-stat__label">INSIGNIAS</span>
              <span class="rk-stat__value tabular">
                @if (isMe()) {
                  @if (noCourse() || hasBadgesError()) {
                    —
                  } @else {
                    {{ earnedBadges().length }}
                  }
                } @else {
                  —
                }
              </span>
            </div>
            <div class="rk-stat">
              <span class="rk-stat__label">VIDAS PERD.</span>
              <span class="rk-stat__value tabular">{{ f.lostLives ?? '—' }}</span>
            </div>
            <div class="rk-stat">
              <span class="rk-stat__label">EJERCICIOS</span>
              <span class="rk-stat__value tabular">{{ f.completedExercises }}</span>
            </div>
            <div class="rk-stat">
              <span class="rk-stat__label">OBLIGATORIOS</span>
              <span class="rk-stat__value tabular">{{ f.mandatoryPassedPct }}%</span>
            </div>
          </div>
          <div>
            @if (candidate()) {
              <span class="rk-mark rk-mark--promo">CANDIDATO A PROMOCIÓN</span>
            } @else if (isAtRisk()) {
              <span class="rk-mark rk-mark--risk">RIESGO DE REGULARIDAD</span>
            } @else {
              <span class="rk-mark rk-mark--none">REGULAR</span>
            }
          </div>

          <!-- Badges (HU-22). TODO(ui-kit#59): GenericBadgeShowcase read-only mode and translatable labels -->
          @if (isMe()) {
            @if (noCourse()) {
              <section class="rk-badges" aria-labelledby="rk-badges-no-course">
                <span id="rk-badges-no-course" class="rk-stat__label">
                  {{ 'badges.mine.openFromCourse' | t }}
                </span>
              </section>
            } @else if (hasBadgesError()) {
              <section class="rk-badges" aria-labelledby="rk-badges-earned">
                <span id="rk-badges-earned" class="rk-stat__label">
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
              <section class="rk-badges" aria-labelledby="rk-badges-earned">
                <span id="rk-badges-earned" class="rk-stat__label">
                  {{ 'badges.mine.earned' | t }}
                </span>
                @if (earnedShowcase().length > 0) {
                  <generic-badge-showcase [badges]="earnedShowcase()" />
                } @else {
                  <generic-empty-state
                    [title]="'badges.mine.emptyTitle' | t"
                    [description]="'badges.mine.emptyDescription' | t"
                  />
                }
              </section>

              @if (pendingShowcase().length > 0) {
                <section class="rk-badges" aria-labelledby="rk-badges-pending">
                  <span id="rk-badges-pending" class="rk-stat__label">
                    {{ 'badges.mine.pending' | t }}
                  </span>
                  <generic-badge-showcase [badges]="pendingShowcase()" />
                </section>
              }
            }
          } @else {
            <section class="rk-badges" aria-labelledby="rk-badges-other">
              <span id="rk-badges-other" class="rk-stat__label">
                {{ 'badges.mine.otherStudentsUnavailable' | t }}
              </span>
            </section>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .dim-50 {
      opacity: 0.5;
    }

    .rk-neon-primary {
      color: var(--rk-cyan);
      text-shadow:
        0 0 4px var(--rk-cyan),
        0 0 14px rgba(139, 92, 246, 0.4);
    }
    .rk-neon-accent {
      color: var(--rk-magenta);
      text-shadow:
        0 0 4px var(--rk-magenta),
        0 0 14px rgba(244, 63, 94, 0.4);
    }

    .rk-xpbar {
      display: block;
      width: 100%;
      height: 6px;
      background: repeating-linear-gradient(90deg, #075063 0 3px, var(--rk-cyan) 3px 6px);
      border: 1px solid var(--rk-bg3);
      overflow: hidden;
    }
    /* A full-width cover slides right to reveal the track. This keeps the stripes anchored and
       at their real size while progress remains a transform-only animation. */
    .rk-xpbar__mask {
      display: block;
      width: 100%;
      height: 100%;
      background: var(--rk-bg);
      transition: transform 0.3s ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .rk-xpbar__mask {
        transition: none;
      }
    }

    .rk-hud {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      padding: 1rem;
      border: 2px solid var(--rk-cyan);
      border-radius: 4px;
      background: var(--rk-bg2);
      box-shadow:
        0 0 20px rgba(0, 229, 255, 0.22),
        inset 0 0 30px rgba(0, 0, 0, 0.3);
      font-family: var(--font-console);
    }

    .rk-shield {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      overflow: hidden;
      width: 76px;
      height: 76px;
      flex-shrink: 0;
      border-radius: 50%;
      background: var(--rk-bg);
      border: 2px solid var(--rk-cyan);
      padding: 3px;
      box-shadow: 0 0 14px rgba(0, 229, 255, 0.35);
    }

    .rk-plate {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      margin-top: 0.45rem;
    }
    .rk-plate__k {
      font-family: var(--font-title);
      font-size: 0.42rem;
      letter-spacing: 0.14em;
      color: var(--rk-cyan);
    }
    .rk-plate__v {
      font-family: var(--font-title);
      font-size: 0.85rem;
      line-height: 1;
      color: var(--rk-ink);
    }
    .rk-stat {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      padding: 0.7rem 0.8rem;
      border: 2px solid var(--rk-bg3);
      background: var(--rk-bg);
    }
    .rk-stat__label {
      font-family: var(--font-title);
      font-size: 0.44rem;
      letter-spacing: 0.12em;
      color: var(--rk-cyan);
    }
    .rk-stat__value {
      font-family: var(--font-title);
      font-size: 1.2rem;
      line-height: 1.2;
      color: var(--rk-ink);
    }

    .rk-audit {
      border-top: 2px solid var(--rk-bg3);
      padding-top: 0.85rem;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .rk-audit__grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 0.5rem;
    }
    .rk-audit__grid .rk-stat {
      align-items: center;
      text-align: center;
    }
    .rk-mark {
      display: inline-block;
      font-family: var(--font-console);
      font-size: 1rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 0.3rem 0.6rem;
      border: 2px solid currentColor;
      border-radius: 3px;
      line-height: 1.1;
    }
    .rk-mark--promo {
      color: var(--rk-promo);
      text-shadow: 0 0 6px rgba(16, 185, 129, 0.6);
    }
    .rk-mark--risk {
      color: var(--rk-risk);
      text-shadow: 0 0 6px rgba(239, 68, 68, 0.6);
    }
    .rk-mark--none {
      color: var(--rk-ink);
      opacity: 0.45;
    }

    .rk-coin {
      position: relative;
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      background: var(--rk-yellow);
      clip-path: polygon(
        33% 0,
        67% 0,
        67% 11%,
        89% 11%,
        89% 33%,
        100% 33%,
        100% 67%,
        89% 67%,
        89% 89%,
        67% 89%,
        67% 100%,
        33% 100%,
        33% 89%,
        11% 89%,
        11% 67%,
        0 67%,
        0 33%,
        11% 33%,
        11% 11%,
        33% 11%
      );
      box-shadow: 0 0 6px rgba(255, 214, 10, 0.7);
    }

    .rk-coin::before {
      content: '';
      position: absolute;
      left: 39%;
      top: 17%;
      width: 22%;
      height: 66%;
      background: #b9840c;
    }

    .rk-badges {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      margin-top: 0.4rem;
    }
  `,
})
export class RankingDetailComponent {
  protected readonly percentileHelp = PERCENTILE_HELP;

  readonly row = input.required<DetailRow>();

  readonly total = input<number>(0);

  private readonly badgesData = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  protected readonly identified = computed(() => {
    const f = this.row();
    return isIdentified(f) ? f : null;
  });
  protected readonly anon = computed(() => this.row() as RankingAnonRow);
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
    return f.studentId === CURRENT_STUDENT_ID || f.studentId === user?.id;
  });

  private readonly badgesQuery = computed(() => {
    const courseId = this.courseCohortId();
    const f = this.identified();
    if (!courseId || !f || !this.isMe()) {
      return null;
    }
    const studentId = this.auth.currentUser()?.id ?? f.studentId;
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

  /** Slides the cover right to reveal the XP earned in the current level. */
  protected readonly xpMaskTransform = computed(() => xpBarMaskTransform(this.row().xpTotal));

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
