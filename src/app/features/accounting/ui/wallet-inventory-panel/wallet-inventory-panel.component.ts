import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { countUnits, groupByScope } from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';

/**
 * Compact inventory of one course for the wallet view: the equipped items by scope, how
 * many a challenge in progress reserved, the available items, a legend and a detail line
 * for the item the student picked.
 */
@Component({
  selector: 'app-wallet-inventory-panel',
  imports: [GenericBadge, GenericButton, AccountingItemSlotComponent],
  template: `
    <section class="panel" aria-labelledby="wallet-inventory-title">
      <header class="head">
        <h2 id="wallet-inventory-title" class="title">Inventario</h2>
        <span class="count">{{ totalItems() }} ítems</span>
      </header>

      <div class="block">
        <p class="subhead">
          <span>Equipados</span>
          <span class="muted">{{ equippedCount() }} ítems</span>
        </p>
        @for (group of equippedByScope(); track group.section.scope) {
          <div class="equipped">
            <generic-badge
              [tone]="group.section.tone"
              [appearance]="group.section.appearance"
              size="sm"
            >
              {{ group.section.label }}
            </generic-badge>
            <div class="slots">
              @for (item of group.items; track item.id) {
                <app-accounting-item-slot [item]="item" [quantity]="item.quantity" size="sm" />
              }
            </div>
          </div>
        } @empty {
          <p class="muted">Todavía no equipaste ítems.</p>
        }
        @if (reservedCount() > 0) {
          <p class="muted reserved">{{ reservedCount() }} en uso en un desafío</p>
        }
      </div>

      <div class="block">
        <p class="subhead">
          <span>Disponibles</span>
          <span class="muted">{{ available().length }} tipos</span>
        </p>
        @if (available().length > 0) {
          <ul class="items">
            @for (item of available(); track item.id) {
              <li>
                <button
                  type="button"
                  class="pick"
                  [class.selected]="pickedId() === item.id"
                  [attr.aria-pressed]="pickedId() === item.id"
                  [attr.aria-label]="item.name"
                  (click)="pickedId.set(item.id)"
                >
                  <app-accounting-item-slot [item]="item" [quantity]="item.quantity" size="sm" />
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="muted">No tenés ítems disponibles en este curso.</p>
        }
        <ul class="legend" aria-label="Referencias">
          @for (section of sections; track section.scope) {
            <li>
              <generic-badge [tone]="section.tone" [appearance]="section.appearance" size="sm">
                {{ section.label }}
              </generic-badge>
            </li>
          }
        </ul>
      </div>

      <p class="detail" aria-live="polite">
        @if (selected(); as item) {
          <b>{{ item.name }}</b>
          {{ item.description ?? '' }}
        } @else {
          Tocá un ítem para ver qué hace y en qué desafíos aplica.
        }
      </p>

      <footer class="actions">
        <generic-button variant="secondary" (click)="market.emit()">Mercado</generic-button>
        <generic-button variant="gold" (click)="manage.emit()">Ver inventario</generic-button>
      </footer>
    </section>
  `,
  styleUrl: './wallet-inventory-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletInventoryPanelComponent {
  readonly course = input.required<CourseAccounting>();

  /** Emitted by "Ver inventario": the page opens the full inventory tab. */
  readonly manage = output<void>();
  /** Emitted by "Mercado": the page opens the market of this course. */
  readonly market = output<void>();

  /** Legend of the scopes; the unknown one is never offered as a reference. */
  protected readonly sections = ITEM_SCOPE_SECTIONS.filter(s => s.scope !== 'UNSPECIFIED');
  /** A computed so the reset below only follows the id, not every refresh of the course object. */
  private readonly courseId = computed(() => this.course().courseId);

  /** The picked item id; it resets when the student moves to another course, not when it refreshes. */
  protected readonly pickedId = linkedSignal<string, string | null>({
    source: this.courseId,
    computation: () => null,
  });

  protected readonly available = computed(() => this.course().unlockedItems);

  /** The picked item if it is still available in the course stock. */
  protected readonly selected = computed<AccountingItem | null>(
    () => this.available().find(item => item.id === this.pickedId()) ?? null,
  );

  /** Every unit the student owns in the course, in any state but consumed. */
  protected readonly totalItems = computed(() => {
    const { unlockedItems, equippedItems, reservedItems } = this.course();
    return countUnits(unlockedItems) + countUnits(equippedItems) + countUnits(reservedItems);
  });

  protected readonly equippedByScope = computed(() => groupByScope(this.course().equippedItems));
  protected readonly equippedCount = computed(() => countUnits(this.course().equippedItems));
  protected readonly reservedCount = computed(() => countUnits(this.course().reservedItems));
}
