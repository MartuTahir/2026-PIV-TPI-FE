import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCard, GenericStepper, GenericStep } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiFieldErrors, mapOffer } from '../../data-access/catalog-manage.service';
import {
  CHEST_EDITOR_STEPS,
  ChestEditorFormValue,
  ChestPrizeValues,
  addChestEditorCoinsPrize,
  addChestEditorPrize,
  chestEditorFormFromResponse,
  chestPrizeValues,
  emptyChestEditorForm,
  isChestDataStepValid,
  isChestEditorDirty,
  removeChestEditorOffer,
  removeChestEditorPrize,
  resuggestChestRarities,
  validateChestPrizesStep,
  validateChestRaritiesStep,
} from '../../data-access/chest-editor-form';
import {
  ChestCatalogOffer,
  ChestEditorOfferInfo,
  ChestEditorPrizeItem,
  chestEditorPrizeItems,
} from '../../data-access/chest-editor-prizes';
import { ChestRaritiesView, chestRaritiesView } from '../../data-access/chest-editor-rarities';
import { toChestOfferOptions } from '../../data-access/chest-prize-offers';
import { ChestResponse } from '../../data-access/chest.models';
import { publicationState } from '../../data-access/offer-publication';
import { toCatalogOfferView } from '../catalog-offer/catalog-offer-view';
import { ChestPreviewComponent } from './chest-preview/chest-preview.component';
import { ChestStepDataComponent } from './steps/chest-step-data/chest-step-data.component';
import {
  ChestPickerOffer,
  ChestStepPrizesComponent,
} from './steps/chest-step-prizes/chest-step-prizes.component';
import { ChestStepRaritiesComponent } from './steps/chest-step-rarities/chest-step-rarities.component';

/** Index of the "prizes" step. */
const PRIZES_STEP = CHEST_EDITOR_STEPS.indexOf('prizes');
/** Index of the "rarities" step. */
const RARITIES_STEP = CHEST_EDITOR_STEPS.indexOf('rarities');

/**
 * 4-step wizard editor for creating and editing course chests (US-14145, Task #14153).
 * Follows the offer-form and auction-form patterns:
 * - GenericStepper on top
 * - Current step form in a GenericCard
 * - Live preview on the right (21.25rem)
 * - Navigation actions at bottom: Cancelar / Volver a... and Siguiente: ...
 */
@Component({
  selector: 'app-chest-editor',
  standalone: true,
  imports: [
    GenericButton,
    GenericCard,
    GenericStepper,
    ChestPreviewComponent,
    ChestStepDataComponent,
    ChestStepPrizesComponent,
    ChestStepRaritiesComponent,
    TPipe,
  ],
  templateUrl: './chest-editor.component.html',
  styleUrl: './chest-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly courseId = input.required<string>();
  readonly initialChest = input<ChestResponse | null>(null);
  readonly serverErrors = input<ApiFieldErrors>({});
  readonly isFrozen = input(false);
  /** Every offer of the course catalog, as `CatalogManageService.catalogResource` loads them. */
  readonly catalog = input<readonly ChestCatalogOffer[]>([]);
  /** Where the professor creates an offer when the course has none to give as a prize. */
  readonly createOfferLink = input<readonly (string | number)[] | null>(null);

  readonly cancelled = output<void>();

  /** Pristine state to compute dirtyness. */
  private readonly pristine = computed<ChestEditorFormValue>(() => {
    const chest = this.initialChest();
    return chest ? chestEditorFormFromResponse(chest) : emptyChestEditorForm();
  });

  /** Current state of the entire wizard form. */
  readonly value = linkedSignal<ChestEditorFormValue>(() => this.pristine());

  /** Whether any field has been modified compared to initial state. */
  readonly isDirty = computed<boolean>(() => isChestEditorDirty(this.value(), this.pristine()));

  /** Whether prizes and weights are frozen by status. */
  readonly frozen = computed<boolean>(() => {
    const status = this.initialChest()?.status;
    return this.isFrozen() || status === 'PUBLISHED' || status === 'DEACTIVATED';
  });

  readonly step = signal<number>(0);
  readonly dataStepTouched = signal<boolean>(false);
  readonly prizesStepTouched = signal<boolean>(false);
  readonly raritiesStepTouched = signal<boolean>(false);

  /** The course offers of the prize grid: the prize rule (#14146) and the catalog card. */
  readonly pickerOffers = computed<readonly ChestPickerOffer[]>(() => {
    const now = new Date();
    const views = new Map(
      this.catalog().map(raw => {
        // An offer without configuration is shown, and refused as INCOMPLETE, instead of breaking
        // the whole grid (`toChestOfferOptions` reads it the same way).
        const offer = mapOffer({ ...raw, configuration: raw.configuration ?? {} });
        return [offer.id, toCatalogOfferView(this.i18n, offer, publicationState(offer, now))];
      }),
    );
    return toChestOfferOptions(this.catalog(), now).flatMap(option => {
      const view = views.get(option.id);
      return view ? [{ option, view }] : [];
    });
  });

  private readonly offerInfos = computed<readonly ChestEditorOfferInfo[]>(() =>
    this.pickerOffers().map(({ option, view }) => ({
      id: option.id,
      name: option.name,
      itemType: option.itemType,
      icon: { shape: view.tier, variant: view.variant },
      blockedReason: option.blockedReason,
    })),
  );

  /** What each prize offer is worth, to suggest its rarity: the saved copy first (DEC-032). */
  readonly prizeValues = computed<ChestPrizeValues>(() =>
    chestPrizeValues(
      this.initialChest()?.prizes ?? [],
      this.pickerOffers().map(({ option }) => option),
    ),
  );

  /** The prizes with the name and icon the lists show. */
  readonly prizeItems = computed<readonly ChestEditorPrizeItem[]>(() =>
    chestEditorPrizeItems(
      this.value().prizes,
      this.initialChest()?.prizes ?? [],
      this.offerInfos(),
      this.i18n,
    ),
  );

  /** The rarity columns with the probability of each prize and the average value of a draw. */
  readonly raritiesView = computed<ChestRaritiesView>(() =>
    chestRaritiesView(this.value(), this.prizeItems(), this.prizeValues()),
  );

  /**
   * Offers whose saved prize keeps a valid copy: tpi-market keeps the copy of a saved prize
   * whose offer is sent again (DEC-032), even when the offer could not be picked anew today.
   */
  readonly keptOfferIds = computed<ReadonlySet<number>>(() => {
    const saved = new Set((this.initialChest()?.prizes ?? []).map(prize => prize.sourceOfferId));
    return new Set(
      this.prizeItems()
        .filter(item => item.blockedReason == null)
        .flatMap(item =>
          item.sourceOfferId != null && saved.has(item.sourceOfferId) ? [item.sourceOfferId] : [],
        ),
    );
  });

  /** Names of the prizes that cannot stay in the chest, for the step error. */
  readonly blockedPrizeNames = computed<readonly string[]>(() =>
    this.prizeItems()
      .filter(item => item.blockedReason != null)
      .map(item => item.name),
  );

  readonly steps = computed<GenericStep[]>(() =>
    CHEST_EDITOR_STEPS.map(id => ({
      id,
      label: this.i18n.t(`marketplace.chests.editor.steps.${id}`),
    })),
  );

  readonly nextStepLabel = computed<string>(() => {
    const nextIdx = this.step() + 1;
    if (nextIdx < CHEST_EDITOR_STEPS.length) {
      const nextId = CHEST_EDITOR_STEPS[nextIdx];
      const stepName = this.i18n.t(`marketplace.chests.editor.steps.${nextId}`);
      return this.i18n.t('marketplace.chests.editor.next', { step: stepName });
    }
    return '';
  });

  readonly prevStepLabel = computed<string>(() => {
    const prevIdx = this.step() - 1;
    if (prevIdx >= 0) {
      const prevId = CHEST_EDITOR_STEPS[prevIdx];
      const stepName = this.i18n.t(`marketplace.chests.editor.steps.${prevId}`);
      return this.i18n.t('marketplace.chests.editor.back', { step: stepName });
    }
    return this.i18n.t('marketplace.chests.editor.cancel');
  });

  readonly isLastStep = computed<boolean>(() => this.step() === CHEST_EDITOR_STEPS.length - 1);

  patch(changes: Partial<ChestEditorFormValue>): void {
    // The prizes and the weights of a published or deactivated chest are fixed.
    if (this.frozen() && (changes.prizes !== undefined || changes.rarityWeights !== undefined)) {
      const { prizes: _prizes, rarityWeights: _weights, ...rest } = changes;
      changes = rest;
    }
    this.value.update(current => {
      const next = { ...current, ...changes };
      // A new price suggests the rarities again, except in a chest whose prizes are fixed.
      return changes.coinPrice !== undefined && !this.frozen()
        ? resuggestChestRarities(next, this.prizeValues())
        : next;
    });
  }

  /** Adds the offer as a prize, or takes it out when it already is one. */
  toggleOffer(offerId: number): void {
    if (this.frozen()) return;
    this.value.update(current =>
      current.prizes.some(prize => prize.sourceOfferId === offerId)
        ? removeChestEditorOffer(current, offerId)
        : addChestEditorPrize(current, offerId, this.prizeValues()),
    );
  }

  /** Adds a coins prize of the typed amount (DEC-035 H6). */
  addCoinsPrize(amount: number): void {
    if (this.frozen()) return;
    this.value.update(current => addChestEditorCoinsPrize(current, amount));
  }

  removePrize(prizeId: number): void {
    if (this.frozen()) return;
    this.value.update(current => removeChestEditorPrize(current, prizeId));
  }

  next(): void {
    if (!this.canLeave(this.step())) {
      this.focusStep();
      return;
    }
    if (this.step() < CHEST_EDITOR_STEPS.length - 1) {
      this.step.update(s => s + 1);
      this.focusStep();
    }
  }

  back(): void {
    if (this.step() === 0) {
      this.cancelled.emit();
    } else {
      this.step.update(s => s - 1);
      this.focusStep();
    }
  }

  goTo(targetIndex: number): void {
    if (targetIndex === this.step()) return;

    // Moving forward requires every step before the target to be valid: it stops at the first
    // one that is not.
    for (let index = 0; index < targetIndex; index++) {
      if (!this.canLeave(index)) {
        this.step.set(index);
        this.focusStep();
        return;
      }
    }

    this.step.set(targetIndex);
    this.focusStep();
  }

  /** Whether the step is valid to move past it; marks it touched so it shows its errors. */
  private canLeave(index: number): boolean {
    if (index === 0) {
      this.dataStepTouched.set(true);
      return isChestDataStepValid(this.value());
    }
    if (index === PRIZES_STEP && !this.frozen()) {
      this.prizesStepTouched.set(true);
      return !validateChestPrizesStep(this.value(), this.blockedPrizeNames()).prizes;
    }
    if (index === RARITIES_STEP && !this.frozen()) {
      this.raritiesStepTouched.set(true);
      const errors = validateChestRaritiesStep(this.value());
      return !errors.weights && !errors.draw;
    }
    return true;
  }

  private focusStep(): void {
    afterNextRender(
      () => {
        const pane = this.host.nativeElement.querySelector<HTMLElement>('.pane');
        const target =
          pane?.querySelector<HTMLElement>('[aria-invalid="true"], [data-step-error]') ?? pane;
        target?.focus();
      },
      { injector: this.injector },
    );
  }
}
