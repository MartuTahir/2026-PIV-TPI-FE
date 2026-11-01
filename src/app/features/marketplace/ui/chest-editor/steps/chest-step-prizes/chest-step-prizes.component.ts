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
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericFilterChipOption,
  GenericFilterChips,
  GenericItemIcon,
  GenericOfferCard,
  GenericOfferFact,
  GenericPagination,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ItemType } from '../../../../data-access/catalog-manage.models';
import {
  ChestEditorFormValue,
  ChestPrizeValues,
  MAX_CHEST_PRIZES,
  validateChestPrizesStep,
} from '../../../../data-access/chest-editor-form';
import {
  CHEST_PRIZE_BLOCK_KEYS,
  ChestOfferOption,
} from '../../../../data-access/chest-prize-offers';
import { suggestRarity } from '../../../../data-access/chest.models';
import { CatalogOfferView } from '../../../catalog-offer/catalog-offer-view';
import { chestRarityLabelKey } from '../../../chest-rarity';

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

const ITEM_TYPES: readonly ItemType[] = ['LIFE', 'SHIELD', 'BOOST_XP', 'BOOST_COINS'];

/** Lower case and without accents, so "Escúdo" finds "escudo". */
function normalized(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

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
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericFilterChips,
    GenericItemIcon,
    GenericOfferCard,
    GenericPagination,
    GenericSearchField,
    RouterLink,
    TPipe,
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

  readonly form = input.required<ChestEditorFormValue>();
  readonly offers = input<readonly ChestPickerOffer[]>([]);
  /** Value each offer is judged by, to show the rarity it would get (DEC-031). */
  readonly prizeValues = input<ChestPrizeValues>(new Map());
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

  readonly search = signal('');
  readonly typeFilter = signal<string[]>(['']);
  readonly page = signal(0);

  protected readonly error = computed<string>(() =>
    this.touched()
      ? (validateChestPrizesStep(this.form(), this.blockedPrizeNames(), this.i18n).prizes ?? '')
      : '',
  );

  protected readonly full = computed(() => this.form().prizes.length >= MAX_CHEST_PRIZES);

  protected readonly hasEligible = computed(() =>
    this.offers().some(offer => offer.option.blockedReason == null),
  );

  protected readonly typeOptions = computed<GenericFilterChipOption[]>(() => [
    { value: '', label: this.i18n.t('marketplace.chests.editor.prizes.typeAll') },
    ...ITEM_TYPES.map(type => ({
      value: type,
      label: this.i18n.t(`marketplace.chests.editor.prizes.types.${type}`),
    })),
  ]);

  private readonly filtered = computed<readonly ChestPickerOffer[]>(() => {
    const type = this.typeFilter()[0] ?? '';
    const query = normalized(this.search());
    return this.offers().filter(
      offer =>
        (!type || offer.option.itemType === type) &&
        (!query || normalized(offer.option.name).includes(query)),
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

  onTypeFilter(value: string[]): void {
    this.typeFilter.set(value.length ? value : ['']);
    this.page.set(0);
  }

  /** Clears the search and the type, and moves the focus to the search: the button goes away. */
  clearFilters(): void {
    this.search.set('');
    this.typeFilter.set(['']);
    this.page.set(0);
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>('generic-search-field input')?.focus(),
      { injector: this.injector },
    );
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

  private cardOf(offer: ChestPickerOffer): ChestPickerCard {
    const count = this.counts().get(offer.option.id) ?? 0;
    const blocked = offer.option.blockedReason;
    const facts: GenericOfferFact[] = [offer.view.stock];
    const price = Number(this.form().coinPrice);
    const value = this.prizeValues().get(offer.option.id) ?? offer.option.coinPrice;
    if (!blocked && Number.isInteger(price) && price > 0) {
      facts.push({
        text: this.i18n.t('marketplace.chests.editor.prizes.suggested', {
          rarity: this.i18n.t(chestRarityLabelKey(suggestRarity(value, price))),
        }),
        urgent: false,
      });
    }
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
