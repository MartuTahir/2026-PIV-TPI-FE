import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { toCourseInventoryView } from '../../data-access/course-inventory.models';
import { courseBalance } from '../../data-access/course-balance';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';

/**
 * Inventory section of the course market: the items the student owns in this
 * course, from Accounting (`/accounting/courses/{id}/accounts/me/items`).
 */
@Component({
  selector: 'app-course-inventory-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericSkeleton,
    CourseMarketHeaderComponent,
    TPipe,
  ],
  template: `
    <section class="course-market-page">
      <app-course-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
        [balance]="balance()"
      />

      <div class="inventory" aria-live="polite">
        @if (isUnavailable()) {
          <generic-empty-state
            [title]="'marketplace.misc.inventory.unavailableTitle' | t"
            [description]="'marketplace.misc.inventory.unavailableDescription' | t"
          >
            <a
              genericButton
              action
              variant="gold"
              size="sm"
              [routerLink]="['/marketplace/course', courseId()]"
            >
              {{ 'marketplace.misc.inventory.toShowcase' | t }}
            </a>
          </generic-empty-state>
        } @else if (itemsResource.isLoading()) {
          <div class="state" aria-busy="true">
            <generic-skeleton variant="text" [lines]="4" aria-hidden="true" />
            <p class="tpi-sr-only" role="status">{{ 'marketplace.misc.inventory.loading' | t }}</p>
          </div>
        } @else if (itemsResource.error()) {
          <generic-empty-state
            [title]="'marketplace.misc.inventory.loadFailedTitle' | t"
            [description]="'marketplace.misc.inventory.loadFailedDescription' | t"
          >
            <generic-button action variant="ghost" size="sm" (click)="itemsResource.reload()">
              {{ 'marketplace.misc.inventory.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (items().length === 0) {
          <generic-empty-state
            [title]="'marketplace.misc.inventory.emptyTitle' | t"
            [description]="'marketplace.misc.inventory.emptyDescription' | t"
          >
            <a
              genericButton
              action
              variant="gold"
              size="sm"
              [routerLink]="['/marketplace/course', courseId()]"
            >
              {{ 'marketplace.misc.inventory.toShowcase' | t }}
            </a>
          </generic-empty-state>
        } @else {
          <ul class="item-list" [attr.aria-label]="'marketplace.misc.inventory.listAria' | t">
            @for (item of items(); track item.id) {
              <li class="item-row">
                <div class="item-main">
                  <p class="item-name">{{ item.name }}</p>
                  <p class="item-meta">
                    {{ item.typeLabel }}
                    @if (item.acquiredOn) {
                      {{ 'marketplace.misc.inventory.boughtOn' | t: { date: item.acquiredOn } }}
                    }
                  </p>
                </div>
                <generic-badge [tone]="item.status.tone" appearance="soft" size="sm">
                  {{ item.status.label }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styleUrl: './course-inventory-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseInventoryPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly accounting = inject(AccountingApiService);
  private readonly context = inject(CourseMarketContextService);
  private readonly userAccounting = inject(AccountingService).userAccounting;

  readonly courseId = input.required<string>();

  readonly itemsResource = this.accounting.myItemsResource(() => this.courseId());

  readonly items = computed(() => {
    this.i18n.lang();
    return toCourseInventoryView(this.i18n, this.itemsResource.value()?.items ?? []);
  });

  readonly courseName = this.context.courseName(() => this.courseId());

  readonly showInventory = this.context.canSeeOwnInventory;

  /** Coins of the student in this course, for the wallet chip of the header. */
  readonly balance = computed(() => courseBalance(this.userAccounting, this.courseId()));

  readonly isUnavailable = computed(() => {
    if (!this.showInventory()) {
      return true;
    }
    const err = this.itemsResource.error() as
      { status?: number; problem?: { status?: number } } | null | undefined;
    // 403 (not a student of the course) and 404 (no account in it) will not fix
    // themselves, so they get their own message instead of a retry.
    const status = err?.problem?.status ?? err?.status;
    return status === 403 || status === 404;
  });
}
