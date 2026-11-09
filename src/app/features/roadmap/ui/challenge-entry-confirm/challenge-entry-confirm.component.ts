import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericConfirmModal, GenericIcon, GenericItemIcon } from '@2026-p4-fe/ui';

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
  imports: [
    GenericBadge,
    GenericConfirmModal,
    GenericIcon,
    GenericItemIcon,
    InventoryLinkComponent,
    TPipe,
  ],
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
        <div class="group">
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
<<<<<<< HEAD
          <!-- The front sees the node's rules, not the challenge's own effects and cap: the Motor
             may still take fewer items than listed. -->
          <div class="notes">
            <p>{{ 'attemptEntry.note' | t }}</p>
=======
          <div class="notes">
            <!-- Only when the rules were approximated: with the Motor item policy the list is
                 exactly what the reservation takes. -->
            @if (!exact()) {
              <p>{{ 'attemptEntry.note' | t }}</p>
            }
>>>>>>> origin/develop
            <p>{{ 'attemptEntry.unequipHint' | t }}</p>
          </div>
        </div>
      } @else if (!unknown() && acceptsItems()) {
        <!-- Only when the challenge takes some item: otherwise equipping is not the way in. -->
        <div class="notes">
          <p>{{ 'attemptEntry.noItems.inventoryHint' | t }}</p>
        </div>
      }
      @if (blockedGroups().length > 0) {
        <div class="group blocked-group">
          <ul class="items" [attr.aria-label]="'attemptEntry.blocked.listLabel' | t">
            @for (group of blockedGroups(); track group.name) {
              <li class="item blocked">
                <generic-item-icon
                  [kind]="group.art.kind"
                  [tier]="group.art.tier"
                  [variant]="group.art.variant ?? 'default'"
                  [size]="28"
                />
                <!-- The badge sits next to the name, or under it when the name is long. -->
                <span class="blocked-text">
                  <span class="name">
                    {{ group.name }}
                    @if (group.count > 1) {
                      <span class="count">
                        {{ 'attemptEntry.count' | t: { count: group.count } }}
                      </span>
                    }
                  </span>
                  <generic-badge tone="neutral" appearance="outline" size="sm">
                    <generic-icon name="lock" [size]="14" />
                    {{ 'attemptEntry.blocked.badge' | t }}
                  </generic-badge>
                </span>
              </li>
            }
          </ul>
          <div class="notes">
            <p>{{ 'attemptEntry.blocked.note' | t }}</p>
          </div>
        </div>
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
  /**
   * Whether the challenge takes some item at all: when it takes none, the hint to equip items in
   * the inventory is not shown, since equipping is not the way in.
   */
  readonly acceptsItems = input(true);
<<<<<<< HEAD
=======
  /**
   * Whether the lists follow the Motor item policy, the rules the reservation applies: the note
   * that the challenge may take fewer items is shown only when they do not.
   */
  readonly exact = input(false);
>>>>>>> origin/develop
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
