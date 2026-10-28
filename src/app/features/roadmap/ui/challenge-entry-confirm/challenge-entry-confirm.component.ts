import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericConfirmModal, GenericItemIcon } from '@2026-p4-fe/ui';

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
 * nothing; the way to enter without the items is to unequip them in the inventory, linked here.
 */
@Component({
  selector: 'app-challenge-entry-confirm',
  imports: [GenericConfirmModal, GenericItemIcon, InventoryLinkComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-confirm-modal
      [open]="open()"
      [title]="(hasItems() ? 'attemptEntry.title' : 'attemptEntry.noItems.title') | t"
      [message]="(hasItems() ? 'attemptEntry.message' : 'attemptEntry.noItems.message') | t"
      [confirmLabel]="(hasItems() ? 'attemptEntry.confirm' : 'attemptEntry.noItems.confirm') | t"
      [cancelLabel]="'attemptEntry.cancel' | t"
      (confirmed)="confirmed.emit()"
      (cancelled)="cancelled.emit()"
    >
      @if (hasItems()) {
        <ul class="items" [attr.aria-label]="'attemptEntry.listLabel' | t">
          @for (group of groups(); track group.name) {
            <li class="item">
              <generic-item-icon [kind]="group.art.kind" [tier]="group.art.tier" [size]="28" />
              <span>{{ group.name }}</span>
              @if (group.count > 1) {
                <span class="count">{{ 'attemptEntry.count' | t: { count: group.count } }}</span>
              }
            </li>
          }
        </ul>
        <p class="note">{{ 'attemptEntry.note' | t }}</p>
        <p class="note">{{ 'attemptEntry.unequipHint' | t }}</p>
        <!-- Leaving for the inventory declines the entry, so nothing stays waiting for an answer. -->
        <app-inventory-link [courseId]="courseId()" (click)="cancelled.emit()" />
      }
    </generic-confirm-modal>
  `,
  styles: `
    .items {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0 0 var(--space-3);
      padding: 0;
      list-style: none;
      color: var(--tpi-text);
    }

    .item {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .count {
      color: var(--tpi-text-secondary);
    }

    .note {
      margin: 0 0 var(--space-3);
      color: var(--tpi-text-secondary);
    }
  `,
})
export class ChallengeEntryConfirmComponent {
  /** True while the student has to answer. */
  readonly open = input.required<boolean>();
  /** Units the challenge would reserve; none means the student enters without items. */
  readonly items = input.required<readonly EntryItem[]>();
  /** Cohort id of the course, for the link to the inventory. */
  readonly courseId = input.required<string>();

  /** The student enters with the items. */
  readonly confirmed = output<void>();
  /** The student does not enter, with the button, Esc or by leaving for the inventory. */
  readonly cancelled = output<void>();

  protected readonly hasItems = computed(() => this.items().length > 0);

  protected readonly groups = computed<EntryItemGroup[]>(() => {
    const groups = new Map<string, EntryItemGroup>();
    for (const item of this.items()) {
      const group = groups.get(item.itemName);
      if (group) group.count++;
      else groups.set(item.itemName, { name: item.itemName, art: item.art, count: 1 });
    }
    return [...groups.values()];
  });
}
