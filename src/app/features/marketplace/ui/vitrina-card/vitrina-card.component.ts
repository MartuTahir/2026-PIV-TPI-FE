import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  CATALOG_MANAGE_BLOCK_LABELS,
  catalogManageEligibility,
  formatCohortPeriod,
} from '../../data-access/catalog-manage-eligibility';
import {
  CohortCatalogSummaryState,
  activeOffersLabel,
  inactiveOffersLabel,
  lastUpdatedLabel,
} from '../../data-access/catalog-summary.models';
import { cohortTimeline } from '../../data-access/cohort-timeline';

const STATUS_LABELS = { ACTIVE: 'Activa', DRAFT: 'Borrador', ARCHIVED: 'Archivada' } as const;

interface CourseProgress {
  readonly percent: number;
  readonly text: string;
  readonly tone: 'primary' | 'success';
}

/**
 * Presentational card of the professor's "Vitrinas" screen: one cohort with
 * its status, period, offers summary, course progress and the call to action
 * that leads to its catalog. The `list` view lays the same content out as a
 * compact row.
 */
@Component({
  selector: 'app-vitrina-card',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButton, GenericIcon, GenericProgress],
  template: `
    <article
      class="vit-card"
      [class.is-list]="view() === 'list'"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="vit-head">
        <h2 class="vit-name" [id]="titleId()">
          @if (canManage()) {
            <a [routerLink]="['/marketplace/manage', cohort().id]">{{ displayName() }}</a>
          } @else {
            {{ displayName() }}
          }
        </h2>
        <generic-badge
          size="sm"
          [tone]="cohort().status === 'ACTIVE' ? 'success' : 'neutral'"
          [appearance]="cohort().status === 'ACTIVE' ? 'soft' : 'outline'"
        >
          {{ statusLabel() }}
        </generic-badge>
      </div>

      <p class="vit-period">
        <generic-icon name="clock" [size]="14" />
        <span>{{ period() }}</span>
      </p>

      @if (summary() !== undefined) {
        <div class="vit-stock">
          <generic-icon name="chest" [size]="14" />
          @if (summary()) {
            @if (hasOffers()) {
              <span>
                <b>{{ activeLabel() }}</b>
                @if (inactiveLabel(); as inactive) {
                  · {{ inactive }}
                }
              </span>
            } @else {
              <span>Todavía no publicaste ofertas</span>
            }
            @if (updatedLabel(); as updated) {
              <span class="vit-muted">{{ updated }}</span>
            }
          } @else {
            <span aria-label="Resumen no disponible">—</span>
          }
        </div>
      }

      @if (progress(); as p) {
        <div class="vit-progress">
          <generic-progress
            size="sm"
            label="Avance de la cursada"
            [value]="p.percent"
            [max]="100"
            [tone]="p.tone"
            [showPercent]="true"
          />
          <span class="vit-muted vit-progress-text">{{ p.text }}</span>
        </div>
      }

      <div class="vit-cta">
        @if (canManage()) {
          <generic-button
            size="sm"
            [variant]="isEmpty() ? 'primary' : 'secondary'"
            [routerLink]="['/marketplace/manage', cohort().id]"
          >
            {{ isEmpty() ? 'Armar vitrina' : 'Gestionar vitrina' }}
            <span aria-hidden="true">→</span>
          </generic-button>
        } @else {
          <span class="vit-muted">{{ blockLabel() }}</span>
        }
      </div>
    </article>
  `,
  styles: `
    :host {
      display: block;
    }

    .vit-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
      padding: 1.25rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
    }

    .vit-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.75rem;
    }

    .vit-name {
      margin: 0;
      font-size: var(--fs-h3);
      font-weight: 700;
      line-height: 1.3;
      text-wrap: balance;
    }

    .vit-name a {
      color: inherit;
      text-decoration: none;
    }

    .vit-name a:hover {
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }

    .vit-period,
    .vit-stock {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.5rem;
      margin: 0;
    }

    .vit-period {
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .vit-stock {
      padding: 0.75rem 0;
      border-block: 1px solid var(--border-subtle);
      font-size: var(--fs-ui);
    }

    .vit-stock b {
      color: var(--text-primary);
    }

    .vit-muted {
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .vit-stock .vit-muted {
      flex-basis: 100%;
    }

    .vit-progress {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .vit-cta {
      display: flex;
      justify-content: flex-end;
      margin-top: auto;
    }

    @media (min-width: 821px) {
      .vit-card.is-list {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 15rem 11rem 11rem;
        grid-template-areas: 'head stock prog cta' 'period stock prog cta';
        align-items: center;
        column-gap: 1.75rem;
        row-gap: 0.125rem;
        padding: 0.875rem 1.25rem;
      }

      .is-list .vit-head {
        grid-area: head;
        justify-content: flex-start;
      }

      .is-list .vit-period {
        grid-area: period;
      }

      .is-list .vit-stock {
        grid-area: stock;
        padding: 0;
        border: 0;
      }

      .is-list .vit-stock .vit-muted {
        flex-basis: auto;
      }

      .is-list .vit-progress {
        grid-area: prog;
      }

      .is-list .vit-cta {
        grid-area: cta;
        margin: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VitrinaCardComponent {
  readonly cohort = input.required<CourseCohortItem>();

  /** Catalog figures: hidden while `undefined` (loading), a dash when `null` (unavailable). */
  readonly summary = input<CohortCatalogSummaryState>(undefined);

  readonly view = input<'cards' | 'list'>('cards');

  readonly titleId = computed(() => `vitrina-title-${this.cohort().id}`);
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));
  readonly statusLabel = computed(() => STATUS_LABELS[this.cohort().status] ?? STATUS_LABELS.DRAFT);
  readonly period = computed(() =>
    formatCohortPeriod(this.cohort().startDate, this.cohort().endDate),
  );

  readonly hasOffers = computed(() => {
    const figures = this.summary();
    return !!figures && figures.activeOffers + figures.inactiveOffers > 0;
  });

  /** Known to be empty: the summary arrived and holds no offers. */
  readonly isEmpty = computed(() => !!this.summary() && !this.hasOffers());

  readonly activeLabel = computed(() => activeOffersLabel(this.summary()?.activeOffers ?? 0));
  readonly inactiveLabel = computed(() => inactiveOffersLabel(this.summary()?.inactiveOffers ?? 0));
  readonly updatedLabel = computed(() => lastUpdatedLabel(this.summary()?.lastUpdatedAt ?? null));

  private readonly eligibility = computed(() => catalogManageEligibility(this.cohort()));
  readonly canManage = computed(() => this.eligibility().canManage);
  readonly blockLabel = computed(() => {
    const eligibility = this.eligibility();
    return eligibility.canManage ? '' : CATALOG_MANAGE_BLOCK_LABELS[eligibility.reason];
  });

  /**
   * How far the course has run. Status leads over the dates: a draft has not
   * started and an archived cohort is over, even if its dates say otherwise.
   */
  readonly progress = computed<CourseProgress | null>(() => {
    const { status, startDate, endDate } = this.cohort();
    const finished: CourseProgress = { percent: 100, text: 'Cursada terminada', tone: 'success' };
    if (status === 'ARCHIVED') {
      return finished;
    }
    const timeline = cohortTimeline(startDate, endDate);
    if (!timeline) {
      return null;
    }
    if (status === 'DRAFT' || timeline.phase === 'upcoming') {
      const [year, month, day] = startDate.split('-');
      return { percent: 0, text: `Arranca el ${day}/${month}/${year}`, tone: 'primary' };
    }
    return timeline.phase === 'finished'
      ? finished
      : { percent: timeline.percent, text: timeline.label, tone: 'primary' };
  });
}
