import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericProgress } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  catalogManageEligibility,
  formatCohortPeriod,
} from '../../data-access/catalog-manage-eligibility';
import {
  CohortCatalogSummaryState,
  lastUpdatedLabel,
} from '../../data-access/catalog-summary.models';
import { cohortTimeline } from '../../data-access/cohort-timeline';

interface CourseProgress {
  readonly percent: number;
  readonly text: string;
}

/**
 * Presentational card of the professor's "Vitrinas" screen: one cohort with
 * its status, period and role, offers summary, course progress and the call
 * to action that leads to its catalog (read-only cohorts view it, they do not
 * manage it). The `list` view lays the same content
 * out as a compact row. Framed with the kit's `tpi-card tpi-studs` classes.
 */
@Component({
  selector: 'app-vitrina-card',
  standalone: true,
  imports: [RouterLink, GenericBadge, GenericButton, GenericProgress, TPipe],
  template: `
    <article
      class="vit-card tpi-card tpi-studs"
      [class.is-list]="view() === 'list'"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="vit-head">
        <h2 class="vit-name" [id]="titleId()">
          <a [routerLink]="['/marketplace/manage', cohort().id]">{{ displayName() }}</a>
        </h2>
        <div class="vit-tags">
          <generic-badge
            size="sm"
            [tone]="cohort().status === 'ACTIVE' ? 'success' : 'neutral'"
            [appearance]="cohort().status === 'ACTIVE' ? 'soft' : 'outline'"
          >
            {{ statusLabel() }}
          </generic-badge>
          @if (!canManage()) {
            <generic-badge size="sm" tone="neutral" appearance="outline">
              <span class="vit-lock">
                <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect width="18" height="11" x="3" y="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                {{ 'marketplace.misc.vitrina.readOnly' | t }}
              </span>
            </generic-badge>
          }
        </div>
      </div>

      <p class="vit-period">
        <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
        </svg>
        <span>{{ period() }}</span>
        <span class="vit-role">{{ roleLabel() }}</span>
      </p>

      @if (summary() !== undefined) {
        <div class="vit-stock">
          <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          @if (summary(); as figures) {
            @if (hasOffers()) {
              <span>
                <b>{{ figures.activeOffers }}</b>
                {{
                  (figures.activeOffers === 1
                    ? 'marketplace.misc.vitrina.activeOfferOne'
                    : 'marketplace.misc.vitrina.activeOfferMany'
                  ) | t
                }}
                @if (figures.inactiveOffers > 0) {
                  ·
                  <b>{{ figures.inactiveOffers }}</b>
                  {{
                    (figures.inactiveOffers === 1
                      ? 'marketplace.misc.vitrina.pausedOne'
                      : 'marketplace.misc.vitrina.pausedMany'
                    ) | t
                  }}
                }
              </span>
            } @else {
              <span>{{ 'marketplace.misc.vitrina.noOffers' | t }}</span>
            }
            @if (updatedLabel(); as updated) {
              <span class="vit-muted vit-updated">{{ updated }}</span>
            }
          } @else {
            <span aria-hidden="true">—</span>
            <span class="visually-hidden">
              {{ 'marketplace.misc.vitrina.summaryUnavailable' | t }}
            </span>
          }
        </div>
      }

      @if (progress(); as p) {
        <div
          class="vit-progress"
          role="group"
          [attr.aria-label]="'marketplace.misc.vitrina.progressAria' | t"
        >
          <generic-progress
            size="lg"
            tone="gold"
            [value]="p.percent"
            [max]="100"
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
            {{
              (isEmpty() ? 'marketplace.misc.vitrina.build' : 'marketplace.misc.vitrina.manage') | t
            }}
            <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </generic-button>
        } @else {
          <generic-button
            size="sm"
            variant="ghost"
            [routerLink]="['/marketplace/manage', cohort().id]"
          >
            <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            {{ 'marketplace.misc.vitrina.view' | t }}
          </generic-button>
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
    }

    .vit-icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .vit-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.75rem;
    }

    .vit-tags {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.375rem;
      flex: none;
    }

    .vit-lock {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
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

    .vit-period {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin: 0;
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .vit-role {
      margin-left: auto;
      font-weight: 600;
    }

    .vit-stock {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: start;
      gap: 0.125rem 0.5rem;
      padding: 0.75rem 0;
      border-block: 1px solid var(--border-subtle);
      font-size: var(--fs-ui);
    }

    .vit-stock .vit-icon {
      margin-top: 0.15rem;
      color: var(--text-muted);
    }

    .vit-stock b {
      color: var(--text-primary);
    }

    .vit-updated {
      grid-column: 2;
    }

    .vit-muted {
      font-size: var(--fs-small);
      color: var(--text-muted);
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

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (min-width: 821px) {
      .vit-card.is-list {
        display: grid;
        /* Fixed CTA track: an auto one changes width per label and misaligns the columns across rows. */
        grid-template-columns: minmax(0, 1.3fr) minmax(17rem, 1.4fr) minmax(10rem, 0.9fr) 11.5rem;
        grid-template-areas: 'head stock prog cta' 'period stock prog cta';
        align-items: center;
        column-gap: 1.75rem;
        row-gap: 0.25rem;
        padding: 0.875rem 1.25rem;
      }

      .is-list .vit-head {
        grid-area: head;
        justify-content: flex-start;
        flex-wrap: wrap;
      }

      .is-list .vit-tags {
        justify-content: flex-start;
      }

      .is-list .vit-period {
        grid-area: period;
      }

      .is-list .vit-role {
        margin-left: 0.75rem;
      }

      .is-list .vit-stock {
        grid-area: stock;
        padding: 0;
        border: 0;
      }

      .is-list .vit-progress {
        grid-area: prog;
      }

      .is-list .vit-cta {
        grid-area: cta;
        justify-self: end;
        margin: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VitrinaCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly cohort = input.required<CourseCohortItem>();

  /** Catalog figures: hidden while `undefined` (loading), a dash when `null` (unavailable). */
  readonly summary = input<CohortCatalogSummaryState>(undefined);

  readonly view = input<'cards' | 'list'>('cards');

  readonly titleId = computed(() => `vitrina-title-${this.cohort().id}`);
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));
  readonly statusLabel = computed(() => {
    this.i18n.lang();
    const status = this.cohort().status;
    return this.i18n.t(
      `marketplace.misc.vitrina.status.${status in { ACTIVE: 1, DRAFT: 1, ARCHIVED: 1 } ? status : 'DRAFT'}`,
    );
  });
  readonly roleLabel = computed(() => {
    this.i18n.lang();
    const key = `marketplace.misc.vitrina.role.${this.cohort().professorRole}`;
    return this.i18n.has(key) ? this.i18n.t(key) : '';
  });
  readonly period = computed(() =>
    formatCohortPeriod(this.cohort().startDate, this.cohort().endDate).replace(' — ', ' – '),
  );

  readonly hasOffers = computed(() => {
    const figures = this.summary();
    return !!figures && figures.activeOffers + figures.inactiveOffers > 0;
  });

  /** Known to be empty: the summary arrived and holds no offers. */
  readonly isEmpty = computed(() => !!this.summary() && !this.hasOffers());

  readonly updatedLabel = computed(() => {
    this.i18n.lang();
    return lastUpdatedLabel(this.i18n, this.summary()?.lastUpdatedAt ?? null);
  });

  readonly canManage = computed(() => catalogManageEligibility(this.cohort()).canManage);

  /**
   * How far the course has run. Status leads over the dates: a draft has not
   * started and an archived cohort is over, even if its dates say otherwise.
   */
  readonly progress = computed<CourseProgress | null>(() => {
    this.i18n.lang();
    const { status, startDate, endDate } = this.cohort();
    const finished: CourseProgress = {
      percent: 100,
      text: this.i18n.t('marketplace.misc.vitrina.courseFinished'),
    };
    if (status === 'ARCHIVED') {
      return finished;
    }
    const timeline = cohortTimeline(this.i18n, startDate, endDate);
    if (!timeline) {
      return null;
    }
    if (status === 'DRAFT' || timeline.phase === 'upcoming') {
      // cohortTimeline already validated the yyyy-mm-dd prefix; a datetime may follow it.
      const [year, month, day] = startDate.slice(0, 10).split('-');
      return {
        percent: 0,
        text: this.i18n.t('marketplace.misc.vitrina.startsOn', { date: `${day}/${month}/${year}` }),
      };
    }
    return timeline.phase === 'finished'
      ? finished
      : { percent: timeline.percent, text: timeline.label };
  });
}
