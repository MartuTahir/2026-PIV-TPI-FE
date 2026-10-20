import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { courseBalance } from '../../data-access/course-balance';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { shopReach } from '../../data-access/shop-reach';
import { ShopCourseCardComponent } from '../../ui/shop-course-card';

/**
 * One course of the student's market picker. Container of
 * `app-shop-course-card`: reads the student's coins in the course from the
 * shared accounting resource (the one the wallet uses, so no extra request)
 * and the course catalog from the market, and hands the card what the balance
 * reaches. Either source failing degrades only its own line of the card.
 */
@Component({
  selector: 'app-shop-course-item',
  standalone: true,
  imports: [ShopCourseCardComponent],
  template: `
    <app-shop-course-card
      [cohort]="cohort()"
      [view]="view()"
      [balance]="balance()"
      [reach]="reach()"
      [reserved]="RESERVED_MOCK"
    />
  `,
  styleUrl: './shop-course-item.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopCourseItemComponent {
  private readonly accounting = inject(AccountingService).userAccounting;
  // One catalog request per card, fine for a student's handful of active courses. Replace it
  // with a per-course market summary endpoint if the picker ever lists many courses.
  private readonly catalog = inject(MarketplaceService).catalog(computed(() => this.cohort().id));

  readonly cohort = input.required<CourseCohortItem>();
  readonly view = input<'cards' | 'list'>('cards');

  /** Coins in this course: `undefined` while loading, `null` when unavailable. */
  readonly balance = computed(() => courseBalance(this.accounting, this.cohort().id));

  /** Offers of the course: `undefined` while loading, `null` when the catalog failed. */
  private readonly offers = computed<readonly MarketplaceOffer[] | null | undefined>(() =>
    this.catalog.error() ? null : this.catalog.value(),
  );

  readonly reach = computed(() => shopReach(this.offers(), this.balance()));

  /**
   * TODO: replace with the course's real reserved coins. The picker's shared accounting
   * resource does not carry them, and reading the per-course account would cost one
   * request per card. Placeholder only so the reserved line of the card is visible.
   */
  protected readonly RESERVED_MOCK = 30;
}
