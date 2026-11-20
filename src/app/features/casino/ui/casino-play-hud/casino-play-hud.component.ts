import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCoinCounter,
  GenericCoinDelta,
  GenericConfirmModal,
  GenericDataList,
  GenericDrawer,
  GenericIcon,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTableSeparator,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  hasConfig,
  roomFacts,
  roomRuleGroups,
  rouletteBetRows,
} from '../../data-access/casino-room-detail';
import { enumKey, unitAmount } from '../../data-access/casino-room-display';
import { roomFormFrom } from '../../data-access/casino-room-form';
import { roomReading } from '../../data-access/casino-room-reading';
import { CasinoRoom } from '../../data-access/casino.models';

/**
 * In-game HUD shown above the 3D casino table: room name, live chip balance (`GenericCoinCounter`),
 * last delta (`GenericCoinDelta`), a rules drawer reusing the room-detail helpers, and the
 * cash-out trigger with confirmation modal.
 */
@Component({
  selector: 'app-casino-play-hud',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCoinCounter,
    GenericCoinDelta,
    GenericConfirmModal,
    GenericDataList,
    GenericDrawer,
    GenericIcon,
    GenericTable,
    GenericTableCell,
    GenericTableSeparator,
    GenericTitle,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './casino-play-hud.component.html',
  styleUrl: './casino-play-hud.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoPlayHudComponent {
  private readonly i18n = inject(I18nPort);

  readonly room = input.required<CasinoRoom>();
  readonly chips = input.required<number>();
  readonly lastDelta = input<number | null>(null);
  readonly cashingOut = input(false);
  readonly canCashOut = input(true);
  readonly courseName = input('');
  /** Set to false when embedded inside a page header that already displays the room title. */
  readonly showIdentity = input(true);

  readonly cashOut = output<void>();
  /** True while the rules drawer or the cash-out confirmation covers the table. */
  readonly dialogOpenChange = output<boolean>();

  protected readonly rulesOpen = signal(false);
  protected readonly confirmCashOutOpen = signal(false);

  constructor() {
    effect(() => this.dialogOpenChange.emit(this.rulesOpen() || this.confirmCashOutOpen()));
  }

  protected readonly gameKey = computed(() => enumKey(this.room().game));
  protected readonly locale = computed(() => this.i18n.locale());

  protected readonly reading = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return hasConfig(room) ? roomReading(roomFormFrom(room), this.i18n).join(' ') : '';
  });

  protected readonly facts = computed(() => {
    this.i18n.lang();
    return roomFacts(this.room(), this.i18n, false).map(fact => ({
      label: fact.label,
      value: fact.note ? `${fact.value} (${fact.note})` : fact.value,
    }));
  });

  protected readonly ruleGroups = computed(() => {
    this.i18n.lang();
    return roomRuleGroups(this.room(), this.i18n);
  });

  protected readonly betRows = computed((): GenericTableRow[] => {
    this.i18n.lang();
    return rouletteBetRows(this.room(), this.i18n);
  });

  protected readonly betColumns = computed((): GenericTableColumn[] => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('casino.detail.columnType') },
      { key: 'payout', header: this.i18n.t('casino.detail.columnPayout'), align: 'right' },
      { key: 'cap', header: this.i18n.t('casino.detail.columnCap'), align: 'right' },
    ];
  });

  protected readonly isSeparatorRow = (row: GenericTableRow): boolean => row['group'] != null;

  protected readonly cashOutMessage = computed(() => {
    this.i18n.lang();
    const amount = this.chips();
    if (amount <= 0) return this.i18n.t('casino.play.hud.cashOutEmptyMessage');
    return this.i18n.t('casino.play.hud.cashOutMessage', {
      chips: unitAmount(this.i18n, 'chip', amount),
      coins: unitAmount(this.i18n, 'coin', amount),
    });
  });

  protected openRules(): void {
    this.rulesOpen.set(true);
  }

  protected askCashOut(): void {
    if (this.cashingOut() || !this.canCashOut()) return;
    this.confirmCashOutOpen.set(true);
  }

  protected closeCashOut(): void {
    this.confirmCashOutOpen.set(false);
  }

  protected confirmCashOut(): void {
    this.confirmCashOutOpen.set(false);
    this.cashOut.emit();
  }
}
