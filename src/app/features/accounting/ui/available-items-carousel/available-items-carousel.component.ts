import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { AccountingItem, ItemScopeSection } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { TPipe } from '../../../../core/i18n';

/** Items shown at once in a carousel; the arrows move one item at a time. */
export const CAROUSEL_ITEMS_PER_PAGE = 3;

/**
 * One scope of the "Disponibles" section: a `generic-card` with the scope badge, a small
 * carousel of items and a one-line hint of where they apply.
 *
 * Each instance keeps its own position, so every group scrolls independently. The position
 * is clamped against the current items, so a refresh that removes items never leaves an
 * empty page.
 */
@Component({
  selector: 'app-available-items-carousel',
  imports: [TPipe, GenericBadge, GenericButton, GenericCard, AccountingItemSlotComponent],
  templateUrl: './available-items-carousel.component.html',
  styleUrl: './available-items-carousel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvailableItemsCarouselComponent {
  readonly section = input.required<ItemScopeSection>();
  /** Available items of this scope. */
  readonly items = input.required<AccountingItem[]>();

  /** Requested first visible index; `start` is the value actually used. */
  private readonly requestedStart = signal(0);

  private readonly maxStart = computed(() =>
    Math.max(this.items().length - CAROUSEL_ITEMS_PER_PAGE, 0),
  );

  readonly start = computed(() => Math.min(this.requestedStart(), this.maxStart()));

  readonly visibleItems = computed(() =>
    this.items().slice(this.start(), this.start() + CAROUSEL_ITEMS_PER_PAGE),
  );

  readonly canGoBack = computed(() => this.start() > 0);
  readonly canGoForward = computed(() => this.start() < this.maxStart());

  previous(): void {
    if (this.canGoBack()) this.requestedStart.set(this.start() - 1);
  }

  next(): void {
    if (this.canGoForward()) this.requestedStart.set(this.start() + 1);
  }
}
