import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericItemIcon,
} from '@2026-p4-fe/ui';

import { loadRowPreferences } from '../../data-access/bag-row-preferences';
import { countUnits } from '../../data-access/accounting-stock';
import { BAG_ROWS, buildLayout, unitIds } from '../../data-access/equip-layout';
import { spareUnits } from '../../data-access/item-use';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScopeSection,
} from '../../data-access/accounting.models';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/**
 * Glance at what the student has equipped in one course, for the wallet view: the backpack
 * with its practical, theoretical and accessory rows (free slots included, as the inventory
 * draws them) and how many a challenge in progress reserved. The available items and the detail
 * of each one live in the inventory tab.
 */
@Component({
  selector: 'app-wallet-inventory-panel',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericIcon,
    GenericItemIcon,
    HelpHintComponent,
  ],
  template: `
    <!-- The kit card, so the panel has the same frame as the cards beside it in every appearance. -->
    <generic-card>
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
            <span class="muted">
              {{ 'accounting.panel.items' | t: { count: equippedCount() } }}
            </span>
          </p>
          <div class="compartments">
            @for (row of bagRows(); track row.row) {
              <div class="compartment">
                <div class="comp-label">
                  <generic-badge
                    [tone]="row.section.tone"
                    [appearance]="row.section.appearance"
                    size="sm"
                  >
                    {{ row.section.labelKey | t }}
                  </generic-badge>
                  <small>
                    {{ 'accounting.inventory.rowHint' | t: { scope: (row.section.labelKey | t) } }}
                  </small>
                </div>
                <!-- ui-kit#250: generic-item-slot is always a button (a "+" when free, a remove
                     button when filled) and generic-item-tile a pressable tile; this glance only
                     shows, so its slots use the kit classes as plain images. -->
                <div class="bag-slots">
                  @for (cell of row.cells; track $index) {
                    @if (cell.item; as item) {
                      <div class="tpi-slot tpi-filled" role="img" [attr.aria-label]="cell.label">
                        <generic-item-icon
                          [class.spare]="cell.spare"
                          [kind]="item.art.kind"
                          [tier]="item.art.tier"
                          [size]="36"
                        />
                      </div>
                    } @else {
                      <div class="tpi-slot" role="img" [attr.aria-label]="row.freeLabel"></div>
                    }
                  }
                </div>
              </div>
            }
          </div>
          @if (reservedCount() > 0) {
            <p class="muted reserved">
              {{ 'accounting.panel.reserved' | t: { count: reservedCount() } }}
            </p>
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
    </generic-card>
  `,
  styleUrl: './wallet-inventory-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletInventoryPanelComponent {
  readonly course = input.required<CourseAccounting>();

  private readonly i18n = inject(I18nPort);

  /** Emitted by "Ver inventario": the page opens the full inventory tab. */
  readonly manage = output<void>();
  /** Emitted by "Mercado": the page opens the market of this course. */
  readonly market = output<void>();

  /** Definition of the item statuses, in the help button beside the title. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;
  /** A computed so the row preferences are only read again when the course changes. */
  private readonly courseId = computed(() => this.course().courseId);

  /** Every unit the student owns in the course, in any state but consumed. */
  protected readonly totalItems = computed(() => {
    const { unlockedItems, equippedItems, reservedItems } = this.course();
    return countUnits(unlockedItems) + countUnits(equippedItems) + countUnits(reservedItems);
  });

  /**
   * Rows of the backpack with their slots, laid out like the inventory does (same row
   * preferences), so a free slot shows as free and every equipped unit as its item, greyed out
   * when it is a spare, as the inventory marks it.
   */
  protected readonly bagRows = computed(() => {
    const { equippedItems } = this.course();
    const layout = buildLayout(equippedItems, loadRowPreferences(this.courseId()));
    const byUnit = new Map<string, AccountingItem>();
    for (const item of equippedItems) {
      for (const id of unitIds(item)) byUnit.set(id, item);
    }
    const spare = spareUnits(layout, byUnit);
    this.i18n.lang();
    return BAG_ROWS.map(row => {
      const section = this.sectionOfScope(row);
      return {
        row,
        section,
        freeLabel: this.i18n.t('accounting.inventory.emptySlot', {
          scope: this.i18n.t(section.labelKey),
        }),
        cells: layout[row].map(id => {
          const item = id === null ? null : (byUnit.get(id) ?? null);
          const isSpare = id !== null && spare.has(id);
          const name = item?.name ?? '';
          const label = isSpare
            ? this.i18n.t('accounting.inventory.spareSlot', { slot: name })
            : name;
          return { item, spare: isSpare, label };
        }),
      };
    });
  });
  protected readonly equippedCount = computed(() => countUnits(this.course().equippedItems));
  protected readonly reservedCount = computed(() => countUnits(this.course().reservedItems));

  /** How a scope is named; an unknown scope reads as the last, "other" one. */
  private sectionOfScope(scope: string): ItemScopeSection {
    return (
      ITEM_SCOPE_SECTIONS.find(section => section.scope === scope) ??
      ITEM_SCOPE_SECTIONS[ITEM_SCOPE_SECTIONS.length - 1]
    );
  }
}
