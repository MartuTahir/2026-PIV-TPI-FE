import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  countUnits,
  filterByName,
  groupByScope,
  isEquipped,
} from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScope,
} from '../../data-access/accounting.models';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { AvailableItemsCarouselComponent } from '../available-items-carousel/available-items-carousel.component';

/** Outcome of the last equipment change, as the page words it. */
export interface EquipmentFeedback {
  tone: 'success' | 'warning' | 'danger';
  text: string;
}

/**
 * Inventory screen of one course: the backpack with the equipped items by scope and the ones
 * a challenge in progress reserved on the left and, on the right, a search plus the available
 * items by scope.
 *
 * The student equips one unit at a time. Keyboard first: "Equipar" on an available item and
 * "Quitar" on an equipped one; dragging an item into the backpack, or out of it into the
 * available items, does the same through the CDK (one `cdkDropListGroup` joins the backpack and
 * every carousel). This component only reports the request: the page saves it and shows the
 * outcome through `feedback`. Reserved items cannot be moved.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    AccountingBackpackComponent,
    AccountingItemSlotComponent,
    AvailableItemsCarouselComponent,
  ],
  template: `
    <div class="inventory" cdkDropListGroup>
      <section class="backpack" [attr.aria-label]="backpackLabel()">
        <header class="backpack-head">
          <app-accounting-backpack [backpack]="course().backpack" [label]="backpackLabel()" />
          <div>
            <h2 class="title">{{ backpackLabel() }}</h2>
            <p class="meta">
              {{ equippedCount() }}
              {{ equippedLabel() }}
            </p>
          </div>
        </header>

        <div
          class="zone"
          cdkDropList
          cdkDropListSortingDisabled
          [cdkDropListDisabled]="saving()"
          [attr.aria-busy]="saving()"
          (cdkDropListDropped)="onBackpackDrop($event)"
        >
          @for (group of equippedByScope(); track group.section.scope) {
            <div class="equipped">
              <generic-badge
                [tone]="group.section.tone"
                [appearance]="group.section.appearance"
                size="sm"
              >
                {{ group.section.labelKey | t }}
              </generic-badge>
              @if (group.section.unsupported) {
                <p class="meta">{{ group.section.descriptionKey | t }}</p>
              }
              <div class="slots">
                @for (item of group.items; track item.id) {
                  <div class="slot" cdkDrag [cdkDragData]="item" [cdkDragDisabled]="saving()">
                    <app-accounting-item-slot [item]="item" [quantity]="item.quantity" size="sm" />
                    <generic-button
                      variant="ghost"
                      size="sm"
                      [disabled]="saving()"
                      [ariaLabel]="'accounting.inventory.unequipAria' | t: { name: item.name }"
                      (click)="requestUnequip(item)"
                    >
                      {{ 'accounting.inventory.unequip' | t }}
                    </generic-button>
                  </div>
                }
              </div>
            </div>
          } @empty {
            <p class="meta">{{ 'accounting.inventory.nothingEquipped' | t }}</p>
          }
        </div>

        @if (course().reservedItems.length > 0) {
          <div class="reserved" [attr.aria-label]="'accounting.inventory.reservedTitle' | t">
            <p class="subhead">{{ 'accounting.inventory.reservedTitle' | t }}</p>
            <p class="meta">{{ 'accounting.inventory.reservedHint' | t }}</p>
            <div class="slots">
              @for (item of course().reservedItems; track item.id) {
                <app-accounting-item-slot [item]="item" [quantity]="item.quantity" size="sm" />
              }
            </div>
          </div>
        }

        <div class="status" aria-live="polite">
          @if (saving()) {
            <p class="meta">{{ 'accounting.inventory.saving' | t }}</p>
          } @else if (feedback(); as message) {
            <generic-callout [tone]="message.tone" [live]="false">
              {{ message.text }}
            </generic-callout>
          }
        </div>

        <p class="hint">{{ 'accounting.inventory.equipHint' | t }}</p>
      </section>

      <div class="catalog">
        <generic-input
          class="search"
          [placeholder]="'accounting.inventory.search' | t"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        @if (course().unlockedItems.length === 0) {
          <p class="meta">{{ 'accounting.inventory.noAvailable' | t }}</p>
        }
        <div class="groups">
          @for (section of sections(); track section.scope) {
            <app-available-items-carousel
              [section]="section"
              [items]="visibleByScope()[section.scope]"
              [saving]="saving()"
              (equip)="requestEquip($event)"
              (returned)="requestUnequip($event)"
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
  /** A selection is being saved: every equip and unequip control is disabled. */
  readonly saving = input(false);
  /** Outcome of the last change, announced in the backpack. */
  readonly feedback = input<EquipmentFeedback | null>(null);

  /** The student asked to equip one unit of an available item. */
  readonly equip = output<AccountingItem>();
  /** The student asked to unequip one unit of an equipped item. */
  readonly unequip = output<AccountingItem>();

  private readonly i18n = inject(I18nPort);

  protected readonly query = signal('');

  protected readonly equippedByScope = computed(() => groupByScope(this.course().equippedItems));
  protected readonly equippedCount = computed(() => countUnits(this.course().equippedItems));

  protected readonly backpackLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.backpackOf', { course: this.course().courseName });
  });
  protected readonly equippedLabel = computed(() => {
    this.i18n.lang();
    const count = this.equippedCount();
    const key = count === 1 ? 'equippedOne' : 'equippedOther';
    return this.i18n.t(`accounting.inventory.${key}`, { count });
  });

  /** Every scope with a carousel; the unknown one only when some item has it. */
  protected readonly sections = computed(() =>
    ITEM_SCOPE_SECTIONS.filter(
      section =>
        section.scope !== 'OTHER' ||
        this.course().unlockedItems.some(item => item.scope === 'OTHER'),
    ),
  );

  /** Available items by scope, narrowed by the search text. */
  protected readonly visibleByScope = computed(() => {
    const matches = filterByName(this.course().unlockedItems, this.query());
    return Object.fromEntries(
      ITEM_SCOPE_SECTIONS.map(section => [
        section.scope,
        matches.filter(item => item.scope === section.scope),
      ]),
    ) as Record<ItemScope, AccountingItem[]>;
  });

  requestEquip(item: AccountingItem): void {
    if (!this.saving()) this.equip.emit(item);
  }

  /**
   * Only an equipped item can be unequipped: a carousel also reports an available item dragged
   * from another carousel as `returned`, and that drop must not reach Accounting.
   */
  requestUnequip(item: AccountingItem): void {
    if (!this.saving() && isEquipped(this.course().equippedItems, item)) this.unequip.emit(item);
  }

  /** An available item dropped into the backpack; a drop inside the backpack means nothing. */
  onBackpackDrop(event: CdkDragDrop<unknown, unknown, AccountingItem>): void {
    if (event.previousContainer === event.container) return;
    this.requestEquip(event.item.data);
  }
}
