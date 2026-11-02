import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericConfirmModal, GenericItemIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { ItemArt } from '../../../accounting/data-access/item-art';
import type { EntryItem } from '../../data-access/challenge-attempt/challenge-entry-items.service';
import { InventoryLinkComponent } from '../inventory-link/inventory-link.component';

/** Units of the same item, named once with how many go in. */
interface EntryItemGroup {
  name: string;
  art: ItemArt;
  count: number;
}

/**
 * Asks the student to confirm entering a challenge, before the attempt is created, naming the
 * equipped items it would reserve: once in, they are spent by the result. Declining creates
 * nothing; the way to enter without the items is to unequip them in the inventory, and the way
 * to enter with some is to equip them there, so the link to it is always shown.
 * When the inventory could not be read it says so, instead of telling the student they enter
 * without items while the Motor may still reserve some. Equipped items the challenge's rules leave
 * out are listed apart, marked as blocked by the challenge, so the student does not expect them.
 */
@Component({
  selector: 'app-challenge-entry-confirm',
  imports: [GenericBadge, GenericConfirmModal, GenericItemIcon, InventoryLinkComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-confirm-modal
      [open]="open()"
      [title]="(hasItems() ? 'attemptEntry.title' : 'attemptEntry.noItems.title') | t"
      [message]="message() | t"
      [confirmLabel]="(hasItems() ? 'attemptEntry.confirm' : 'attemptEntry.noItems.confirm') | t"
      [cancelLabel]="'attemptEntry.cancel' | t"
      (confirmed)="confirmed.emit()"
      (cancelled)="cancelled.emit()"
    >
      @if (hasItems()) {
        <ul class="items" [attr.aria-label]="'attemptEntry.listLabel' | t">
          @for (group of groups(); track group.name) {
            <li class="item">
              <generic-item-icon
                [kind]="group.art.kind"
                [tier]="group.art.tier"
                [variant]="group.art.variant ?? 'default'"
                [size]="28"
              />
              <span>{{ group.name }}</span>
              @if (group.count > 1) {
                <span class="count">{{ 'attemptEntry.count' | t: { count: group.count } }}</span>
              }
            </li>
          }
        </ul>
        <p class="note">{{ 'attemptEntry.unequipHint' | t }}</p>
      } @else if (!unknown() && blockedGroups().length === 0) {
        <!-- With every equipped item blocked, equipping is not the way in: the hint would contradict the list. -->
        <p class="note">{{ 'attemptEntry.noItems.inventoryHint' | t }}</p>
      }
      @if (blockedGroups().length > 0) {
        <ul class="items" [attr.aria-label]="'attemptEntry.blocked.listLabel' | t">
          @for (group of blockedGroups(); track group.name) {
            <li class="item blocked">
              <generic-item-icon
                [kind]="group.art.kind"
                [tier]="group.art.tier"
                [variant]="group.art.variant ?? 'default'"
                [size]="28"
              />
              <span>{{ group.name }}</span>
              @if (group.count > 1) {
                <span class="count">{{ 'attemptEntry.count' | t: { count: group.count } }}</span>
              }
              <generic-badge tone="danger" size="sm">
                {{ 'attemptEntry.blocked.badge' | t }}
              </generic-badge>
            </li>
          }
        </ul>
        <p class="note">{{ 'attemptEntry.blocked.note' | t }}</p>
      }
      <!-- Always there, to unequip items or to equip some before entering. Leaving for the
           inventory declines the entry, so nothing stays waiting for an answer. -->
      <app-inventory-link [courseId]="courseId()" (click)="cancelled.emit()" />
    </generic-confirm-modal>
  `,
  styleUrl: './challenge-entry-confirm.component.css',
})
export class ChallengeEntryConfirmComponent {
  /** True while the student has to answer. */
  readonly open = input.required<boolean>();
  /**
   * Units the challenge would reserve; none means the student enters without items, and null
   * that the inventory could not be read.
   */
  readonly items = input.required<readonly EntryItem[] | null>();
  /**
   * Equipped units the challenge's rules leave out (it takes no items, or its node does not allow
   * their effect): they are shown as blocked, stay equipped and are not spent.
   */
  readonly blocked = input<readonly EntryItem[]>([]);
  /** Cohort id of the course, for the link to the inventory. */
  readonly courseId = input.required<string>();

  /** The student enters with the items. */
  readonly confirmed = output<void>();
  /** The student does not enter, with the button, Esc or by leaving for the inventory. */
  readonly cancelled = output<void>();

  protected readonly hasItems = computed(() => (this.items()?.length ?? 0) > 0);
  protected readonly unknown = computed(() => this.items() === null);
  protected readonly message = computed(() =>
    this.hasItems()
      ? 'attemptEntry.message'
      : this.unknown()
        ? 'attemptEntry.unknown.message'
        : this.blocked().length > 0
          ? 'attemptEntry.blocked.message'
          : 'attemptEntry.noItems.message',
  );

  protected readonly groups = computed(() => groupByName(this.items() ?? []));
  protected readonly blockedGroups = computed(() => groupByName(this.blocked()));
}

/** Units of the same item, named once with how many there are. */
function groupByName(items: readonly EntryItem[]): EntryItemGroup[] {
  const groups = new Map<string, EntryItemGroup>();
  for (const item of items) {
    const group = groups.get(item.itemName);
    if (group) group.count++;
    else groups.set(item.itemName, { name: item.itemName, art: item.art, count: 1 });
  }
  return [...groups.values()];
}
