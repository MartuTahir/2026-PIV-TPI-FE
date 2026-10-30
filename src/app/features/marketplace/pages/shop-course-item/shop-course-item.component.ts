import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { CohortCatalogSummaryState } from '../../data-access/catalog-summary.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { VitrinaCardComponent } from '../../ui/vitrina-card';

/**
 * One course of the student's market picker. Container of
 * the same vitrina card as the professor, populated from the student's catalog.
 * The entry action opens the student's market without management controls.
 */
@Component({
  selector: 'app-shop-course-item',
  standalone: true,
  imports: [VitrinaCardComponent],
  template: `
    <app-vitrina-card
      [cohort]="cohort()"
      [view]="view()"
      [summary]="summary()"
      [enterMode]="true"
    />
  `,
  styleUrl: './shop-course-item.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopCourseItemComponent {
  // One catalog request per card, fine for a student's handful of active courses. Replace it
  // with a per-course market summary endpoint if the picker ever lists many courses.
  private readonly catalog = inject(MarketplaceService).allOffers(computed(() => this.cohort().id));

  readonly cohort = input.required<CourseCohortItem>();
  readonly view = input<'cards' | 'list'>('cards');

  /** Offers of the course: `undefined` while loading, `null` when the catalog failed. */
  private readonly offers = computed<readonly MarketplaceOffer[] | null | undefined>(() =>
    this.catalog.error() ? null : this.catalog.value(),
  );

  readonly summary = computed<CohortCatalogSummaryState>(() => {
    const offers = this.offers();
    if (offers === undefined || offers === null) return offers;
    return {
      courseId: this.cohort().id,
      activeOffers: offers.filter(isMarketplaceOfferAvailable).length,
      inactiveOffers: 0,
      lastUpdatedAt: null,
    };
  });
}
