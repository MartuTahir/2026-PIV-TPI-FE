import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericInput } from '@2026-p4-fe/ui';

import { getAvailableItems, groupAvailableItemsByType } from '../../data-access/accounting-stock';
import { AVAILABLE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingChallengeType,
  AvailableAccountingItem,
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
} from '../../data-access/accounting.models';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AvailableItemsCarouselComponent } from '../available-items-carousel/available-items-carousel.component';
import {
  EquippedItemsGroupComponent,
  SlotDrop,
} from '../equipped-items-group/equipped-items-group.component';

/**
 * Inventory screen of one course: the backpack with its equipped slots on the
 * left and, on the right, a search plus the available items by category.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    CdkDropListGroup,
    GenericInput,
    AccountingBackpackComponent,
    AvailableItemsCarouselComponent,
    EquippedItemsGroupComponent,
  ],
  template: `
    <div class="inventory" cdkDropListGroup>
      <section class="backpack" [attr.aria-label]="'Maleta de ' + course().courseName">
        <header class="backpack-head">
          <app-accounting-backpack
            [backpack]="course().backpack"
            [label]="'Maleta de ' + course().courseName"
          />
          <div>
            <h2 class="title">Maleta de {{ course().courseName }}</h2>
            <p class="meta">{{ equippedCount() }} de {{ totalSlots() }} ranuras ocupadas</p>
          </div>
        </header>

        @for (group of course().equippedItems; track group.challengeType) {
          <app-equipped-items-group
            [group]="group"
            [draggedItem]="draggedItem()"
            (itemDropped)="onItemDropped(group.challengeType, $event)"
            (unequip)="onUnequip(group.challengeType, $event)"
          />
        } @empty {
          <p class="meta">No hay tipos de desafío con ítems equipables.</p>
        }

        <p class="hint">Arrastrá un ítem a una ranura libre para equiparlo.</p>
      </section>

      <div class="catalog">
        <generic-input
          class="search"
          placeholder="Buscá un ítem"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        @if (course().unlockedItems.length === 0) {
          <p class="meta">Todavía no desbloqueaste ítems en este curso.</p>
        }
        <div class="groups">
          @for (section of sections; track section.type) {
            <app-available-items-carousel
              [section]="section"
              [items]="visibleByType()[section.type]"
              (itemDragStarted)="draggedItem.set($event)"
              (itemDragEnded)="draggedItem.set(null)"
            />
          }
        </div>
      </div>
    </div>
  `,
  styleUrl: './economy-inventory.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyInventoryComponent {
  readonly course = input.required<CourseAccounting>();

  /** Emitted when an available item is dropped on a free equipped slot. */
  readonly equip = output<EquipItemRequest>();
  /** Emitted when the close button of an equipped item is pressed. */
  readonly unequip = output<EquippedSlotRef>();

  protected readonly sections = AVAILABLE_SECTIONS;
  protected readonly query = signal('');
  protected readonly draggedItem = signal<AvailableAccountingItem | null>(null);

  protected readonly totalSlots = computed(() =>
    this.course().equippedItems.reduce((total, group) => total + group.slots.length, 0),
  );

  protected readonly equippedCount = computed(() =>
    this.course().equippedItems.reduce(
      (total, group) => total + group.slots.filter(slot => slot !== null).length,
      0,
    ),
  );

  /** Available items grouped by category, narrowed by the search text. */
  protected readonly visibleByType = computed(() => {
    const needle = this.query().trim().toLowerCase();
    const grouped = groupAvailableItemsByType(this.course());
    if (needle === '') {
      return grouped;
    }
    const matches = new Set(
      getAvailableItems(this.course())
        .filter(item => item.name.toLowerCase().includes(needle))
        .map(item => item.id),
    );
    return Object.fromEntries(
      Object.entries(grouped).map(([type, items]) => [
        type,
        items.filter(item => matches.has(item.id)),
      ]),
    ) as typeof grouped;
  });

  protected onItemDropped(challengeType: AccountingChallengeType, drop: SlotDrop): void {
    this.equip.emit({
      courseId: this.course().courseId,
      challengeType,
      slotIndex: drop.slotIndex,
      itemId: drop.item.id,
    });
  }

  protected onUnequip(challengeType: AccountingChallengeType, slotIndex: number): void {
    this.unequip.emit({ courseId: this.course().courseId, challengeType, slotIndex });
  }
}
