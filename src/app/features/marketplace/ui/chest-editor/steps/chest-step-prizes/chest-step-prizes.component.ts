import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericItemIcon,
  GenericOfferCard,
  GenericOfferFact,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../../../core/utils/persisted-view-mode.util';
import { CodeFieldDirective } from '../../../../../../core/ui/code-field/code-field.directive';
import { ItemType } from '../../../../data-access/catalog-manage.models';
import { CHEST_COIN_PRIZES_ENABLED } from '../../../../data-access/chest-coin-prizes.flag';
import { CHEST_XP_PRIZES_ENABLED } from '../../../../data-access/chest-xp-prizes.flag';
import {
  ChestEditorFormValue,
  MAX_CHEST_PRIZES,
  parseChestCoinAmount,
  parseChestXpAmount,
  validateChestPrizesStep,
} from '../../../../data-access/chest-editor-form';
import {
  CHEST_PRIZE_BLOCK_KEYS,
  ChestOfferOption,
} from '../../../../data-access/chest-prize-offers';
import { CHEST_RARITIES, ChestRarity, suggestRarity } from '../../../../data-access/chest.models';
import { DIGIT_CHAR, MARKET_FIELD_LENGTH } from '../../../../data-access/market-input-limits';
import { CatalogOfferView } from '../../../catalog-offer/catalog-offer-view';
import { chestRarityLabelKey } from '../../../chest-rarity';
import { ItemArtComponent } from '../../../item-art/item-art.component';
import { ManageMarketFrameComponent } from '../../../manage-market-frame/manage-market-frame.component';
import { CHEST_EDITOR_HELP_TOPICS } from '../../chest-editor-help';
import { foldText } from '../../../../../../core/utils/fold-text';

/** An XP prize the professor adds: its amount and the rarity picked for it (DEC-033). */
export interface ChestXpPrizeChoice {
  readonly amount: number;
  readonly rarity: ChestRarity;
}

/** One course offer of the prize grid: the prize rule and the catalog card. */
export interface ChestPickerOffer {
  readonly option: ChestOfferOption;
  readonly view: CatalogOfferView;
}

/** One card of the grid, resolved for the current editor state. */
interface ChestPickerCard {
  readonly offer: ChestPickerOffer;
  /** How many prizes of the chest come from this offer. */
  readonly count: number;
  readonly hint: string;
  readonly facts: GenericOfferFact[];
  /** Neither added nor removed: blocked, or the chest is full. */
  readonly locked: boolean;
  /** Shown as not pickable: a blocked offer, unless its saved prize keeps a valid copy. */
  readonly blocked: boolean;
}

/** Offers per page: six fit the grid without page scroll at 1366×768 (US-14145 CA3). */
export const CHEST_PRIZE_PAGE_SIZE = 6;

/** Cards or list, remembered per browser like the other lists of the market. */
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.chestPrizes';

const ITEM_TYPES: readonly ItemType[] = ['LIFE', 'SHIELD', 'BOOST_XP', 'BOOST_COINS'];

let nextKeysHintId = 0;
/**
 * Step 2 (Premios) of the chest editor wizard (Taiga #14154).
 * A grid of the course offers, filtered by type and name and paginated on the client: a click adds
 * the offer as a prize and another takes it out. Offers that cannot be prizes stay visible, with
 * the reason (US-14145 BDD 2). A published or deactivated chest shows no grid: its prizes are fixed.
 */
@Component({
  selector: 'app-chest-step-prizes',
  standalone: true,
  imports: [
    CodeFieldDirective,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericItemIcon,
    GenericOfferCard,
    GenericPagination,
    GenericRadioGroup,
    GenericSearchField,
    GenericSelect,
    GenericViewToggle,
    HelpHintComponent,
    ManageMarketFrameComponent,
    RouterLink,
    TPipe,
    ItemArtComponent,
  ],
  templateUrl: './chest-step-prizes.component.html',
  styleUrl: './chest-step-prizes.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestStepPrizesComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly maxPrizes = MAX_CHEST_PRIZES;
  protected readonly pageSize = CHEST_PRIZE_PAGE_SIZE;
  /** Whether the professor can add coins prizes (DEC-035 H6). */
  protected readonly coinPrizesEnabled = inject(CHEST_COIN_PRIZES_ENABLED);
  protected readonly coinAmountLength = MARKET_FIELD_LENGTH.chestCoinPrize;
  /** Whether the professor can add XP prizes (DEC-033). */
  protected readonly xpPrizesEnabled = inject(CHEST_XP_PRIZES_ENABLED);
  protected readonly xpAmountLength = MARKET_FIELD_LENGTH.chestXpPrize;
  protected readonly digitChar = DIGIT_CHAR;
  protected readonly help = CHEST_EDITOR_HELP_TOPICS;
  /** The line that tells a keyboard how to go through the grid, read with each button. */
  protected readonly keysHintId = `chest-prize-keys-${nextKeysHintId++}`;

  readonly form = input.required<ChestEditorFormValue>();
  readonly offers = input<readonly ChestPickerOffer[]>([]);
  /** Names of the saved prizes that cannot stay in the chest. */
  readonly blockedPrizeNames = input<readonly string[]>([]);
  /**
   * Offers whose saved prize keeps a valid copy (DEC-032): the prize stays even when the offer
   * cannot be picked anew today.
   */
  readonly keptOfferIds = input<ReadonlySet<number>>(new Set());
  readonly isFrozen = input(false);
  readonly touched = input(false);
  /** Where the professor creates an offer when the course has none to give. */
  readonly createOfferLink = input<readonly (string | number)[] | null>(null);

  /** The professor adds or takes out an offer. */
  readonly offerToggled = output<number>();
  /** The professor adds a coins prize, of this amount. */
  readonly coinsPrizeAdded = output<number>();
  /** The professor adds an XP prize, of this amount and in this rarity. */
  readonly xpPrizeAdded = output<ChestXpPrizeChoice>();

  /** What the professor typed in the coins amount, kept until it is added. */
  readonly coinAmount = signal('');
  /** Set when "Agregar" finds the amount invalid, so its error shows. */
  private readonly coinAmountTried = signal(false);

  protected readonly parsedCoinAmount = computed(() => parseChestCoinAmount(this.coinAmount()));

  protected readonly coinAmountError = computed(() =>
    this.parsedCoinAmount() == null && (this.coinAmountTried() || this.coinAmount().trim() !== '')
      ? this.i18n.t('marketplace.chests.manage.form.coinAmountError')
      : '',
  );

  /** "Rareza sugerida" of the typed amount at the current price, as an offer card shows it. */
  protected readonly coinAmountHint = computed(() => {
    const amount = this.parsedCoinAmount();
    const price = Number(this.form().coinPrice);
    return amount != null && Number.isInteger(price) && price > 0
      ? this.i18n.t('marketplace.chests.editor.prizes.suggested', {
          rarity: this.i18n.t(chestRarityLabelKey(suggestRarity(amount, price))),
        })
      : this.i18n.t('marketplace.chests.manage.form.coinAmountHint');
  });

  /** What the professor typed in the XP amount, kept until it is added. */
  readonly xpAmount = signal('');
  /**
   * Rarity picked for the XP prize, `''` until one is picked. XP has no coin value, so nothing can
   * be suggested: the professor always picks it (DEC-031).
   */
  readonly xpRarity = signal<ChestRarity | ''>('');
  /** Set when "Agregar XP" finds the amount or the rarity missing, so their errors show. */
  private readonly xpTried = signal(false);

  protected readonly parsedXpAmount = computed(() => parseChestXpAmount(this.xpAmount()));

  protected readonly xpAmountError = computed(() =>
    this.parsedXpAmount() == null && (this.xpTried() || this.xpAmount().trim() !== '')
      ? this.i18n.t('marketplace.chests.manage.form.xpAmountError')
      : '',
  );

  protected readonly xpRarityError = computed(() =>
    this.xpTried() && this.xpRarity() === ''
      ? this.i18n.t('marketplace.chests.editor.prizes.xp.rarityRequired')
      : '',
  );

  protected readonly rarityOptions = computed<GenericSelectOption[]>(() =>
    CHEST_RARITIES.map(rarity => ({
      value: rarity,
      label: this.i18n.t(chestRarityLabelKey(rarity)),
    })),
  );

  readonly search = signal('');
  /** Item type the grid shows, or `''` for every type. */
  readonly typeFilter = signal('');
  readonly page = signal(0);
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(VIEW_STORAGE_KEY, 'cards'));

  protected readonly error = computed<string>(() =>
    this.touched()
      ? (validateChestPrizesStep(this.form(), this.blockedPrizeNames(), this.i18n).prizes ?? '')
      : '',
  );

  protected readonly full = computed(() => this.form().prizes.length >= MAX_CHEST_PRIZES);

  protected readonly hasEligible = computed(() =>
    this.offers().some(offer => offer.option.blockedReason == null),
  );

  protected readonly typeOptions = computed<GenericRadioOption[]>(() => [
    { value: '', label: this.i18n.t('marketplace.chests.editor.prizes.typeAll') },
    ...ITEM_TYPES.map(type => ({
      value: type,
      label: this.i18n.t(`marketplace.chests.editor.prizes.types.${type}`),
    })),
  ]);

  private readonly filtered = computed<readonly ChestPickerOffer[]>(() => {
    const type = this.typeFilter();
    const query = foldText(this.search());
    return this.offers().filter(
      offer =>
        (!type || offer.option.itemType === type) &&
        (!query || foldText(offer.option.name).includes(query)),
    );
  });

  protected readonly total = computed(() => this.filtered().length);

  private readonly counts = computed<ReadonlyMap<number, number>>(() => {
    const counts = new Map<number, number>();
    for (const prize of this.form().prizes) {
      if (prize.sourceOfferId != null) {
        counts.set(prize.sourceOfferId, (counts.get(prize.sourceOfferId) ?? 0) + 1);
      }
    }
    return counts;
  });

  protected readonly cards = computed<readonly ChestPickerCard[]>(() => {
    const start = this.page() * CHEST_PRIZE_PAGE_SIZE;
    return this.filtered()
      .slice(start, start + CHEST_PRIZE_PAGE_SIZE)
      .map(offer => this.cardOf(offer));
  });

  /** Offer whose button the keyboard was last on in the grid. */
  protected readonly activeOfferId = signal<number | null>(null);

  /**
   * The one button of the grid that Tab reaches: the last one the keyboard was on while it is on
   * the page and enabled, else the first enabled one.
   */
  protected readonly tabStopId = computed<number | null>(() => {
    const enabled = this.cards().filter(card => !card.locked);
    const active = this.activeOfferId();
    return (
      enabled.find(card => card.offer.option.id === active)?.offer.option.id ??
      enabled[0]?.offer.option.id ??
      null
    );
  });

  constructor() {
    // A search or a filter that leaves fewer pages brings the grid back to the last one.
    effect(() => {
      const pages = Math.max(1, Math.ceil(this.total() / CHEST_PRIZE_PAGE_SIZE));
      if (this.page() > pages - 1) this.page.set(pages - 1);
    });
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.page.set(0);
  }

  onTypeFilter(value: string | null | undefined): void {
    this.typeFilter.set(value ?? '');
    this.page.set(0);
  }

  /** Clears the search and the type, and moves the focus to the search: the button goes away. */
  clearFilters(): void {
    this.search.set('');
    this.typeFilter.set('');
    this.page.set(0);
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>('generic-search-field input')?.focus(),
      { injector: this.injector },
    );
  }

  protected onCoinAmountChange(value: string): void {
    this.coinAmount.set(value);
    this.coinAmountTried.set(false);
  }

  /** Adds the typed amount as a coins prize and clears the field; an invalid one shows its error. */
  protected addCoins(): void {
    if (this.isFrozen() || this.full()) return;
    const amount = this.parsedCoinAmount();
    if (amount == null) {
      this.coinAmountTried.set(true);
      return;
    }
    this.coinsPrizeAdded.emit(amount);
    this.coinAmount.set('');
    this.coinAmountTried.set(false);
  }

  protected onXpAmountChange(value: string): void {
    this.xpAmount.set(value);
    this.xpTried.set(false);
  }

  protected onXpRarityChange(value: string): void {
    this.xpRarity.set(CHEST_RARITIES.find(rarity => rarity === value) ?? '');
  }

  /**
   * Adds the typed amount as an XP prize in the picked rarity and clears both fields; a missing
   * amount or rarity shows its error instead.
   */
  protected addXp(): void {
    if (this.isFrozen() || this.full()) return;
    const amount = this.parsedXpAmount();
    const rarity = this.xpRarity();
    if (amount == null || rarity === '') {
      this.xpTried.set(true);
      return;
    }
    this.xpPrizeAdded.emit({ amount, rarity });
    this.xpAmount.set('');
    this.xpRarity.set('');
    this.xpTried.set(false);
  }

  protected toggle(card: ChestPickerCard): void {
    if (this.isFrozen() || card.locked) return;
    this.offerToggled.emit(card.offer.option.id);
  }

  protected toggleLabel(card: ChestPickerCard): string {
    return this.i18n.t(
      card.count > 0
        ? 'marketplace.chests.editor.prizes.removeAria'
        : 'marketplace.chests.editor.prizes.addAria',
      { name: card.offer.option.name },
    );
  }

  /**
   * Arrow keys in the grid (#14228): ← and → go to the offer before or after, ↑ and ↓ to the one in
   * the row above or below, Home and End to the first and the last. A disabled offer is skipped,
   * and at an end the focus stays. Enter and Space are the button's own.
   */
  protected gridKeydown(event: KeyboardEvent): void {
    const from = event.currentTarget as HTMLButtonElement;
    const buttons = Array.from(
      from.closest('ul')?.querySelectorAll<HTMLButtonElement>('button[data-offer]') ?? [],
    );
    const index = buttons.indexOf(from);
    const columns = this.viewMode() === 'list' ? 1 : gridColumns(buttons);
    const moves: Readonly<Record<string, number>> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
    };
    let target: HTMLButtonElement | undefined;
    if (event.key === 'Home') target = buttons.find(button => !button.disabled);
    else if (event.key === 'End') target = [...buttons].reverse().find(button => !button.disabled);
    else if (moves[event.key] !== undefined) {
      const step = moves[event.key];
      for (let next = index + step; next >= 0 && next < buttons.length; next += step) {
        if (!buttons[next].disabled) {
          target = buttons[next];
          break;
        }
      }
    } else return;
    event.preventDefault();
    target?.focus();
  }

  protected onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
    persistViewMode(VIEW_STORAGE_KEY, mode);
  }

  private cardOf(offer: ChestPickerOffer): ChestPickerCard {
    const count = this.counts().get(offer.option.id) ?? 0;
    const blocked = offer.option.blockedReason;
    const facts: GenericOfferFact[] = [offer.view.stock];
    const kept = blocked != null && count > 0 && this.keptOfferIds().has(offer.option.id);
    const hint = kept
      ? this.i18n.t('marketplace.chests.editor.prizes.keptCopy')
      : blocked
        ? this.i18n.t('marketplace.chests.editor.prizes.blocked', {
            reason: this.i18n.t(CHEST_PRIZE_BLOCK_KEYS[blocked]),
          })
        : count > 1
          ? this.i18n.t('marketplace.chests.editor.prizes.repeated', { count })
          : '';
    // A blocked offer that is already a prize can still be taken out.
    const locked = count === 0 && (blocked != null || this.full());
    return { offer, count, hint, facts, locked, blocked: blocked != null && !kept };
  }
}

/** How many offers sit in each row of the grid: those on the same line as the first one. */
function gridColumns(buttons: readonly HTMLElement[]): number {
  const cells = buttons.map(button => button.closest('li') ?? button);
  const top = cells[0]?.getBoundingClientRect().top;
  const sameRow = cells.filter(cell => cell.getBoundingClientRect().top === top).length;
  return Math.max(1, sameRow);
}
