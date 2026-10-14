import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

import { AccountingItem, ItemScopeSection } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';

/** Items shown at once in a carousel; the arrows move one item at a time. */
export const CAROUSEL_ITEMS_PER_PAGE = 3;

/**
 * One scope of the "Disponibles" section: a `generic-card` with the scope badge, a small
 * carousel of items and a one-line hint of where they apply.
 *
 * Each instance keeps its own position, so every group scrolls independently. The position
 * is clamped against the current items, so a refresh that removes items never leaves an
 * empty page.
 *
 * Equipping is keyboard-first: every item has an "Equipar" button, and dragging it into the
 * backpack (a drop list of the same `cdkDropListGroup`) does the same. An item dragged out of
 * the backpack and dropped here is reported as `returned`.
 */
@Component({
  selector: 'app-available-items-carousel',
  imports: [
    CdkDropList,
    CdkDrag,
    TPipe,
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
  readonly section = input.required<ItemScopeSection>();
  /** Available items of this scope. */
  readonly items = input.required<AccountingItem[]>();
  /** Disables equipping and dragging while a selection is being saved. */
  readonly saving = input(false);

  /** The student asked to equip one unit of this item. */
  readonly equip = output<AccountingItem>();
  /** An equipped item was dragged out of the backpack and dropped here. */
  readonly returned = output<AccountingItem>();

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

  requestEquip(item: AccountingItem): void {
    if (!this.saving()) this.equip.emit(item);
  }

  /** Only a drop that comes from another list (the backpack) means anything here. */
  onDrop(event: CdkDragDrop<unknown, unknown, AccountingItem>): void {
    if (this.saving() || event.previousContainer === event.container) return;
    this.returned.emit(event.item.data);
  }
}
