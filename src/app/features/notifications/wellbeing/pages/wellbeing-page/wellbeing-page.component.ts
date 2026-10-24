import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { DEFAULT_PET } from '../../../../challenges/theoretical-challenges/data-access/student-pet';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';

import type { WellbeingComponent } from '../../data-access/wellbeing.models';
import { WELLBEING_NO_DATA_REASON } from '../../data-access/wellbeing.models';
import { WellbeingPetService } from '../../data-access/wellbeing-pet.service';
import { WellbeingService } from '../../data-access/wellbeing.service';
import { componentIsWeak, feedbackView, localeOf } from '../../data-access/wellbeing.view';
import { WellbeingFeedbackCardComponent } from '../../ui/wellbeing-feedback-card/wellbeing-feedback-card.component';
import { WellbeingHeroComponent } from '../../ui/wellbeing-hero/wellbeing-hero.component';
import { WellbeingInfoDrawerComponent } from '../../ui/wellbeing-info-drawer/wellbeing-info-drawer.component';
import { WellbeingPillarCardComponent } from '../../ui/wellbeing-pillar-card/wellbeing-pillar-card.component';
import { WellbeingRadarComponent } from '../../ui/wellbeing-radar/wellbeing-radar.component';
import { WellbeingTrendComponent } from '../../ui/wellbeing-trend/wellbeing-trend.component';

function httpStatus(error: unknown): number | null {
  if (error instanceof HttpErrorResponse) {
    return error.status;
  }
  if (error instanceof ApiError) {
    return error.problem.status;
  }
  return null;
}

/** Student wellbeing dashboard: score, pillars, history and recommendations. */
@Component({
  selector: 'app-wellbeing-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericText,
    GenericTitle,
    TPipe,
    WellbeingFeedbackCardComponent,
    WellbeingHeroComponent,
    WellbeingInfoDrawerComponent,
    WellbeingPillarCardComponent,
    WellbeingRadarComponent,
    WellbeingTrendComponent,
  ],
  template: `
    <section class="wellbeing-page">
      <header class="page-head">
        <div class="page-titles">
          <p class="eyebrow">{{ 'wellbeing.eyebrow' | t }}</p>
          <generic-title [level]="1">{{ 'wellbeing.title' | t }}</generic-title>
          <generic-text [muted]="true">{{ 'wellbeing.subtitle' | t }}</generic-text>
        </div>

        <div class="head-actions">
          <generic-button
            variant="ghost"
            size="lg"
            type="button"
            iconOnly
            [ariaLabel]="'wellbeing.info.open' | t"
            [ariaExpanded]="infoOpen()"
            (click)="infoOpen.set(true)"
          >
            <span class="info-trigger" aria-hidden="true">!</span>
          </generic-button>
          <generic-button
            variant="ghost"
            size="lg"
            type="button"
            [disabled]="isRefreshing()"
            (click)="refresh()"
          >
            {{ (isRefreshing() ? 'wellbeing.refreshing' : 'wellbeing.refresh') | t }}
          </generic-button>
        </div>
      </header>

      @if (initialLoading()) {
        <div class="loading" aria-busy="true">
          <p class="visually-hidden" role="status">{{ 'wellbeing.screen.loading' | t }}</p>
          <div class="skeleton-grid" aria-hidden="true">
            <generic-skeleton variant="card" />
            <div class="skeleton-row">
              <generic-skeleton variant="card" />
              <generic-skeleton variant="card" />
            </div>
            <div class="skeleton-pillars">
              <generic-skeleton variant="card" />
              <generic-skeleton variant="card" />
              <generic-skeleton variant="card" />
              <generic-skeleton variant="card" />
            </div>
            <div class="skeleton-row">
              <generic-skeleton variant="card" />
              <generic-skeleton variant="card" />
            </div>
          </div>
        </div>
      } @else if (failure() === 'forbidden') {
        <generic-empty-state
          [title]="'wellbeing.screen.forbidden.title' | t"
          [description]="'wellbeing.screen.forbidden.description' | t"
        >
          <generic-icon icon name="lock" [size]="30" />
          <a action genericButton variant="primary" size="lg" routerLink="/courses">
            {{ 'wellbeing.screen.forbidden.back' | t }}
          </a>
        </generic-empty-state>
      } @else if (failure() === 'error') {
        <generic-callout tone="danger" [title]="'wellbeing.screen.error.title' | t">
          <p>{{ 'wellbeing.screen.error.description' | t }}</p>
          <generic-button variant="primary" size="lg" type="button" (click)="refresh()">
            {{ 'wellbeing.screen.error.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (noData()) {
        <generic-empty-state
          [title]="'wellbeing.screen.noData.title' | t"
          [description]="'wellbeing.screen.noData.description' | t"
        />
      } @else if (data(); as wellbeing) {
        <div class="dashboard">
          <app-wellbeing-hero [data]="wellbeing" [pet]="pet()" />

          <div class="dashboard__row">
            <app-wellbeing-trend [evolution]="wellbeing.evolution" />
            <app-wellbeing-radar
              [components]="wellbeing.components"
              [balance]="wellbeing.pillarBalance"
            />
          </div>

          <section class="pillars" aria-labelledby="pillars-title">
            <header class="section-head">
              <div class="section-titles">
                <p class="eyebrow">{{ 'wellbeing.pillars.title' | t }}</p>
                <generic-title [level]="2" id="pillars-title">
                  {{ 'wellbeing.pillars.heading' | t }}
                </generic-title>
              </div>
              <p class="section-caption">{{ 'wellbeing.pillars.caption' | t }}</p>
            </header>

            <ul class="pillars__list">
              @for (component of wellbeing.components; track component.key) {
                <li>
                  <app-wellbeing-pillar-card
                    [component]="component"
                    [weak]="isWeak(component, wellbeing.weakest)"
                  />
                </li>
              }
            </ul>
          </section>

          <div class="dashboard__feedback" aria-live="polite">
            <app-wellbeing-feedback-card
              titleKey="wellbeing.feedback.good"
              emptyKey="wellbeing.feedback.emptyGood"
              tone="good"
              [items]="strengths()"
            />
            <app-wellbeing-feedback-card
              titleKey="wellbeing.feedback.improve"
              emptyKey="wellbeing.feedback.emptyImprove"
              tone="improve"
              [items]="improvements()"
            />
          </div>
        </div>
      }
    </section>

    <app-wellbeing-info-drawer [(open)]="infoOpen" />
  `,
  styles: `
    :host {
      display: block;
    }

    .wellbeing-page {
      display: grid;
      gap: 1.25rem;
      max-width: 90rem;
      margin: 0 auto;
    }

    .page-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      flex-wrap: wrap;
    }

    .page-titles {
      display: grid;
      gap: 0.3rem;
      min-width: 0;
    }

    .eyebrow {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .head-actions {
      display: flex;
      align-items: stretch;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .info-trigger {
      display: block;
      font-family: var(--font-display);
      font-size: var(--fs-h3);
      font-weight: 800;
      line-height: 1;
    }

    .dashboard {
      display: grid;
      gap: 1.25rem;
    }

    .dashboard__row {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(18rem, 1fr);
      gap: 1.25rem;
      align-items: stretch;
    }

    .pillars {
      display: grid;
      gap: 0.85rem;
    }

    .section-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .section-titles {
      display: grid;
      gap: 0.2rem;
    }

    .section-caption {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
      max-width: 28rem;
      text-align: right;
    }

    .pillars__list {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .dashboard__feedback {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }

    .loading {
      display: grid;
      gap: 1rem;
    }

    .skeleton-grid {
      display: grid;
      gap: 1rem;
    }

    .skeleton-row,
    .skeleton-pillars {
      display: grid;
      gap: 1rem;
    }

    .skeleton-row {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    }

    .skeleton-pillars {
      grid-template-columns: repeat(4, minmax(0, 1fr));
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

    @media (width <= 70rem) {
      .dashboard__row {
        grid-template-columns: minmax(0, 1fr);
      }

      .pillars__list,
      .skeleton-pillars {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (width <= 52rem) {
      .page-head {
        align-items: stretch;
        flex-direction: column;
      }

      .head-actions {
        flex-direction: column;
      }

      .dashboard__feedback,
      .skeleton-row {
        grid-template-columns: minmax(0, 1fr);
      }

      .section-caption {
        text-align: left;
      }
    }

    @media (width <= 38rem) {
      .pillars__list,
      .skeleton-pillars {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WellbeingPageComponent {
  readonly cohortId = input.required<string>();
  readonly infoOpen = signal(false);

  private readonly service = inject(WellbeingService);
  private readonly petService = inject(WellbeingPetService);
  private readonly cohortContext = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  readonly resource = this.service.getMyWellbeing(() => this.cohortId());
  readonly petResource = this.petService.getMyPet();
  readonly pet = computed(() =>
    this.petResource.hasValue() ? (this.petResource.value() ?? DEFAULT_PET) : DEFAULT_PET,
  );
  readonly isArchived = this.cohortContext.isArchived;
  readonly locale = computed(() => localeOf(this.i18n.lang()));
  readonly isRefreshing = computed(() => this.resource.isLoading());
  readonly initialLoading = computed(() => this.resource.isLoading() && !this.raw());
  readonly failure = computed<'forbidden' | 'error' | null>(() => {
    const error = this.resource.error();
    if (!error) {
      return null;
    }
    return httpStatus(error) === 403 ? 'forbidden' : 'error';
  });
  readonly raw = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  readonly data = computed(() => {
    const wellbeing = this.raw();
    if (wellbeing?.score == null || wellbeing.reason === WELLBEING_NO_DATA_REASON) {
      return undefined;
    }
    return wellbeing;
  });
  readonly noData = computed(
    () =>
      !this.initialLoading() &&
      this.failure() === null &&
      this.raw() !== undefined &&
      this.data() === undefined,
  );
  readonly strengths = computed(() =>
    feedbackView(this.data()?.strengths ?? [], !this.isArchived(), this.locale()),
  );
  readonly improvements = computed(() =>
    feedbackView(this.data()?.improvements ?? [], !this.isArchived(), this.locale()),
  );

  refresh(): void {
    this.resource.reload();
    this.petResource.reload();
  }

  isWeak(component: WellbeingComponent, weakest: string | null): boolean {
    return componentIsWeak(component, weakest);
  }
}
