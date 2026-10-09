import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
  GenericLevelBadge,
  GenericProgress,
  GenericTitle,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import {
  AVAILABLE_SECTIONS,
  AvailableAccountingItem,
  CHALLENGE_TYPE_META,
  CourseAccounting,
  EquipItemRequest,
  EquippedSlotRef,
  AccountingChallengeType,
} from '../../data-access/accounting.models';
import { getAvailableItems, groupAvailableItemsByType } from '../../data-access/accounting-stock';
import {
  EquippedItemsGroupComponent,
  SlotDrop,
} from '../equipped-items-group/equipped-items-group.component';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AvailableItemsCarouselComponent } from '../available-items-carousel/available-items-carousel.component';

const numberFormat = new Intl.NumberFormat('es-AR');

/**
 * Full-width card with the student's accounting in one course: header with
 * challenge types and course stats, XP bar, and the backpack / equipped /
 * available sections (one carousel per item type).
 */
@Component({
  selector: 'app-course-accounting-card',
  imports: [
    CdkDropListGroup,
    UpperCasePipe,
    GenericBadge,
    GenericCard,
    GenericCoinCounter,
    GenericIcon,
    GenericLevelBadge,
    GenericProgress,
    GenericTitle,
    GenericXpBar,
    EquippedItemsGroupComponent,
    AccountingBackpackComponent,
    AvailableItemsCarouselComponent,
  ],
  templateUrl: './course-accounting-card.component.html',
  styleUrl: './course-accounting-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAccountingCardComponent {
  readonly course = input.required<CourseAccounting>();

  /** Emitted when an unlocked item is dropped on a free equipped slot. */
  readonly equip = output<EquipItemRequest>();
  /** Emitted when the close button of an equipped item is pressed. */
  readonly unequip = output<EquippedSlotRef>();

  readonly challengeMeta = CHALLENGE_TYPE_META;

  readonly availableSections = AVAILABLE_SECTIONS;

  /** Available item currently being dragged, used to highlight compatible rows. */
  readonly draggedItem = signal<AvailableAccountingItem | null>(null);

  readonly titleId = computed(() => `course-accounting-${this.course().courseId}`);

  /** XP accumulated in this course, with thousands separators. */
  readonly formattedTotalXp = computed(() => numberFormat.format(this.course().totalXp));

  /** Owned items with free units (`owned - equipped`); items at 0 are not listed. */
  readonly availableItems = computed(() => getAvailableItems(this.course()));

  /** Available items split into the Generales / Prácticos / Teóricos / LLM groups. */
  readonly availableByType = computed(() => groupAvailableItemsByType(this.course()));

  onItemDropped(challengeType: AccountingChallengeType, drop: SlotDrop): void {
    this.equip.emit({
      courseId: this.course().courseId,
      challengeType,
      slotIndex: drop.slotIndex,
      itemId: drop.item.id,
    });
  }

  onUnequip(challengeType: AccountingChallengeType, slotIndex: number): void {
    this.unequip.emit({ courseId: this.course().courseId, challengeType, slotIndex });
  }
}
