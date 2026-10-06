import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { catchError, of, switchMap } from 'rxjs';

import { GenericEmptyState } from '@2026-p4-fe/ui';
import { AuthService } from '../../../../core/auth/auth.service';
import { CURRENT_STUDENT_ID } from '../../data-access/mocks/ranking.seed';
import { RankingRow, RankingAnonRow } from '../../data-access/ranking.models';
import { inRiskRegularity, isCandidatePromotion } from '../../domain/ranking.rules';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import {
  CRITERIA_WITH_VALUE,
  CRITERION_LABEL,
  StudentBadge,
} from '../../../roadmap/data-access/badges/badges.models';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { AvatarSpriteComponent } from '../../../roadmap/ui/avatar-sprite/avatar-sprite.component';
import { BADGE_ICONS, type BadgeIcon } from '../../../roadmap/ui/badge-icons/badge-icons';
import { GENERIC_ICONS } from '../../../roadmap/ui/badge-icons/generic-icons';
import { LivesComponent } from '../../../roadmap/ui/lives/lives.component';
import { PixelIconComponent } from '../../../roadmap/ui/pixel-icon/pixel-icon.component';
import { StreakComponent } from '../../../roadmap/ui/streak/streak.component';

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
    GenericEmptyState,
    PixelIconComponent,
    StreakComponent,
    LivesComponent,
    AvatarSpriteComponent,
  ],
  template: `
    <div class="rk-hud">
      <!-- Profile: hexagonal shield + identity -->
      <div style="display:flex;align-items:center;gap:1rem">
        <span class="rk-shield"><app-avatar-sprite [config]="row().avatar" [height]="108" /></span>
        <div style="min-width:0">
          @if (identified(); as f) {
            <div
              class="console-font"
              style="font-size:1.6rem;line-height:1.2;letter-spacing:0.04em;text-transform:uppercase;color:var(--rk-ink)"
            >
              {{ f.name }} {{ f.lastName }}
            </div>
            <div class="console-font rk-neon-primary" style="font-size:1rem">
              Legajo {{ f.fileNumber }}
            </div>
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
          <span class="rk-stat__value rk-neon-primary">{{ pad(row().nodeLevel) }}</span>
        </div>
        <div class="rk-stat">
          <div style="display:flex;justify-content:space-between;align-items:baseline">
            <span class="rk-stat__label">XP TOTAL</span>
            <span class="title-font tabular" style="font-size:0.7rem">{{ row().xpTotal }}</span>
          </div>
          <span class="rk-xpbar" aria-hidden="true">
            <span class="rk-xpbar__fill" [style.width.%]="xpPct()"></span>
          </span>
        </div>
        <div class="rk-stat" style="align-items:center;justify-content:center;text-align:center">
          <span class="rk-stat__label">PERCENTIL</span>
          <span class="rk-stat__value rk-neon-accent">P{{ row().percentile }}</span>
        </div>
      </div>

      <!-- Inventory: coins + lives + streak -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.6rem">
        <div class="rk-stat" style="flex-direction:row;align-items:center;gap:0.6rem">
          <span class="rk-coin" aria-hidden="true"></span>
          <span class="rk-stat__label">MONEDAS</span>
          <span class="title-font tabular" style="margin-left:auto;font-size:0.8rem">
            {{ row().coins }}
          </span>
        </div>
        <div class="rk-stat" style="flex-direction:row;align-items:center;gap:0.6rem">
          <span class="rk-stat__label">VIDAS</span>
          <span style="margin-left:auto"><app-lives [current]="row().lives" [size]="20" /></span>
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
              <span class="rk-stat__value tabular">{{ earnedBadges().length }}</span>
            </div>
            <div class="rk-stat">
              <span class="rk-stat__label">VIDAS PERD.</span>
              <span class="rk-stat__value tabular">{{ f.lostLives }}</span>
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

          <!-- Badges section -->
          <div class="rk-badges">
            <span class="rk-stat__label">INSIGNIAS OBTENIDAS</span>
            @if (earnedBadges().length > 0) {
              <div class="rk-badges__grid" role="list" aria-label="Insignias obtenidas">
                @for (badge of earnedBadges(); track badge.badgeId) {
                  <div class="rk-badge-card" role="listitem">
                    <app-pixel-icon
                      [grid]="icon(badge.code).grid"
                      [colors]="icon(badge.code).colors"
                      [size]="24"
                      [attr.title]="badge.name"
                      [attr.aria-label]="badge.name"
                    />
                    <div class="rk-badge-card__info">
                      <span class="rk-badge-card__name">{{ badge.name }}</span>
                      @if (formatDate(badge.grantedIn); as date) {
                        <span class="rk-badge-card__date">{{ date }}</span>
                      }
                    </div>
                  </div>
                }
              </div>
            } @else {
              <generic-empty-state
                title="Todavía no ganaste insignias en este curso"
                description="Completá nodos y desafíos para conseguir tus primeras insignias."
              />
            }

            @if (pendingBadges().length > 0) {
              <div class="rk-badges__pending">
                <span class="rk-stat__label">INSIGNIAS PENDIENTES</span>
                <div class="rk-badges__grid" role="list" aria-label="Insignias pendientes">
                  @for (badge of pendingBadges(); track badge.badgeId) {
                    <div class="rk-badge-card rk-badge-card--pending" role="listitem">
                      <app-pixel-icon
                        class="rk-badge-icon--dimmed"
                        [grid]="icon(badge.code).grid"
                        [colors]="icon(badge.code).colors"
                        [size]="24"
                        [attr.title]="badge.name"
                        [attr.aria-label]="badge.name"
                      />
                      <div class="rk-badge-card__info">
                        <span class="rk-badge-card__name">{{ badge.name }}</span>
                        <span class="rk-badge-card__criterion">{{ criterionText(badge) }}</span>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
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
      background: var(--rk-bg);
      border: 1px solid var(--rk-bg3);
      overflow: hidden;
    }
    .rk-xpbar__fill {
      display: block;
      height: 100%;
      background: repeating-linear-gradient(90deg, #075063 0 3px, var(--rk-cyan) 3px 6px);
      transition: width 0.3s ease;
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

    .rk-badges__pending {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 0.4rem;
    }

    .rk-badges__grid {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .rk-badge-card {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.45rem 0.6rem;
      background: var(--tpi-surface, var(--rk-bg));
      border: 1px solid var(--tpi-border, var(--rk-bg3));
      border-radius: 4px;
    }

    .rk-badge-card--pending {
      opacity: 0.85;
      border-style: dashed;
    }

    .rk-badge-icon--dimmed {
      opacity: 0.45;
      filter: grayscale(0.8);
    }

    .rk-badge-card__info {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      min-width: 0;
      flex: 1;
    }

    .rk-badge-card__name {
      font-family: var(--font-title);
      font-size: 0.75rem;
      color: var(--tpi-text, var(--rk-ink));
      line-height: 1.2;
    }

    .rk-badge-card__date {
      font-family: var(--font-console);
      font-size: 0.65rem;
      color: var(--tpi-text-secondary, var(--rk-cyan));
    }

    .rk-badge-card__criterion {
      font-size: 0.65rem;
      color: var(--tpi-text-secondary, var(--rk-cyan));
      line-height: 1.2;
    }
  `,
})
export class RankingDetailComponent {
  readonly row = input.required<DetailRow>();

  readonly total = input<number>(0);

  private readonly badgesData = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);

  protected readonly identified = computed(() => {
    const f = this.row();
    return isIdentified(f) ? f : null;
  });
  protected readonly anon = computed(() => this.row() as RankingAnonRow);
  private readonly store = inject(RoadmapStore, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });

  private readonly courseCohortId = computed(() => {
    return (
      this.route?.snapshot.paramMap.get('id') ??
      this.route?.snapshot.paramMap.get('courseId') ??
      this.route?.snapshot.queryParamMap.get('courseId') ??
      this.store?.courseCohortId() ??
      ''
    );
  });

  private readonly badgesQuery = computed(() => {
    const courseId = this.courseCohortId();
    const f = this.identified();
    if (!courseId || !f) {
      return null;
    }
    // ponytail: ranking rows are mock ids until the ranking HTTP adapter exists
    const studentId =
      f.studentId === CURRENT_STUDENT_ID
        ? (this.auth.currentUser()?.id ?? f.studentId)
        : f.studentId;
    return { courseId, studentId };
  });

  private readonly studentBadges = toSignal(
    toObservable(this.badgesQuery).pipe(
      switchMap(query =>
        query
          ? this.badgesData
              .getStudentBadges(query.courseId, query.studentId)
              .pipe(
                catchError(() =>
                  of({ earned: [] as StudentBadge[], pending: [] as StudentBadge[] }),
                ),
              )
          : of({ earned: [] as StudentBadge[], pending: [] as StudentBadge[] }),
      ),
    ),
    { initialValue: { earned: [] as StudentBadge[], pending: [] as StudentBadge[] } },
  );

  protected readonly earnedBadges = computed(() => this.studentBadges().earned);
  protected readonly pendingBadges = computed(() => this.studentBadges().pending);

  protected readonly xpPct = computed(() => {
    const xp = this.row().xpTotal;
    return Math.round(((xp % 700) / 700) * 100);
  });

  protected readonly candidate = computed(() => {
    const f = this.identified();
    return f ? isCandidatePromotion(f) : false;
  });
  protected readonly isAtRisk = computed(() => {
    const f = this.identified();
    return f ? inRiskRegularity(f) : false;
  });

  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  protected formatDate(isoDate?: string): string {
    if (!isoDate) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return '';
    const day = String(parsed.getUTCDate()).padStart(2, '0');
    const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${parsed.getUTCFullYear()}`;
  }

  protected badgeTitle(badge: StudentBadge): string {
    const date = this.formatDate(badge.grantedIn);
    return date ? `${badge.name} — ${date}` : badge.name;
  }

  protected icon(code: string): BadgeIcon {
    return (
      BADGE_ICONS[code] ??
      GENERIC_ICONS[code] ??
      GENERIC_ICONS[code?.toLowerCase()] ??
      BADGE_ICONS['badge_first_try']
    );
  }

  protected criterionText(badge: StudentBadge): string {
    if (badge.criterion && CRITERION_LABEL[badge.criterion]) {
      if (CRITERIA_WITH_VALUE.has(badge.criterion) && badge.valueCriterion != null) {
        return `${CRITERION_LABEL[badge.criterion]}: ${badge.valueCriterion}`;
      }
      return CRITERION_LABEL[badge.criterion];
    }
    return badge.description || '';
  }
}
