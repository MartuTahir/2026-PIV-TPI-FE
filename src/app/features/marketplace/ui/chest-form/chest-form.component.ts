import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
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
import {
  CHEST_RARITIES,
  ChestRarity,
  ChestRarityWeights,
  ChestRequest,
  ChestResponse,
  ChestWarning,
  DEFAULT_CHEST_RARITY_WEIGHTS,
  formatProbability,
  suggestRarity,
} from '../../data-access/chest.models';
import { auctionItemKind } from '../../data-access/auction-manage-view';
import { ApiFieldErrors } from '../../data-access/catalog-manage.service';
import {
  MAX_CHEST_DESCRIPTION_LENGTH,
  MAX_CHEST_NAME_LENGTH,
  MAX_CHEST_PRICE,
} from '../../data-access/chest-editor-form';
import {
  DIGIT_CHAR,
  MARKET_FIELD_LENGTH,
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
import { chestRarityClass, chestRarityLabelKey, chestRarityTone } from '../chest-rarity';
import { ItemIconPickerComponent } from '../item-icon-picker/item-icon-picker.component';

/** Form model for one prize entry during editing. */
export interface PrizeFormEntry {
  readonly id: number; // local unique id for track
  sourceOfferId: number | null;
  rarity: ChestRarity;
  suggestedRarity: ChestRarity | null;
  isCustomRarity: boolean;
}

let nextPrizeId = 1;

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

  /** Sprite of each offer a prize row can show, by offer id: today's offers and the saved prizes. */
  protected readonly prizeKinds = computed(() => {
    const kinds = new Map<number, ItemKind>();
    for (const prize of this.initialChest()?.prizes ?? []) {
      kinds.set(prize.sourceOfferId, auctionItemKind(prize.itemType));
    }
    for (const offer of this.availableOffers())
      kinds.set(offer.id, auctionItemKind(offer.itemType));
    return kinds;
  });

  /** Whether the course has at least one offer that can be a prize. */
  protected readonly hasEligibleOffers = computed(() => this.offerSelectOptions().length > 0);

  /**
   * Prizes of the saved chest by their offer: their saved name and whether their saved copy
   * has to be replaced. The copy, not the offer as it is today, is what the chest delivers.
   */
  private readonly savedPrizes = computed(() => {
    const saved = new Map<number, { name: string; block: ChestPrizeBlock | null }>();
    for (const prize of this.initialChest()?.prizes ?? []) {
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
   * Error of each prize row, by its local id: the offer the market refused on the last save
   * (`prizes[i].source_offer_id`, `i` counting only the prizes sent), or, while prizes can
   * change, a prize that cannot be one: a saved prize by its saved copy, any other by its
   * offer. Never the backend text.
   */
  protected readonly prizeOfferErrors = computed<Record<number, string>>(() => {
    const errors: Record<number, string> = {};
    const server = this.activeServerErrors();
    const blocked = new Map<number, ChestPrizeBlock | null>();
    for (const o of this.availableOffers()) {
      if (o.blockedReason) blocked.set(o.id, o.blockedReason);
    }
    // A saved prize keeps its copy when the draft is saved again (ChestPrizeMerger).
    for (const [id, prize] of this.savedPrizes()) blocked.set(id, prize.block);
    const frozen = this.isFrozen();
    let sentIndex = 0;
    for (const p of this.prizes()) {
      if (p.sourceOfferId == null) continue;
      const index = sentIndex++;
      if (server[`prizes[${index}].source_offer_id`] || server[`prizes[${index}].sourceOfferId`]) {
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
   * Server warnings in the professor's own words. A prize position is its index in the form
   * list, as in the request; its name comes from the offer, or from the saved chest.
   */
  protected readonly warningTexts = computed(() => {
    const offers = this.availableOffers();
    const saved = this.initialChest()?.prizes ?? [];
    const prizes: ChestWarningPrize[] = this.prizes().map((p, position) => ({
      position,
      rarity: p.rarity,
      name:
        offers.find(o => o.id === p.sourceOfferId)?.name ??
        saved.find(s => s.sourceOfferId === p.sourceOfferId)?.name ??
        '',
    }));
    return this.serverWarnings().map(w => chestWarningText(w, prizes, this.i18n));
  });

  // Expose String to template
  protected readonly String = String;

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
    if (this.submitted() && !this.prizes().some(p => p.sourceOfferId != null)) {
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
      if (p.sourceOfferId != null) {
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
      if (p.sourceOfferId == null) {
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
            sourceOfferId: p.sourceOfferId,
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
        sourceOfferId: null,
        rarity: 'COMMON',
        suggestedRarity: null,
        isCustomRarity: false,
      },
    ]);
    this.markDirty();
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
      const offer = this.availableOffers().find(o => o.id === offerId);
      const price = this.coinPrice();
      if (offer && price && price > 0) {
        const suggested = suggestRarity(offer.coinPrice, price);
        entry.suggestedRarity = suggested;
        if (!entry.isCustomRarity) {
          entry.rarity = suggested;
        }
      }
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
      if (p.sourceOfferId != null) {
        const offer = this.availableOffers().find(o => o.id === p.sourceOfferId);
        if (offer) {
          const suggested = suggestRarity(offer.coinPrice, price);
          p.suggestedRarity = suggested;
          if (!p.isCustomRarity) {
            p.rarity = suggested;
          }
          changed = true;
        }
      }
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
      Object.keys(this.prizeOfferErrors()).length > 0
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
      prizes: this.prizes()
        .filter(p => p.sourceOfferId != null)
        .map(p => ({
          rewardKind: 'ITEM',
          sourceOfferId: p.sourceOfferId!,
          rarity: p.rarity,
        })),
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
