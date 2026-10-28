import type { Zone } from '../../../ranking/data-access/ranking.models';
import { RankingOwnCharacterComponent } from '../../../ranking/ui/ranking-own-character/ranking-own-character.component';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  GenericBadge,
  GenericButton,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericAvatar,
  type GenericTableColumn,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { RankingDataPort } from '../../../ranking/data-access/ranking-data.port';
import { RANKING_PROVIDERS } from '../../../ranking/ranking.providers';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import { rankingRoadmapSelection } from '../../data-access/course-roadmaps/roadmap-selection';
import { AuthService } from '../../../../core/auth/auth.service';
import { isCandidatePromotion, inRiskRegularity } from '../../../ranking/domain/ranking.rules';
import { menuRankingRows } from './menu-ranking';

@Component({
  selector: 'app-menu-ranking',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    GenericAvatar,
    RankingOwnCharacterComponent,
  ],
  providers: RANKING_PROVIDERS,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!courseId()) {
      <p>{{ 'worldMenu.noCourse' | t }}</p>
    } @else if (roadmaps.isLoading() || ranking.isLoading()) {
      <generic-spinner [label]="'worldMenu.loading' | t" />
    } @else if (roadmaps.error() || ranking.error()) {
      <p role="status">{{ 'worldMenu.loadError' | t }}</p>
      <generic-button variant="secondary" size="sm" (click)="roadmaps.reload(); ranking.reload()">
        {{ 'worldMenu.retry' | t }}
      </generic-button>
    } @else {
      <div class="world-menu-ranking-columns">
        <ol
          class="world-menu-ranking world-menu-podium"
          [attr.aria-label]="'worldMenu.ranking' | t"
        >
          @for (row of podium(); track row.position) {
            <li
              [class.world-menu-own]="row.own"
              [class.world-menu-podium-step]="row.position <= 3"
              [attr.data-position]="row.position <= 3 ? row.position : null"
              [attr.value]="row.position"
              [attr.aria-current]="row.own ? 'true' : null"
            >
              <span class="world-menu-podium-character">
                @if (row.own) {
                  <app-ranking-own-character [height]="216">
                    <generic-avatar size="lg" [name]="row.label" />
                  </app-ranking-own-character>
                } @else {
                  <generic-avatar size="lg" [name]="row.label" />
                }
              </span>
              <span class="world-menu-position">{{ row.position }}</span>
              <span class="world-menu-rank-name">
                {{ row.label }}
                @if (row.own) {
                  <generic-badge size="sm" tone="secondary">
                    {{ 'worldMenu.you' | t }}
                  </generic-badge>
                }
              </span>
              <strong>
                {{ row.points ?? '—' }}
                <span>{{ (scoreOrder() ? 'worldMenu.points' : 'worldMenu.xp') | t }}</span>
              </strong>
            </li>
          } @empty {
            <li>{{ 'worldMenu.noRanking' | t }}</li>
          }
        </ol>
        <generic-table
          class="world-menu-top-ten"
          [columns]="columns()"
          [rows]="tableRows()"
          [searchable]="false"
          [pageSize]="11"
          stickyHeader
          maxHeight="100cqh"
          rowKey="position"
          [selectedRowKey]="ownKey()"
          [caption]="'worldMenu.ranking' | t"
        >
          <ng-template genericTableCell="label" let-row>
            <span class="world-menu-student-cell">
              <span>{{ row.label }}</span>
              @if (row.own) {
                <generic-badge size="sm" tone="secondary">{{ 'worldMenu.you' | t }}</generic-badge>
              }
              @if (row.tiebreak) {
                <generic-badge size="sm" tone="neutral">
                  <span class="world-menu-rank-tag">{{ row.tiebreak }}</span>
                </generic-badge>
              }
            </span>
          </ng-template>
        </generic-table>
      </div>
    }
  `,
})
/** Uses the existing role-filtered gateway; the menu never fetches extra student identities. */
export class MenuRankingComponent {
  readonly courseId = input('');
  readonly roadmapId = input('');
  readonly groupId = input<string | null>(null);
  private readonly data = inject(RankingDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  protected readonly roadmaps = inject(CourseRoadmapsService).listResource(() => this.courseId());
  private readonly rankingRoadmap = computed(() => {
    const choices = (this.roadmaps.value() ?? []).filter(
      r => r.visibleToAll === false && r.progressScope === 'ROADMAP',
    );
    return rankingRoadmapSelection(choices, this.auth.roles() === 'student', this.roadmapId());
  });
  // Match /ranking/:courseId without a group query: include the whole course, not the map group.
  protected readonly ranking = rxResource({
    params: () =>
      this.courseId() && this.roadmaps.hasValue()
        ? { course: this.courseId(), roadmap: this.rankingRoadmap(), group: null }
        : undefined,
    stream: ({ params }) =>
      params.roadmap
        ? this.data.getRoadmapRanking(params.roadmap, params.group)
        : this.data.getRanking(params.course, params.group),
  });
  protected readonly rows = computed(() =>
    this.ranking.hasValue()
      ? menuRankingRows(this.ranking.value(), this.courseId(), this.i18n.lang())
      : [],
  );
  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'position', header: '#', width: '4%' },
    {
      key: 'label',
      header: this.i18n.t('ranking.page.col.student'),
      width: this.scoreOrder() ? '30%' : '38%',
    },
    { key: 'level', header: this.i18n.t('ranking.page.col.level'), width: '8%' },
    { key: 'xp', header: this.i18n.t('ranking.page.col.xp'), width: '8%' },
    ...(this.scoreOrder()
      ? [{ key: 'score', header: this.i18n.t('ranking.page.col.score'), width: '8%' }]
      : []),
    { key: 'badges', header: this.i18n.t('ranking.page.col.badges'), width: '12%' },
    { key: 'percentile', header: this.i18n.t('ranking.page.col.percentile'), width: '14%' },
    { key: 'state', header: this.i18n.t('ranking.page.col.state'), width: '16%' },
  ]);
  protected readonly ownKey = computed(
    () =>
      this.rows()
        .find(row => row.own)
        ?.position.toString() ?? null,
  );
  protected readonly tableRows = computed(() => {
    if (!this.ranking.hasValue()) return [];
    const view = this.ranking.value();
    const source =
      view.role === 'TEACHER'
        ? view.rows
        : [...(view.list ?? []), ...view.top3, ...(view.me ? [view.me] : [])];
    return this.rows().map(row => {
      const raw =
        view.role === 'STUDENT' && row.sourceIndex !== undefined
          ? view.list[row.sourceIndex]
          : source.find(candidate => candidate.position === row.position);
      const total = view.totalEnrolled;
      const decile = Math.max(1, Math.floor(total / 10));
      const zone: Zone =
        total < 10
          ? 'none'
          : row.position <= decile
            ? 'p90'
            : row.position >= total - decile + 1
              ? 'p10'
              : 'none';
      const normalized = raw ? { ...raw, zone } : null;
      const state =
        normalized && total >= 10
          ? isCandidatePromotion(normalized)
            ? 'promo'
            : inRiskRegularity(normalized)
              ? 'risk'
              : 'regular'
          : null;
      return {
        position: row.position.toString(),
        // Keep identity searchable while rendering metadata as separate compact tags.
        label: row.label,
        own: row.own,
        tiebreak: raw?.tiebreak ? this.i18n.t('ranking.tiebreak.' + raw.tiebreak) : '',
        level: raw?.nodeLevel ?? '—',
        xp: raw?.xpTotal ?? '—',
        score: raw?.avgScore ?? '—',
        badges: raw?.badges ?? '—',
        percentile: total > 0 ? Math.round(((total - row.position + 1) * 100) / total) : '—',
        state: state ? this.i18n.t('ranking.page.state.' + state) : '—',
      };
    });
  });
  protected readonly podium = computed(() => this.rows().filter(row => row.position <= 3));
  protected readonly scoreOrder = computed(
    () => this.ranking.hasValue() && this.ranking.value().rankingOrder === 'SCORE',
  );
}
