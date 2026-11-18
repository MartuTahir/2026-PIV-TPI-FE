import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
} from '@angular/core';

import { GenericButtonStyle, GenericItemIcon, GenericItemTile } from '@2026-p4-fe/ui';

import { goesIntoExams } from '../../data-access/accounting.models';
import type { AccountingItem } from '../../data-access/accounting.models';
import { tileScope } from '../../data-access/item-art';
import { I18nPort } from '../../../../core/i18n';

/** How long a click waits for a second one, so a double click does not open the popup first. */
export const DOUBLE_CLICK_MS = 300;

/**
 * One item of the inventory: the kit item tile with the pixel-art sprite of the item, its scope
 * marker and the units. The charges left of a multi-use item go in its accessible name, not on
 * the tile, so they are not read as units. Pressing it picks the item so the view can explain it;
 * a click of the mouse waits a moment for a second one, so a double click (which equips or removes
 * the item) does not open and close the popup on the way. A key press picks it at once.
 * Shared by every inventory view so all of them look the same.
 */
@Component({
  selector: 'app-accounting-item-slot',
  imports: [GenericButtonStyle, GenericItemIcon, GenericItemTile],
  templateUrl: './accounting-item-slot.component.html',
  styleUrl: './accounting-item-slot.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(pointerdown)': 'pointerPress = true',
    '(keydown)': 'pointerPress = false',
    '(dblclick)': 'cancelPick()',
  },
})
export class AccountingItemSlotComponent {
  readonly item = input.required<AccountingItem>();
  /**
   * How the item is drawn: the kit `tile` (the default), the `card` of the available items list
   * (coloured art with its name and uses under it) or the 72px `slot` of an equipped item.
   */
  readonly layout = input<'tile' | 'card' | 'slot'>('tile');
  /** Units on the tile; the kit hides the badge when it is 1. */
  readonly quantity = input(1);
  /** Marks the tile as the item the view is explaining. */
  readonly selected = input(false);
  /** The unit is in use in a challenge: its accessible name says so. */
  readonly inUse = input(false);
  /** Emitted when the tile is pressed: at once with a key, after the double-click wait with the mouse. */
  readonly picked = output<void>();

  /** The last press came from a pointer, so its click may be the first of a double click. */
  protected pointerPress = false;
  /** A mouse click waiting to tell apart a single click from a double one. */
  private pendingPick: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelPick());
  }

  /** A press of the kit tile: a key picks at once, a click waits for a possible second one. */
  protected press(): void {
    if (!this.pointerPress) {
      this.picked.emit();
      return;
    }
    // The second click of a double click: the dblclick that follows cancels the first one.
    if (this.pendingPick !== null) return;
    this.pendingPick = setTimeout(() => {
      this.pendingPick = null;
      this.picked.emit();
    }, DOUBLE_CLICK_MS);
  }

  /** A double click equips or removes the item, so the click before it picks nothing. */
  protected cancelPick(): void {
    if (this.pendingPick !== null) clearTimeout(this.pendingPick);
    this.pendingPick = null;
  }

  private readonly i18n = inject(I18nPort);

  protected readonly scope = computed(() => tileScope(this.item().scope));

  /** Translated scope name, e.g. "Prácticos": the kit marker has a shape and a colour per scope, the name says it too. */
  protected readonly scopeLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`accounting.scopes.${this.item().scope}.label`);
  });

  protected readonly unitsLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.slot.units');
  });

  /** Colour family of the art of a card or slot: one per kind of item the design draws. */
  protected readonly tone = computed((): 'shield' | 'xp' | 'coins' | 'other' => {
    switch (this.item().art.kind) {
      case 'shield':
        return 'shield';
      case 'xp-boost':
        return 'xp';
      case 'coins-boost':
        return 'coins';
      default:
        return 'other';
    }
  });

  /** Line icon the design draws on the art; kinds without one keep the pixel-art sprite. */
  protected readonly glyph = computed((): string | null => {
    switch (this.tone()) {
      case 'shield':
        return 'assets/backpack/shield.svg';
      case 'xp':
        return 'assets/backpack/chart-column.svg';
      case 'coins':
        return 'assets/backpack/coin.svg';
      default:
        return null;
    }
  });

  /** "3 de 3 usos" under the name of a card; items that are not multi-use say nothing. */
  protected readonly usesText = computed((): string | null => {
    const current = this.item();
    this.i18n.lang();
    return current.maxCharges !== undefined && current.remainingUses !== undefined
      ? this.i18n.t('accounting.slot.usesShort', {
          left: current.remainingUses,
          max: current.maxCharges,
        })
      : null;
  });

  /** Charges left of a multi-use item, e.g. `1/2`; `null` for single-use items. */
  readonly charges = computed(() => {
    const current = this.item();
    return (current.maxCharges ?? 1) > 1 && current.remainingUses !== undefined
      ? `${current.remainingUses}/${current.maxCharges}`
      : null;
  });

  /**
   * Accessible name of a card or slot: what the kit tile says, which is the name, the scope and,
   * on the list, the units; the tile of the design draws none of them as text.
   */
  protected readonly cardLabel = computed(() => {
    this.i18n.lang();
    const parts = [this.label(), this.scopeLabel()];
    if (this.layout() === 'card') {
      parts.push(`${this.quantity()} ${this.unitsLabel()}`);
    }
    return parts.join(', ');
  });

  /** The item also goes into exams (Accounting `usable_in_exams`); missing means it does. */
  protected readonly usableInExams = computed(() => goesIntoExams(this.item()));

  /** Letter drawn on the icon of an item that goes into exams. */
  protected readonly examMark = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.slot.examMark');
  });

  /**
   * Name, description, whether it goes into exams, for multi-use items the charges left, and
   * whether it is in use.
   */
  readonly label = computed(() => {
    const current = this.item();
    this.i18n.lang();
    const parts = [current.description ? `${current.name}: ${current.description}` : current.name];
    if (this.usableInExams()) {
      parts.push(this.i18n.t('accounting.slot.usableInExams'));
    }
    const left = this.charges();
    if (left) {
      parts.push(this.i18n.t('accounting.slot.uses', { charges: left }));
    }
    if (this.inUse()) {
      parts.push(this.i18n.t('accounting.slot.inUse'));
    }
    return parts.join(' · ');
  });
}
