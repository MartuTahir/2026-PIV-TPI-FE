import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { countSlots, getAvailableItems } from '../../data-access/accounting-stock';
import { AVAILABLE_SECTIONS, CHALLENGE_TYPE_META } from '../../data-access/accounting.models';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';

/**
 * Compact inventory of one course for the wallet view: equipped slots per
 * challenge type, the available items, a legend and a detail line for the
 * item the student picked. Dragging lives in the full inventory tab.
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
          <span class="muted">{{ equippedCount() }} de {{ totalSlots() }} ranuras</span>
        </p>
        @for (group of course().equippedItems; track group.challengeType) {
          <div class="equipped">
            <generic-badge
              [tone]="meta[group.challengeType].tone"
              [appearance]="meta[group.challengeType].appearance"
              size="sm"
            >
              {{ meta[group.challengeType].label }}
            </generic-badge>
            <div class="slots">
              @for (slot of group.slots; track $index) {
                <app-accounting-item-slot [item]="slot" size="sm" />
              }
            </div>
          </div>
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
                  <app-accounting-item-slot
                    [item]="item"
                    [quantity]="item.availableQuantity"
                    size="sm"
                  />
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="muted">Todavía no desbloqueaste ítems en este curso.</p>
        }
        <ul class="legend" aria-label="Referencias">
          @for (section of sections; track section.type) {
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
          Tocá un ítem para ver qué hace y en qué desafíos se equipa.
        }
      </p>

      <footer class="actions">
        <generic-button variant="secondary" (click)="market.emit()">Mercado</generic-button>
        <generic-button variant="gold" (click)="manage.emit()">Equipar ítems</generic-button>
      </footer>
    </section>
  `,
  styleUrl: './wallet-inventory-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletInventoryPanelComponent {
  readonly course = input.required<CourseAccounting>();

  /** Emitted by "Equipar ítems": the page opens the full inventory tab. */
  readonly manage = output<void>();
  /** Emitted by "Mercado": the page opens the market of this course. */
  readonly market = output<void>();

  protected readonly meta = CHALLENGE_TYPE_META;
  protected readonly sections = AVAILABLE_SECTIONS;
  /** A computed so the reset below only follows the id, not every refresh of the course object. */
  private readonly courseId = computed(() => this.course().courseId);

  /** The picked item id; it resets when the student moves to another course, not when it refreshes. */
  protected readonly pickedId = linkedSignal<string, string | null>({
    source: this.courseId,
    computation: () => null,
  });

  protected readonly available = computed(() => getAvailableItems(this.course()));

  /** The picked item if it is still available in the course stock. */
  protected readonly selected = computed<AccountingItem | null>(
    () => this.available().find(item => item.id === this.pickedId()) ?? null,
  );

  protected readonly totalItems = computed(() =>
    this.course().unlockedItems.reduce((total, item) => total + item.quantity, 0),
  );

  private readonly slots = computed(() => countSlots(this.course()));
  protected readonly totalSlots = computed(() => this.slots().total);
  protected readonly equippedCount = computed(() => this.slots().equipped);
}
