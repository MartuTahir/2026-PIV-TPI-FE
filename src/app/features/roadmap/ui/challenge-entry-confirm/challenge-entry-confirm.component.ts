import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { EntryItem } from '../../data-access/challenge-attempt/challenge-entry-items.service';
import { InventoryLinkComponent } from '../inventory-link/inventory-link.component';

/** Units of the same item, named once with how many go in. */
interface EntryItemGroup {
  name: string;
  count: number;
}

/**
 * Asks the student whether to enter a challenge with the equipped items it would reserve, before
 * the attempt is created: once in, they are spent by the result. Declining creates nothing; the
 * way to enter without them is to unequip them in the inventory, linked here.
 */
@Component({
  selector: 'app-challenge-entry-confirm',
  imports: [GenericConfirmModal, InventoryLinkComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-confirm-modal
      [open]="items().length > 0"
      [title]="'attemptEntry.title' | t"
      [message]="'attemptEntry.message' | t"
      [confirmLabel]="'attemptEntry.confirm' | t"
      [cancelLabel]="'attemptEntry.cancel' | t"
      (confirmed)="confirmed.emit()"
      (cancelled)="cancelled.emit()"
    >
      <ul class="items" [attr.aria-label]="'attemptEntry.listLabel' | t">
        @for (group of groups(); track group.name) {
          <li>
            {{ group.name }}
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
    </generic-confirm-modal>
  `,
  styles: `
    .items {
      margin: 0 0 var(--space-3);
      padding-inline-start: var(--space-5);
      color: var(--tpi-text);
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
  /** Units the challenge would reserve; the question is open while there is any. */
  readonly items = input.required<readonly EntryItem[]>();
  /** Cohort id of the course, for the link to the inventory. */
  readonly courseId = input.required<string>();

  /** The student enters with the items. */
  readonly confirmed = output<void>();
  /** The student does not enter, with the button, Esc or by leaving for the inventory. */
  readonly cancelled = output<void>();

  protected readonly groups = computed<EntryItemGroup[]>(() => {
    const counts = new Map<string, number>();
    for (const item of this.items()) {
      counts.set(item.itemName, (counts.get(item.itemName) ?? 0) + 1);
    }
    return [...counts].map(([name, count]) => ({ name, count }));
  });
}
