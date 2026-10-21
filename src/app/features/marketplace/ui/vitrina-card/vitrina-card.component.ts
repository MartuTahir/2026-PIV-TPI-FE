import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericIcon,
  GenericProgress,
  GenericTooltip,
} from '@2026-p4-fe/ui';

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
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericIcon,
    GenericProgress,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <article
      class="vit-card tpi-card tpi-studs"
      [class.is-list]="view() === 'list'"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="vit-head">
        <h2 class="vit-name" [id]="titleId()">
          <!-- The name is clamped to two lines; the tooltip gives the rest only when it is cut. -->
          <generic-tooltip [text]="displayName()" [disabled]="!isClamped()">
            <a #titleLink [routerLink]="['/marketplace/manage', cohort().id]">
              {{ displayName() }}
            </a>
          </generic-tooltip>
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
                <generic-icon name="lock" [size]="14" />
                {{ 'marketplace.misc.vitrina.readOnly' | t }}
              </span>
            </generic-badge>
          }
        </div>
      </div>

      <!-- Always rendered, empty while the summary loads, so the blocks below never move. -->
      <div class="vit-stock">
        @if (summary() !== undefined) {
          <generic-icon class="vit-stock-icon" name="bag" [size]="16" />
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
            <span class="tpi-sr-only">
              {{ 'marketplace.misc.vitrina.summaryUnavailable' | t }}
            </span>
          }
        }
      </div>

      <p class="vit-period">
        <generic-icon name="calendar" [size]="16" />
        <span>{{ period() }}</span>
        <span class="vit-role">{{ roleLabel() }}</span>
      </p>

      @if (progress(); as p) {
        <div
          class="vit-progress"
          role="group"
          [attr.aria-label]="'marketplace.misc.vitrina.progressAria' | t"
        >
          <!-- ui-review: named by the labelled group; the kit label would add visible text the card design hides -->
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
          <a
            genericButton
            size="sm"
            [variant]="isEmpty() ? 'primary' : 'secondary'"
            [routerLink]="['/marketplace/manage', cohort().id]"
          >
            {{
              (isEmpty() ? 'marketplace.misc.vitrina.build' : 'marketplace.misc.vitrina.manage') | t
            }}
            <!-- ui-kit#103: no arrow-right icon -->
            <svg class="vit-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </a>
        } @else {
          <a
            genericButton
            size="sm"
            variant="ghost"
            [routerLink]="['/marketplace/manage', cohort().id]"
          >
            <generic-icon name="eye" [size]="16" />
            {{ 'marketplace.misc.vitrina.view' | t }}
          </a>
        }
      </div>
    </article>
  `,
  styleUrl: './vitrina-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VitrinaCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly cohort = input.required<CourseCohortItem>();

  /** Catalog figures: hidden while `undefined` (loading), a dash when `null` (unavailable). */
  readonly summary = input<CohortCatalogSummaryState>(undefined);

  readonly view = input<'cards' | 'list'>('cards');

  private readonly titleLink = viewChild.required<ElementRef<HTMLElement>>('titleLink');

  /** Whether the two-line clamp cuts the name, measured after every resize of the title. */
  readonly isClamped = signal(false);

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

  constructor() {
    effect(onCleanup => {
      const link = this.titleLink().nativeElement;
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      // Heights are rounded on their own, so at a fractional zoom an exact fit can read 1px over.
      const observer = new ResizeObserver(() =>
        this.isClamped.set(link.scrollHeight - link.clientHeight > 1),
      );
      observer.observe(link);
      onCleanup(() => observer.disconnect());
    });
  }
}
