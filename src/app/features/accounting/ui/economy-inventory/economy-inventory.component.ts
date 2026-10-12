import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { GenericBadge, GenericInput } from '@2026-p4-fe/ui';

import { countUnits, filterByName, groupByScope } from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScope,
} from '../../data-access/accounting.models';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { AvailableItemsCarouselComponent } from '../available-items-carousel/available-items-carousel.component';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Inventory screen of one course, read only: the backpack with the equipped items by scope
 * and the ones a challenge in progress reserved on the left and, on the right, a search plus
 * the available items by scope. Equipping from here waits for the Accounting endpoint.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    TPipe,
    GenericBadge,
    GenericInput,
    AccountingBackpackComponent,
    AccountingItemSlotComponent,
    AvailableItemsCarouselComponent,
  ],
  template: `
    <div class="inventory">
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
                <app-accounting-item-slot [item]="item" [quantity]="item.quantity" size="sm" />
              }
            </div>
          </div>
        } @empty {
          <p class="meta">{{ 'accounting.inventory.nothingEquipped' | t }}</p>
        }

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

        <p class="hint">{{ 'accounting.inventory.readOnly' | t }}</p>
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
}
