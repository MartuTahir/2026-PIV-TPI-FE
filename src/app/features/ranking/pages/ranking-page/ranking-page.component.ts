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
  template: `
    <section class="ranking-page">
      <header class="page-head">
        <h1>Ranking</h1>
        <p>
          Posición por XP dentro del curso. La zona de riesgo depende de los obligatorios
          pendientes, no solo del XP.
        </p>
      </header>

      @if (!courseId()) {
        <!-- The sidebar opens /ranking without a course: the user picks one of theirs first. -->
        @if (myCourses.isLoading() || choices().length === 1) {
          <div aria-busy="true">
            <p class="visually-hidden" role="status">Cargando tus cursos...</p>
            <generic-skeleton variant="card" />
          </div>
        } @else if (myCourses.error()) {
          <generic-empty-state
            title="No pudimos traer tus cursos"
            description="Probá de nuevo en unos minutos."
          >
            <generic-button action variant="secondary" size="sm" (click)="myCourses.reload()">
              Reintentar
            </generic-button>
          </generic-empty-state>
        } @else if (choices().length === 0) {
          <generic-empty-state
            title="Todavía no estás en ningún curso"
            description="El ranking se arma por curso: cuando te sumes a uno, vas a ver tu posición acá."
          />
        } @else {
          <nav class="course-pick" aria-label="Elegí un curso para ver su ranking">
            <p class="muted">Elegí un curso para ver su ranking.</p>
            <ul>
              @for (course of choices(); track course.id) {
                <li>
                  <a class="course-link" [routerLink]="['/ranking', course.id]">
                    {{ course.name }}
                  </a>
                </li>
              }
            </ul>
          </nav>
        }
      } @else if (loading()) {
        <div aria-busy="true">
          <p class="visually-hidden" role="status">Cargando el ranking...</p>
          <!-- Same table the ranking renders, so the page does not jump when the data arrives. -->
          <div class="table-wrap" aria-hidden="true">
            <table>
              <thead>
                <tr>
                  <th class="sk-pos"><generic-skeleton /></th>
                  <th><generic-skeleton /></th>
                  <th class="sk-num"><generic-skeleton /></th>
                  <th class="sk-num"><generic-skeleton /></th>
                  <th class="sk-num"><generic-skeleton /></th>
                  <th class="sk-state"><generic-skeleton /></th>
                </tr>
              </thead>
              <tbody>
                @for (placeholder of skeletonRows; track placeholder) {
                  <tr>
                    <td><generic-skeleton /></td>
                    <td class="sk-who">
                      <generic-skeleton variant="avatar" />
                      <generic-skeleton class="sk-name" />
                    </td>
                    <td><generic-skeleton /></td>
                    <td><generic-skeleton /></td>
                    <td><generic-skeleton /></td>
                    <td><generic-skeleton /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      } @else if (view() === null) {
        <generic-empty-state
          title="No pudimos traer el ranking"
          description="Probá de nuevo en unos minutos."
        >
          <generic-button action variant="secondary" size="sm" (click)="retry()">
            Reintentar
          </generic-button>
        </generic-empty-state>
      } @else {
        @if (me(); as m) {
          <generic-callout
            [tone]="m.standing === 'risk' ? 'danger' : m.standing === 'promo' ? 'success' : 'info'"
            [title]="meTitle()"
          >
            <div class="me-card">
              <span class="me-pos">
                {{ m.position }}
                <small>/ {{ total() }}</small>
              </span>
              <span>
                Percentil P{{ m.percentile }} · {{ m.xp }} XP · Nivel {{ m.level ?? '—' }}
              </span>
              <generic-button variant="ghost" size="sm" (click)="goToMe()">
                Ir a mi posición
              </generic-button>
            </div>
          </generic-callout>
        }

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="center">#</th>
                <th>{{ staff() ? 'Alumno' : 'Estudiante' }}</th>
                <th class="num">
                  <generic-tooltip #pctlTip [text]="percentileHelp" position="bottom">
                    <span
                      tabindex="0"
                      [attr.aria-describedby]="pctlTip.visible() ? pctlTip.tooltipId : null"
                    >
                      Percentil
                    </span>
                  </generic-tooltip>
                </th>
                <th class="num">Nivel</th>
                <th class="num">XP</th>
                <th class="center">Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (row of pageRows(); track $index) {
                @if (row.zone) {
                  <tr class="zone" [class]="row.line.standing">
                    <td colspan="6">{{ row.zone }}</td>
                  </tr>
                }
                <tr [class.me]="row.line.isMe">
                  <td class="center num">{{ row.line.position }}</td>
                  <td>
                    <span class="who">
                      <app-avatar-sprite label="" [config]="row.line.avatar" [height]="32" />
                      <span class="who-text">
                        <span>{{ row.line.label }}</span>
                        @if (row.line.tiebreakKey; as key) {
                          <span class="tiebreak">{{ key | t }}</span>
                        }
                      </span>
                    </span>
                  </td>
                  <td class="num">P{{ row.line.percentile }}</td>
                  <td class="num">{{ row.line.level ?? '—' }}</td>
                  <td class="num">{{ row.line.xp }}</td>
                  <td class="center">
                    @if (row.line.standing === 'promo') {
                      <generic-badge tone="success" size="sm">Candidato</generic-badge>
                    } @else if (row.line.standing === 'risk') {
                      <generic-badge tone="danger" size="sm">Riesgo</generic-badge>
                    } @else {
                      <span class="muted">Regular</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <generic-pagination
          [(page)]="page"
          [total]="lines().length"
          [pageSize]="pageSize"
          [pageSizeOptions]="[]"
          noun="posiciones"
        />

        <p class="foot">
          Percentil: P92 significa que tu XP supera al 92% del curso. Candidatos a promoción: P90,
          sin vidas perdidas y con el 100% de los obligatorios aprobados.
        </p>
        <p class="foot">{{ 'ranking.tiebreak.legend' | t }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      color: var(--tpi-text);
    }
    .ranking-page {
      display: grid;
      gap: 1.25rem;
    }
    .page-head p {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
    }
    .me-card {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
    .me-pos {
      font-size: 1.75rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .me-pos small {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-surface);
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.625rem 0.75rem;
      text-align: left;
      border-bottom: 1px solid var(--tpi-border);
    }
    th {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }
    .center {
      text-align: center;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    th.center,
    td.center {
      text-align: center;
    }
    .who {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
    .who-text {
      display: grid;
      gap: 0.125rem;
    }
    .tiebreak {
      font-size: 0.75rem;
      font-weight: 400;
      color: var(--tpi-text-secondary);
    }
    .muted {
      color: var(--tpi-text-secondary);
    }
    tr.me td {
      background: color-mix(in srgb, var(--tpi-primary) 12%, var(--tpi-surface));
      font-weight: 700;
    }
    tr.zone td {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tpi-text-secondary);
      background: var(--tpi-bg);
    }
    tr.zone.promo td {
      color: var(--tpi-success);
    }
    tr.zone.risk td {
      color: var(--tpi-danger);
    }
    .foot {
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .sk-pos {
      width: 3.5rem;
    }
    .sk-num {
      width: 5.5rem;
    }
    .sk-state {
      width: 7rem;
    }
    .sk-who {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .sk-name {
      flex: 1;
      min-width: 6rem;
    }
    .course-pick ul {
      display: grid;
      gap: 0.5rem;
      margin: 0.75rem 0 0;
      padding: 0;
      list-style: none;
    }
    .course-link {
      display: block;
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      background: var(--tpi-surface);
      color: var(--tpi-text);
      font-weight: 600;
      text-decoration: none;
    }
    .course-link:hover,
    .course-link:focus-visible {
      border-color: var(--tpi-primary);
    }
  `,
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
