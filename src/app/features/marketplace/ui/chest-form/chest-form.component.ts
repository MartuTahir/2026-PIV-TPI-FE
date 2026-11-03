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
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericSelect,
  GenericSelectGroup,
  GenericSelectOption,
  GenericSwitch,
  GenericTextarea,
  ItemIconVariant,
  ItemKind,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CodeFieldDirective } from '../../../../core/ui/code-field/code-field.directive';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  CHEST_RARITIES,
  ChestRarity,
  ChestPrizeRequest,
  ChestRarityWeights,
  ChestRequest,
  ChestResponse,
  ChestWarning,
  DEFAULT_CHEST_RARITY_WEIGHTS,
  formatProbability,
  isCoinsPrize,
  suggestRarity,
} from '../../data-access/chest.models';
import { auctionItemKind } from '../../data-access/auction-manage-view';
import { ApiFieldErrors } from '../../data-access/catalog-manage.service';
import { CHEST_COIN_PRIZES_ENABLED } from '../../data-access/chest-coin-prizes.flag';
import {
  MAX_CHEST_DESCRIPTION_LENGTH,
  MAX_CHEST_NAME_LENGTH,
  MAX_CHEST_PRICE,
} from '../../data-access/chest-editor-form';
import { chestPrizeLabel } from '../../data-access/chest-prize-display';
import {
  DIGIT_CHAR,
  MARKET_FIELD_LENGTH,
  MAX_CHEST_COIN_PRIZE,
  MAX_CHEST_PURCHASE_LIMIT,
  MAX_CHEST_RARITY_WEIGHT,
} from '../../data-access/market-input-limits';
import {
  CHEST_PRIZE_BLOCK_KEYS,
  ChestOfferOption,
  ChestPrizeBlock,
  savedChestPrizeBlock,
} from '../../data-access/chest-prize-offers';
import {
  CHEST_ICON_KINDS,
  CHEST_ICON_NAME_KEYS,
  chestIconOf,
  chestVariantForShape,
  pickableChestVariants,
} from '../../data-access/chest-icon';
import { ChestWarningPrize, chestWarningText } from '../../data-access/chest-warning.text';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { chestRarityClass, chestRarityLabelKey, chestRarityTone } from '../chest-rarity';
import { ItemIconPickerComponent } from '../item-icon-picker/item-icon-picker.component';

/**
 * Form model for one prize entry during editing. An `ITEM` row picks an offer (`sourceOfferId`);
 * a `COINS` row types its `coinAmount` and has no offer (DEC-035 H6).
 */
export interface PrizeFormEntry {
  readonly id: number; // local unique id for track
  /** `ITEM` when omitted, as the rows built before coins prizes. */
  readonly kind?: 'ITEM' | 'COINS';
  sourceOfferId: number | null;
  coinAmount?: number | null;
  rarity: ChestRarity;
  suggestedRarity: ChestRarity | null;
  isCustomRarity: boolean;
}

let nextPrizeId = 1;

/** Whether a row is a coins prize. */
function isCoinsEntry(entry: PrizeFormEntry): boolean {
  return entry.kind === 'COINS';
}

/** Whether a row is sent: a coins row always, an item row once it has its offer. */
function isSentEntry(entry: PrizeFormEntry): boolean {
  return isCoinsEntry(entry) || entry.sourceOfferId != null;
}

/** Whether a coins amount is a whole number the market accepts (1 to `MAX_CHEST_COIN_PRIZE`). */
function isValidCoinAmount(amount: number | null | undefined): amount is number {
  return (
    amount != null && Number.isInteger(amount) && amount >= 1 && amount <= MAX_CHEST_COIN_PRIZE
  );
}

/**
 * Reusable presentational form for creating and editing course chests (US-12002).
 */
@Component({
  selector: 'app-chest-form',
  standalone: true,
  imports: [
    HelpHintComponent,
    CodeFieldDirective,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericSelect,
    GenericSwitch,
    GenericTextarea,
    ItemIconPickerComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './chest-form.component.html',
  styleUrl: './chest-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestFormComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly iconKinds = CHEST_ICON_KINDS;
  protected readonly iconNameKeys = CHEST_ICON_NAME_KEYS;
  /** Whether the professor can add coins prizes; saved ones show either way. */
  protected readonly coinPrizesEnabled = inject(CHEST_COIN_PRIZES_ENABLED);

  readonly courseId = input.required<string>();
  readonly initialChest = input<ChestResponse | null>(null);
  readonly availableOffers = input<readonly ChestOfferOption[]>([]);
  /** Where the professor creates an offer when the catalog has none to give as a prize. */
  readonly createOfferLink = input<readonly (string | number)[] | null>(null);
  readonly submitting = input(false);
  readonly serverErrors = input<ApiFieldErrors>({});
  readonly serverWarnings = input<readonly ChestWarning[]>([]);

  private readonly dismissedServerErrors = signal<ApiFieldErrors | null>(null);
  private readonly activeServerErrors = computed(() =>
    this.serverErrors() === this.dismissedServerErrors() ? {} : this.serverErrors(),
  );

  readonly save = output<ChestRequest>();
  readonly cancelled = output<void>();

  // Form Fields
  readonly name = signal('');
  readonly description = signal('');
  readonly coinPrice = signal<number | null>(null);
  readonly showProbabilities = signal(true);
  readonly iconShape = signal(1);
  readonly iconVariant = signal<ItemIconVariant>('default');
  protected readonly iconVariants = computed(() => pickableChestVariants(this.iconShape()));

  // Rarity weights
  readonly weightCommon = signal(DEFAULT_CHEST_RARITY_WEIGHTS.common);
  readonly weightRare = signal(DEFAULT_CHEST_RARITY_WEIGHTS.rare);
  readonly weightEpic = signal(DEFAULT_CHEST_RARITY_WEIGHTS.epic);
  readonly weightLegendary = signal(DEFAULT_CHEST_RARITY_WEIGHTS.legendary);

  // Purchase limit
  readonly limitEnabled = signal(false);
  readonly limitMax = signal<number | null>(null);
  readonly limitPeriod = signal<'DAY' | 'WEEK' | 'COHORT'>('DAY');

  // Prizes
  readonly prizes = signal<PrizeFormEntry[]>([]);

  // Touched states for local validation
  readonly nameTouched = signal(false);
  readonly priceTouched = signal(false);
  readonly submitted = signal(false);

  readonly limitMaxError = computed(() => {
    const max = this.limitMax();
    if (
      this.limitEnabled() &&
      this.submitted() &&
      (max == null || !Number.isInteger(max) || max <= 0 || max > MAX_CHEST_PURCHASE_LIMIT)
    ) {
      return this.i18n.t('marketplace.chests.manage.form.limitMaxError');
    }
    return '';
  });

  /** Whether weights and prizes are frozen because the chest is PUBLISHED or DEACTIVATED. */
  readonly isFrozen = computed(() => {
    const status = this.initialChest()?.status;
    return status === 'PUBLISHED' || status === 'DEACTIVATED';
  });

  /** Whether the user has made changes to the form. */
  readonly isDirty = signal(false);

  // Options for period select
  protected readonly periodOptions = computed<GenericSelectOption[]>(() => [
    { value: 'DAY', label: this.i18n.t('marketplace.chests.manage.period.DAY') },
    { value: 'WEEK', label: this.i18n.t('marketplace.chests.manage.period.WEEK') },
    { value: 'COHORT', label: this.i18n.t('marketplace.chests.manage.period.COHORT') },
  ]);

  // Options for rarity select
  protected readonly rarityOptions = computed<GenericSelectOption[]>(() =>
    CHEST_RARITIES.map(r => ({
      value: r,
      label: this.i18n.t(chestRarityLabelKey(r)),
    })),
  );

  // Options for offer select
  protected readonly offerSelectOptions = computed<GenericSelectOption[]>(() =>
    this.availableOffers()
      .filter(o => !o.blockedReason)
      .map(o => ({ value: String(o.id), label: this.offerOptionLabel(o) })),
  );

  /**
   * Sprite of each offer a prize row can show, by offer id: today's offers and the saved prizes.
   * Coins prizes have no offer, so they are not keyed here.
   */
  protected readonly prizeKinds = computed(() => {
    const kinds = new Map<number, ItemKind>();
    for (const prize of this.initialChest()?.prizes ?? []) {
      if (isCoinsPrize(prize)) continue;
      kinds.set(prize.sourceOfferId, auctionItemKind(prize.itemType ?? undefined));
    }
    for (const offer of this.availableOffers())
      kinds.set(offer.id, auctionItemKind(offer.itemType));
    return kinds;
  });

  /** Whether some prize row is coins, so the first column names prizes, not offers. */
  protected readonly hasCoinsPrize = computed(() => this.prizes().some(isCoinsEntry));

  /** Whether the course has at least one offer that can be a prize. */
  protected readonly hasEligibleOffers = computed(() => this.offerSelectOptions().length > 0);

  /**
   * Prizes of the saved chest by their offer: their saved name and whether their saved copy
   * has to be replaced. The copy, not the offer as it is today, is what the chest delivers.
   * Coins prizes have no offer, so they are not keyed here.
   */
  private readonly savedPrizes = computed(() => {
    const saved = new Map<number, { name: string; block: ChestPrizeBlock | null }>();
    for (const prize of this.initialChest()?.prizes ?? []) {
      if (isCoinsPrize(prize)) continue;
      saved.set(prize.sourceOfferId, { name: prize.name, block: savedChestPrizeBlock(prize) });
    }
    return saved;
  });

  /**
   * Options that cannot be picked anew, disabled (US-14145 BDD 2): offers that cannot be prizes,
   * with their reason, and saved prizes whose offer can no longer be picked or left the catalog.
   * Those stay listed under their saved name, so the form neither loses nor blanks them.
   */
  private readonly blockedOfferOptions = computed<GenericSelectOption[]>(() => {
    const saved = this.savedPrizes();
    const blockedLabel = (option: string, reason: ChestPrizeBlock): string =>
      this.i18n.t('marketplace.chests.prizeOffers.blockedOption', {
        option,
        reason: this.i18n.t(CHEST_PRIZE_BLOCK_KEYS[reason]),
      });
    const savedLabel = (prize: { name: string; block: ChestPrizeBlock | null }): string =>
      prize.block
        ? blockedLabel(prize.name, prize.block)
        : this.i18n.t('marketplace.chests.prizeOffers.keptOption', { name: prize.name });
    const listed = new Set(this.availableOffers().map(o => o.id));
    return [
      ...this.availableOffers()
        .filter(o => o.blockedReason)
        .map(o => {
          const prize = saved.get(o.id);
          return {
            value: String(o.id),
            label: prize
              ? savedLabel(prize)
              : blockedLabel(this.offerOptionLabel(o), o.blockedReason!),
            disabled: true,
          };
        }),
      ...[...saved]
        .filter(([id]) => !listed.has(id))
        .map(([id, prize]) => ({ value: String(id), label: savedLabel(prize), disabled: true })),
    ];
  });

  /** Both groups when some offer cannot be picked; empty means the flat option list. */
  protected readonly offerSelectGroups = computed<GenericSelectGroup[]>(() => {
    const blocked = this.blockedOfferOptions();
    if (blocked.length === 0) return [];
    return [
      ...(this.hasEligibleOffers()
        ? [
            {
              label: this.i18n.t('marketplace.chests.prizeOffers.groups.available'),
              options: this.offerSelectOptions(),
            },
          ]
        : []),
      { label: this.i18n.t('marketplace.chests.prizeOffers.groups.blocked'), options: blocked },
    ];
  });

  /**
   * Position of each sent prize row in the request, by its local id: item rows without an offer
   * are not sent, so the market's `prizes[i]` counts only the others.
   */
  private readonly sentPositions = computed(() => {
    const positions = new Map<number, number>();
    for (const p of this.prizes()) {
      if (isSentEntry(p)) positions.set(p.id, positions.size);
    }
    return positions;
  });

  /** Server error of a sent prize row for one field, in either case of the wire name. */
  private serverPrizeError(entryId: number, snake: string, camel: string): boolean {
    const index = this.sentPositions().get(entryId);
    if (index == null) return false;
    const server = this.activeServerErrors();
    return Boolean(server[`prizes[${index}].${snake}`] || server[`prizes[${index}].${camel}`]);
  }

  /**
   * Error of each item prize row, by its local id: the offer the market refused on the last save
   * (`prizes[i].source_offer_id`, `i` counting only the prizes sent), or, while prizes can
   * change, a prize that cannot be one: a saved prize by its saved copy, any other by its
   * offer. Never the backend text. Coins rows have their own errors ({@link coinAmountErrors}).
   */
  protected readonly prizeOfferErrors = computed<Record<number, string>>(() => {
    const errors: Record<number, string> = {};
    const blocked = new Map<number, ChestPrizeBlock | null>();
    for (const o of this.availableOffers()) {
      if (o.blockedReason) blocked.set(o.id, o.blockedReason);
    }
    // A saved prize keeps its copy when the draft is saved again (ChestPrizeMerger).
    for (const [id, prize] of this.savedPrizes()) blocked.set(id, prize.block);
    const frozen = this.isFrozen();
    for (const p of this.prizes()) {
      if (isCoinsEntry(p) || p.sourceOfferId == null) continue;
      if (this.serverPrizeError(p.id, 'source_offer_id', 'sourceOfferId')) {
        errors[p.id] = this.i18n.t('marketplace.chests.prizeOffers.rowError.rejected');
        continue;
      }
      if (frozen) continue;
      const reason = blocked.get(p.sourceOfferId);
      if (reason) {
        errors[p.id] = this.i18n.t('marketplace.chests.prizeOffers.rowError.blocked', {
          reason: this.i18n.t(CHEST_PRIZE_BLOCK_KEYS[reason]),
        });
      }
    }
    return errors;
  });

  /**
   * Error of each coins prize row, by its local id: the market turning coins prizes down while
   * its flag is off (`prizes[i].reward_kind`), the amount it refused (`prizes[i].coin_amount`),
   * or, while prizes can change, an amount that is missing or out of range. Never the backend
   * text.
   */
  protected readonly coinAmountErrors = computed<Record<number, string>>(() => {
    const errors: Record<number, string> = {};
    const frozen = this.isFrozen();
    const submitted = this.submitted();
    for (const p of this.prizes()) {
      if (!isCoinsEntry(p)) continue;
      if (this.serverPrizeError(p.id, 'reward_kind', 'rewardKind')) {
        errors[p.id] = this.i18n.t('marketplace.chests.manage.form.coinsUnavailable');
      } else if (
        this.serverPrizeError(p.id, 'coin_amount', 'coinAmount') ||
        (!frozen && !isValidCoinAmount(p.coinAmount) && (submitted || p.coinAmount != null))
      ) {
        errors[p.id] = this.i18n.t('marketplace.chests.manage.form.coinAmountError');
      }
    }
    return errors;
  });

  /**
   * Server warnings in the professor's own words. A prize position is its index in the form
   * list, as in the request; an item is named by its offer, or by the saved chest, and coins by
   * their amount.
   */
  protected readonly warningTexts = computed(() => {
    const offers = this.availableOffers();
    const saved = this.initialChest()?.prizes ?? [];
    const prizes: ChestWarningPrize[] = this.prizes().map((p, position) => ({
      position,
      rarity: p.rarity,
      name: isCoinsEntry(p)
        ? chestPrizeLabel({ rewardKind: 'COINS', coinAmount: p.coinAmount }, '', this.i18n)
        : (offers.find(o => o.id === p.sourceOfferId)?.name ??
          saved.find(s => !isCoinsPrize(s) && s.sourceOfferId === p.sourceOfferId)?.name ??
          ''),
    }));
    return this.serverWarnings().map(w => chestWarningText(w, prizes, this.i18n));
  });

  // Expose String to template
  protected readonly String = String;

  protected readonly isCoinsEntry = isCoinsEntry;

  protected readonly fieldLength = MARKET_FIELD_LENGTH;
  protected readonly digitChar = DIGIT_CHAR;
  protected readonly maxNameLength = MAX_CHEST_NAME_LENGTH;
  protected readonly maxDescriptionLength = MAX_CHEST_DESCRIPTION_LENGTH;

  // Field errors: merge serverErrors with client validation
  readonly nameError = computed(() => {
    const server = this.activeServerErrors()['name'];
    if (server) return server;
    if ((this.nameTouched() || this.submitted()) && !this.name().trim()) {
      return this.i18n.t('marketplace.manage.requiredField');
    }
    if (this.name().length > MAX_CHEST_NAME_LENGTH) {
      return this.i18n.t('marketplace.chests.editor.errors.nameTooLong');
    }
    return '';
  });

  readonly priceError = computed(() => {
    const server =
      this.activeServerErrors()['coinPrice'] || this.activeServerErrors()['coin_price'];
    if (server) return server;
    if (this.priceTouched() || this.submitted()) {
      const p = this.coinPrice();
      if (p == null || p <= 0) {
        return this.i18n.t('marketplace.manage.requiredField');
      }
      if (p > MAX_CHEST_PRICE) {
        return this.i18n.t('marketplace.chests.editor.errors.priceRange');
      }
    }
    return '';
  });

  readonly prizesError = computed(() => {
    const server = this.activeServerErrors()['prizes'];
    if (server) return server;
    if (this.submitted() && !this.prizes().some(isSentEntry)) {
      return this.i18n.t('marketplace.chests.manage.form.noPrizesError');
    }
    return '';
  });

  protected readonly weightsError = computed(() => {
    const server =
      this.activeServerErrors()['rarityWeights'] || this.activeServerErrors()['rarity_weights'];
    if (server) return server;
    return '';
  });

  /** Set once a weight loses focus: its range error shows from then on, as on submit. */
  protected readonly weightsTouched = signal(false);

  private readonly hasWeightOverLimit = computed(() =>
    [this.weightCommon(), this.weightRare(), this.weightEpic(), this.weightLegendary()].some(
      weight => weight > MAX_CHEST_RARITY_WEIGHT,
    ),
  );

  protected weightError(weight: number): string {
    return (this.weightsTouched() || this.submitted()) && weight > MAX_CHEST_RARITY_WEIGHT
      ? this.i18n.t('marketplace.chests.manage.form.weightRangeError')
      : '';
  }

  // Calculate live prize probabilities
  protected readonly prizeProbabilities = computed<Record<number, string>>(() => {
    const list = this.prizes();
    const locale = this.i18n.locale();
    const weights: ChestRarityWeights = {
      common: Math.max(0, this.weightCommon() || 0),
      rare: Math.max(0, this.weightRare() || 0),
      epic: Math.max(0, this.weightEpic() || 0),
      legendary: Math.max(0, this.weightLegendary() || 0),
    };

    // Count prizes per rarity
    const counts: Record<ChestRarity, number> = { COMMON: 0, RARE: 0, EPIC: 0, LEGENDARY: 0 };
    for (const p of list) {
      if (isSentEntry(p)) {
        counts[p.rarity]++;
      }
    }

    // Active weight is the sum of weights of rarities that have prizes
    let activeWeight = 0;
    if (counts.COMMON > 0) activeWeight += weights.common;
    if (counts.RARE > 0) activeWeight += weights.rare;
    if (counts.EPIC > 0) activeWeight += weights.epic;
    if (counts.LEGENDARY > 0) activeWeight += weights.legendary;

    const result: Record<number, string> = {};
    if (activeWeight === 0) {
      for (const p of list) {
        result[p.id] = formatProbability(0, locale);
      }
      return result;
    }

    for (const p of list) {
      if (!isSentEntry(p)) {
        result[p.id] = '-';
        continue;
      }
      const rarityWeight =
        p.rarity === 'COMMON'
          ? weights.common
          : p.rarity === 'RARE'
            ? weights.rare
            : p.rarity === 'EPIC'
              ? weights.epic
              : weights.legendary;

      const count = counts[p.rarity];
      const prob = count > 0 ? (rarityWeight / activeWeight / count) * 100 : 0;
      result[p.id] = formatProbability(prob, locale);
    }

    return result;
  });

  constructor() {
    effect(() => {
      const initial = this.initialChest();
      untracked(() => {
        if (!initial) return;
        this.name.set(initial.name);
        this.description.set(initial.description ?? '');
        this.coinPrice.set(initial.coinPrice);
        this.showProbabilities.set(initial.showProbabilities);
        const icon = chestIconOf(initial);
        this.iconShape.set(icon.shape);
        this.iconVariant.set(icon.variant);
        this.weightCommon.set(initial.rarityWeights.common);
        this.weightRare.set(initial.rarityWeights.rare);
        this.weightEpic.set(initial.rarityWeights.epic);
        this.weightLegendary.set(initial.rarityWeights.legendary);
        if (initial.purchaseLimit) {
          this.limitEnabled.set(true);
          this.limitMax.set(initial.purchaseLimit.maxPerStudent);
          this.limitPeriod.set(initial.purchaseLimit.period);
        } else {
          this.limitEnabled.set(false);
        }
        this.prizes.set(
          initial.prizes.map(p => ({
            id: nextPrizeId++,
            ...(isCoinsPrize(p)
              ? { kind: 'COINS' as const, sourceOfferId: null, coinAmount: p.coinAmount ?? null }
              : { kind: 'ITEM' as const, sourceOfferId: p.sourceOfferId }),
            rarity: p.rarity,
            suggestedRarity: p.suggestedRarity,
            isCustomRarity: p.rarity !== p.suggestedRarity,
          })),
        );
        this.isDirty.set(false);
      });
    });
  }

  /** Name and price, plus whether the offer is paused, expired or sold out. */
  private offerOptionLabel(offer: ChestOfferOption): string {
    const option = this.i18n.t('marketplace.chests.manage.form.offerOption', {
      name: offer.name,
      price: offer.coinPrice,
    });
    const notes = [
      offer.state !== 'ACTIVE'
        ? this.i18n.t(`marketplace.chests.prizeOffers.state.${offer.state}`)
        : '',
      offer.soldOut ? this.i18n.t('marketplace.chests.prizeOffers.soldOut') : '',
    ].filter(Boolean);
    return notes.length === 0
      ? option
      : this.i18n.t('marketplace.chests.prizeOffers.optionWithNotes', {
          option,
          notes: notes.join(', '),
        });
  }

  protected markDirty(): void {
    this.isDirty.set(true);
    // Server errors describe the previously submitted configuration.
    this.dismissedServerErrors.set(this.serverErrors());
  }

  protected onIconShapeChange(shape: number): void {
    this.iconShape.set(shape);
    this.iconVariant.update(variant => chestVariantForShape(shape, variant));
    this.markDirty();
  }

  protected onPriceChange(value: string): void {
    this.priceTouched.set(true);
    const parsed = value ? Number.parseInt(value, 10) : null;
    this.coinPrice.set(Number.isNaN(parsed) ? null : parsed);
    this.markDirty();
    this.recalculateSuggestedRarities();
  }

  protected addPrize(): void {
    if (this.isFrozen()) return;
    this.prizes.update(prev => [
      ...prev,
      {
        id: nextPrizeId++,
        kind: 'ITEM',
        sourceOfferId: null,
        rarity: 'COMMON',
        suggestedRarity: null,
        isCustomRarity: false,
      },
    ]);
    this.markDirty();
  }

  /** Adds a coins prize row, whose amount the professor types (DEC-035 H6). */
  protected addCoinsPrize(): void {
    if (this.isFrozen() || !this.coinPrizesEnabled) return;
    this.prizes.update(prev => [
      ...prev,
      {
        id: nextPrizeId++,
        kind: 'COINS',
        sourceOfferId: null,
        coinAmount: null,
        rarity: 'COMMON',
        suggestedRarity: null,
        isCustomRarity: false,
      },
    ]);
    this.markDirty();
  }

  /** Text of a coins row's amount field: empty until the professor types one. */
  protected coinAmountText(entry: PrizeFormEntry): string {
    return entry.coinAmount == null ? '' : String(entry.coinAmount);
  }

  /** Takes the typed amount of a coins row and suggests its rarity as for an offer of that price. */
  protected onCoinAmountChange(entry: PrizeFormEntry, value: string): void {
    if (this.isFrozen()) return;
    const parsed = value ? Number.parseInt(value, 10) : null;
    entry.coinAmount = parsed == null || Number.isNaN(parsed) ? null : parsed;
    this.suggestFor(entry, entry.coinAmount);
    this.prizes.set([...this.prizes()]);
    this.markDirty();
  }

  /**
   * Suggests the rarity of a row worth `value` coins at the current price, the same rule as
   * tpi-market; a custom rarity is kept. Does nothing without a value or a price.
   */
  private suggestFor(entry: PrizeFormEntry, value: number | null | undefined): boolean {
    const price = this.coinPrice();
    if (value == null || value <= 0 || !price || price <= 0) return false;
    const suggested = suggestRarity(value, price);
    entry.suggestedRarity = suggested;
    if (!entry.isCustomRarity) {
      entry.rarity = suggested;
    }
    return true;
  }

  protected removePrize(id: number): void {
    if (this.isFrozen()) return;
    this.prizes.update(prev => prev.filter(p => p.id !== id));
    this.markDirty();
  }

  protected onOfferSelected(entry: PrizeFormEntry, offerIdStr: string): void {
    if (this.isFrozen()) return;
    const offerId = offerIdStr ? Number.parseInt(offerIdStr, 10) : null;
    entry.sourceOfferId = offerId;
    if (offerId != null) {
      this.suggestFor(entry, this.availableOffers().find(o => o.id === offerId)?.coinPrice);
    }
    this.prizes.set([...this.prizes()]);
    this.markDirty();
  }

  protected onRaritySelected(entry: PrizeFormEntry, rarityStr: string): void {
    if (this.isFrozen()) return;
    const rarity = rarityStr as ChestRarity;
    entry.rarity = rarity;
    entry.isCustomRarity = true;
    this.prizes.set([...this.prizes()]);
    this.markDirty();
  }

  private recalculateSuggestedRarities(): void {
    if (this.isFrozen()) return;
    const price = this.coinPrice();
    if (!price || price <= 0) return;
    let changed = false;
    for (const p of this.prizes()) {
      const value = isCoinsEntry(p)
        ? p.coinAmount
        : this.availableOffers().find(o => o.id === p.sourceOfferId)?.coinPrice;
      if (this.suggestFor(p, value)) changed = true;
    }
    if (changed) {
      this.prizes.set([...this.prizes()]);
    }
  }

  private focusFirstInvalidField(): void {
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  onSubmit(): void {
    this.submitted.set(true);
    this.nameTouched.set(true);
    this.priceTouched.set(true);

    if (
      this.nameError() ||
      this.priceError() ||
      this.prizesError() ||
      this.weightsError() ||
      this.hasWeightOverLimit() ||
      this.limitMaxError() ||
      Object.keys(this.prizeOfferErrors()).length > 0 ||
      Object.keys(this.coinAmountErrors()).length > 0
    ) {
      this.focusFirstInvalidField();
      return;
    }

    const trimmedDesc = this.description().trim();
    const payload: ChestRequest = {
      name: this.name().trim(),
      description: trimmedDesc.length > 0 ? trimmedDesc : null,
      coinPrice: this.coinPrice()!,
      showProbabilities: this.showProbabilities(),
      iconShape: this.iconShape(),
      iconVariant: this.iconVariant(),
      rarityWeights: {
        common: this.weightCommon() ?? 0,
        rare: this.weightRare() ?? 0,
        epic: this.weightEpic() ?? 0,
        legendary: this.weightLegendary() ?? 0,
      },
      purchaseLimit: this.limitEnabled()
        ? {
            maxPerStudent: this.limitMax()!,
            period: this.limitPeriod(),
          }
        : null,
      // Item rows without an offer are left out; coins rows carry their amount and no offer.
      prizes: this.prizes()
        .filter(isSentEntry)
        .map((p): ChestPrizeRequest =>
          isCoinsEntry(p)
            ? { rewardKind: 'COINS', coinAmount: p.coinAmount!, rarity: p.rarity }
            : { rewardKind: 'ITEM', sourceOfferId: p.sourceOfferId!, rarity: p.rarity },
        ),
    };

    this.save.emit(payload);
  }

  protected rarityTone(rarity: ChestRarity): Tone {
    return chestRarityTone(rarity);
  }

  protected rarityLabel(rarity: ChestRarity): string {
    return this.i18n.t(chestRarityLabelKey(rarity));
  }

  protected rarityCss(rarity: ChestRarity): string {
    return chestRarityClass(rarity);
  }
}
