import { CdkDrag, CdkDragPlaceholder, CdkDragPreview, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { AvailableAccountingItem, AvailableSection } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';

/** Items shown at once in a carousel; the arrows move one item at a time. */
export const CAROUSEL_ITEMS_PER_PAGE = 3;

/**
 * One group of the "Disponibles" section: a `generic-card` with the group badge,
 * a small carousel of draggable items and a one-line compatibility hint.
 *
 * Each instance keeps its own position, so every group scrolls independently.
 * The position is clamped against the current items, so equipping the last
 * visible units never leaves an empty page. Items are drag sources only; the
 * drop targets are the equipped slots, connected through the parent
 * `cdkDropListGroup`.
 */
@Component({
  selector: 'app-available-items-carousel',
  imports: [
    CdkDrag,
    CdkDragPlaceholder,
    CdkDragPreview,
    CdkDropList,
    GenericBadge,
    GenericButton,
    GenericCard,
    AccountingItemSlotComponent,
  ],
  templateUrl: './available-items-carousel.component.html',
  styleUrl: './available-items-carousel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvailableItemsCarouselComponent {
  readonly section = input.required<AvailableSection>();
  /** Items of this group with free units (`availableQuantity > 0`). */
  readonly items = input.required<AvailableAccountingItem[]>();

  readonly itemDragStarted = output<AvailableAccountingItem>();
  readonly itemDragEnded = output<void>();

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

  /** Items are only a source: nothing can be dropped back into the carousel. */
  readonly rejectDrop = (): boolean => false;

  previous(): void {
    if (this.canGoBack()) this.requestedStart.set(this.start() - 1);
  }

  next(): void {
    if (this.canGoForward()) this.requestedStart.set(this.start() + 1);
  }
}
