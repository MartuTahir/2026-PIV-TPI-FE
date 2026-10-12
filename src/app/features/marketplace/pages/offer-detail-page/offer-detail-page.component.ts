import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

import { ApiError } from '../../../../core/models/problem-details.model';
import { isMarketForbidden, marketProblemOf } from '../../data-access/market-api-error';
import { OfferDetailService } from '../../data-access/offer-detail.service';
import { OfferDetailComponent } from '../../ui/offer-detail/offer-detail.component';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { DevGodModePanelComponent } from '../dev-god-mode-panel/dev-god-mode-panel.component';

/** Why the offer cannot be shown. */
type OfferFailure = 'unavailable' | 'forbidden' | 'failed';

/**
 * Offer detail page for the student (US-98 · Task #972).
 *
 * Container: reads the `offerId` route parameter, asks `OfferDetailService` for the offer
 * and shows the loading, unavailable (404), no access (403) and generic error states.
 * Buying is out of scope here (US-138 / US-139).
 */
@Component({
  selector: 'app-offer-detail-page',
  standalone: true,
  imports: [
    RouterLink,
    OfferDetailComponent,
    GenericSpinner,
    GenericCallout,
    GenericButton,
    GenericEmptyState,
    CourseMarketHeaderComponent,
    DevGodModePanelComponent,
    TPipe,
  ],
  template: `
    @if (courseId(); as id) {
      <app-course-market-header
        [courseId]="id"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
      />
    }
    @switch (failure()) {
      @case ('unavailable') {
        <generic-empty-state
          [title]="'marketplace.misc.offerPage.unavailableTitle' | t"
          [description]="'marketplace.misc.offerPage.unavailableDescription' | t"
        >
          <generic-button action variant="secondary" size="sm" [routerLink]="storefrontLink()">
            {{ 'marketplace.misc.offerPage.backToShowcase' | t }}
          </generic-button>
        </generic-empty-state>
      }
      @case ('forbidden') {
        <div role="alert">
          <generic-callout tone="red" [title]="'marketplace.misc.offerPage.noAccessTitle' | t">
            <p>{{ 'marketplace.misc.offerPage.noAccess' | t }}</p>
          </generic-callout>
        </div>
      }
      @case ('failed') {
        <div role="alert">
          <generic-callout tone="red" [title]="'marketplace.misc.offerPage.errorTitle' | t">
            <p>{{ 'marketplace.misc.offerPage.loadFailed' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="retry()">
              {{ 'marketplace.misc.offerPage.retry' | t }}
            </generic-button>
          </generic-callout>
        </div>
      }
      @default {
        @if (offer(); as current) {
          <app-offer-detail [offer]="current" />
        } @else if (offerResource.isLoading()) {
          <generic-spinner [label]="'marketplace.misc.offerPage.loading' | t" />
        }
      }
    }
    <app-dev-god-mode-panel [courseId]="courseId()" />
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 1.25rem;
        min-width: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailPageComponent {
  private readonly service = inject(OfferDetailService);

  /** Offer id, bound from the `:offerId` route parameter. */
  readonly offerId = input<string>();

  /** Alias used by `/courses/:courseId/trades/:tradeItemId` notification deep links. */
  readonly tradeItemId = input<string>();

  /** Course of the offer, bound from `course/:courseId/offers/:offerId`; shows the hub header. */
  readonly courseId = input<string>();

  private readonly context = inject(CourseMarketContextService);

  protected readonly courseName = this.context.courseName(() => this.courseId());

  protected readonly showInventory = this.context.canSeeOwnInventory;

  protected readonly selectedOfferId = computed(() => this.offerId() ?? this.tradeItemId());

  protected readonly offerResource = this.service.detail(() => this.selectedOfferId());

  protected readonly storefrontLink = computed(() => {
    const courseId = this.courseId();
    return courseId ? ['/marketplace', 'course', courseId] : ['/marketplace'];
  });

  /**
   * Why the offer cannot be shown. The backend reads the offer by id only, so an
   * offer of another course than the one in the URL is reported as unavailable
   * instead of being shown under the wrong course header.
   */
  protected readonly failure = computed<OfferFailure | undefined>(() => {
    const error = this.offerResource.error();
    if (error == null) {
      const offer = this.offerResource.value();
      const courseId = this.courseId();
      return offer && courseId && offer.courseId !== courseId ? 'unavailable' : undefined;
    }
    const problem = marketProblemOf(error);
    const slug = error instanceof ApiError ? (error.slug as string | null) : null;
    if (problem?.status === 404 || slug === 'item-not-found' || slug === 'offer-not-available') {
      return 'unavailable';
    }
    if (problem?.status === 403 || isMarketForbidden(error)) {
      return 'forbidden';
    }
    return 'failed';
  });

  /** Only read while there is no failure: a resource in error state throws on `value()`. */
  protected readonly offer = computed(() =>
    this.failure() === undefined ? this.offerResource.value() : undefined,
  );

  protected retry(): void {
    this.offerResource.reload();
  }
}
