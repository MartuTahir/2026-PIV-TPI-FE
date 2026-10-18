import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { countUnits, groupByScope } from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScopeSection,
} from '../../data-access/accounting.models';
import { tileScope } from '../../data-access/item-art';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/**
 * Compact inventory of one course for the wallet view: the equipped items by scope, how
 * many a challenge in progress reserved, the available items, a legend of the scope markers
 * and a detail line for the item the student picked.
 */
@Component({
  selector: 'app-wallet-inventory-panel',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericIcon,
    AccountingItemSlotComponent,
    HelpHintComponent,
  ],
  template: `
    <section class="panel" aria-labelledby="wallet-inventory-title">
      <header class="head">
        <div class="title-row">
          <h2 id="wallet-inventory-title" class="title">
            <generic-icon name="bag" [size]="18" />
            {{ 'accounting.panel.title' | t }}
          </h2>
          <app-help-hint [topic]="help.items" />
        </div>
        <generic-badge class="count" tone="neutral" appearance="outline" size="sm">
          {{ 'accounting.panel.items' | t: { count: totalItems() } }}
        </generic-badge>
      </header>

      <div class="block">
        <p class="subhead">
          <span>{{ 'accounting.panel.equipped' | t }}</span>
          <span class="muted">{{ 'accounting.panel.items' | t: { count: equippedCount() } }}</span>
        </p>
        @for (group of equippedByScope(); track group.section.scope) {
          <div class="equipped">
            <generic-badge
              [tone]="group.section.tone"
              [appearance]="group.section.appearance"
              size="sm"
            >
              {{ group.section.labelKey | t }}
            </generic-badge>
            <div class="slots">
              @for (item of group.items; track item.id) {
                <app-accounting-item-slot
                  [item]="item"
                  [quantity]="item.quantity"
                  [selected]="pickedId() === item.id"
                  (picked)="pickedId.set(item.id)"
                />
              }
            </div>
          </div>
        } @empty {
          <p class="muted">{{ 'accounting.panel.nothingEquipped' | t }}</p>
        }
        @if (reservedCount() > 0) {
          <p class="muted reserved">
            {{ 'accounting.panel.reserved' | t: { count: reservedCount() } }}
          </p>
        }
      </div>

      <div class="block">
        <p class="subhead">
          <span>{{ 'accounting.panel.available' | t }}</span>
          <span class="muted">
            {{ 'accounting.panel.availableKinds' | t: { count: available().length } }}
          </span>
        </p>
        @if (available().length > 0) {
          <ul class="items">
            @for (item of available(); track item.id) {
              <li>
                <app-accounting-item-slot
                  [item]="item"
                  [quantity]="item.quantity"
                  [selected]="pickedId() === item.id"
                  (picked)="pickedId.set(item.id)"
                />
              </li>
            }
          </ul>
          <ul class="tpi-scope-legend legend" [attr.aria-label]="'accounting.panel.legend' | t">
            @for (section of sections; track section.scope) {
              <li [class]="'scope-' + scopeOf(section)">
                <span class="tpi-scope-dot" aria-hidden="true"></span>
                {{ section.labelKey | t }}
              </li>
            }
          </ul>
        } @else {
          <p class="muted">{{ 'accounting.panel.noAvailable' | t }}</p>
        }
      </div>

      <div class="detail" aria-live="polite">
        @if (selected(); as item) {
          <b>{{ item.name }}</b>
          <span class="muted">
            {{ scopeSection(item).labelKey | t }} · {{ scopeSection(item).descriptionKey | t }} ·
            {{ 'accounting.panel.owned' | t: { count: item.quantity } }}
          </span>
          @if (item.description) {
            <span>{{ item.description }}</span>
          }
        } @else {
          <span class="muted">{{ 'accounting.panel.detailHint' | t }}</span>
        }
      </div>

      <footer class="actions">
        <generic-button variant="ghost" size="sm" (click)="market.emit()">
          <generic-icon name="bag" [size]="14" />
          {{ 'accounting.panel.market' | t }}
        </generic-button>
        <generic-button variant="primary" size="sm" (click)="manage.emit()">
          {{ 'accounting.panel.viewInventory' | t }}
        </generic-button>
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
  protected readonly sections = ITEM_SCOPE_SECTIONS.filter(s => s.scope !== 'OTHER');
  /** Definition of the item statuses, in the help button beside the title. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;
  /** A computed so the reset below only follows the id, not every refresh of the course object. */
  private readonly courseId = computed(() => this.course().courseId);

  /** The picked item id; it resets when the student moves to another course, not when it refreshes. */
  protected readonly pickedId = linkedSignal<string, string | null>({
    source: this.courseId,
    computation: () => null,
  });

  protected readonly available = computed(() => this.course().unlockedItems);

  /** The picked item while the course still has it, equipped or available. */
  protected readonly selected = computed<AccountingItem | null>(() => {
    const id = this.pickedId();
    const { unlockedItems, equippedItems } = this.course();
    return [...unlockedItems, ...equippedItems].find(item => item.id === id) ?? null;
  });

  /** Every unit the student owns in the course, in any state but consumed. */
  protected readonly totalItems = computed(() => {
    const { unlockedItems, equippedItems, reservedItems } = this.course();
    return countUnits(unlockedItems) + countUnits(equippedItems) + countUnits(reservedItems);
  });

  protected readonly equippedByScope = computed(() => groupByScope(this.course().equippedItems));
  protected readonly equippedCount = computed(() => countUnits(this.course().equippedItems));
  protected readonly reservedCount = computed(() => countUnits(this.course().reservedItems));

  protected scopeOf(section: ItemScopeSection): string {
    return tileScope(section.scope);
  }

  /** How the scope of an item is named; an unknown scope reads as the last, "other" one. */
  protected scopeSection(item: AccountingItem): ItemScopeSection {
    return (
      ITEM_SCOPE_SECTIONS.find(section => section.scope === item.scope) ??
      ITEM_SCOPE_SECTIONS[ITEM_SCOPE_SECTIONS.length - 1]
    );
  }
}
