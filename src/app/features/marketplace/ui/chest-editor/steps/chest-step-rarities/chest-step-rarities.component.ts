import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import type { CdkDragDrop } from '@angular/cdk/drag-drop';

import { GenericButton, GenericCallout, GenericIcon, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { CodeFieldDirective } from '../../../../../../core/ui/code-field/code-field.directive';
import {
  ChestEditorFormValue,
  hasCustomChestRarities,
  moveChestEditorPrize,
  resetAllChestPrizeRarities,
  resetChestPrizeRarity,
  resetChestRarityWeights,
  validateChestRaritiesStep,
} from '../../../../data-access/chest-editor-form';
import {
  ChestRarityColumn,
  ChestRarityPrizeRow,
  ChestRaritiesView,
} from '../../../../data-access/chest-editor-rarities';
import {
  CHEST_RARITY_ORDER,
  ChestRarity,
  ChestRarityWeights,
  formatProbability,
} from '../../../../data-access/chest.models';
import { DIGIT_CHAR, MARKET_FIELD_LENGTH } from '../../../../data-access/market-input-limits';
import { chestRarityLabelKey, chestRarityToken } from '../../../chest-rarity';
import { ItemArtComponent } from '../../../item-art/item-art.component';

/** From this many prizes a column shows each one in a single compact line. */
export const CHEST_RARITY_DENSE_AT = 4;

/** Id of the drop list of a rarity, so the four columns connect with each other. */
function dropListId(rarity: ChestRarity): string {
  return `chest-rarity-drop-${rarity.toLowerCase()}`;
}

/**
 * Step 3 (Rarezas) of the chest editor wizard (Taiga #14155).
 * One column per rarity, from Common to Legendary, with its weight and its prizes. Each prize
 * starts in its suggested rarity (DEC-032) and moves with the arrow buttons or by dragging it to
 * another column; a moved prize stays where the professor put it until it goes back to its
 * suggestion. The probability of each prize is the one tpi-market shows (`ChestEvaluator`). The
 * rules live in the form model; this component only paints the view and emits the new values. A
 * published or deactivated chest shows the same columns, read only.
 */
@Component({
  selector: 'app-chest-step-rarities',
  standalone: true,
  imports: [
    CdkDrag,
    CdkDropList,
    CodeFieldDirective,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericInput,
    TPipe,
    ItemArtComponent,
  ],
  templateUrl: './chest-step-rarities.component.html',
  styleUrl: './chest-step-rarities.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestStepRaritiesComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly digitChar = DIGIT_CHAR;
  protected readonly weightLength = MARKET_FIELD_LENGTH.chestWeight;
  protected readonly denseAt = CHEST_RARITY_DENSE_AT;
  protected readonly dropListIds = CHEST_RARITY_ORDER.map(dropListId);
  protected readonly dropListId = dropListId;
  protected readonly rarityToken = chestRarityToken;

  readonly form = input.required<ChestEditorFormValue>();
  /** The columns and the summary, from `chestRaritiesView`. */
  readonly view = input.required<ChestRaritiesView>();
  readonly isFrozen = input(false);
  /** Set once "Siguiente" was tried: the step shows its errors from then on. */
  readonly touched = input(false);

  readonly formChange = output<Partial<ChestEditorFormValue>>();

  /** Weights whose field lost the focus: their error shows from then on. */
  private readonly blurredWeights = signal<ReadonlySet<keyof ChestRarityWeights>>(new Set());

  /** The last thing the professor did that the live region reads: a prize moved, or a reset. */
  private readonly lastAction = signal<
    { readonly movedPrizeId: number } | { readonly text: string } | null
  >(null);

  /**
   * What the live region says. A move is read from the view, so it names the new rarity and the new
   * probability once the editor applied it ("Escudo pasó a Épica: 12,5 %.").
   */
  protected readonly announcement = computed<string>(() => {
    const action = this.lastAction();
    if (!action) return '';
    if ('text' in action) return action.text;
    const row = this.view()
      .columns.flatMap(column => column.rows)
      .find(candidate => candidate.prize.id === action.movedPrizeId);
    if (!row) return '';
    const params = { name: row.item.name, rarity: this.rarityLabel(row.prize.rarity) };
    return row.probability == null
      ? this.i18n.t('marketplace.chests.editor.rarities.movedNoDraw', params)
      : this.i18n.t('marketplace.chests.editor.rarities.moved', {
          ...params,
          probability: this.probabilityText(row),
        });
  });

  protected readonly errors = computed(() => validateChestRaritiesStep(this.form(), this.i18n));

  /** The step error, once "Siguiente" was tried: no rarity with prizes has weight. */
  protected readonly drawError = computed<string>(() =>
    this.touched() && !this.isFrozen() ? (this.errors().draw ?? '') : '',
  );

  protected readonly canResuggest = computed(() => hasCustomChestRarities(this.form()));

  /**
   * Width of each column on a wide screen: an empty rarity gives room to the ones with prizes, and
   * a long list takes more, so the prize names still fit (mockup "Armar cofre").
   */
  protected readonly columnsTemplate = computed<string>(() =>
    this.view()
      .columns.map(column => {
        const count = column.rows.length;
        if (count === 0) return 'minmax(8.5rem, 0.7fr)';
        if (count >= 6) return 'minmax(0, 2.2fr)';
        return count >= CHEST_RARITY_DENSE_AT ? 'minmax(0, 1.6fr)' : 'minmax(0, 1fr)';
      })
      .join(' '),
  );

  protected weightError(column: ChestRarityColumn): string {
    const shown = this.touched() || this.blurredWeights().has(column.weightKey);
    return shown && !this.isFrozen() ? (this.errors().weights?.[column.weightKey] ?? '') : '';
  }

  protected weightBlurred(column: ChestRarityColumn): void {
    this.blurredWeights.update(keys => new Set(keys).add(column.weightKey));
  }

  protected weightChanged(column: ChestRarityColumn, raw: string): void {
    if (this.isFrozen()) return;
    // A new weight changes every probability: the last move is not news any more.
    this.lastAction.set(null);
    this.formChange.emit({
      rarityWeights: { ...this.form().rarityWeights, [column.weightKey]: raw },
    });
  }

  protected rarityLabel(rarity: ChestRarity | null | undefined): string {
    return this.i18n.t(chestRarityLabelKey(rarity));
  }

  /** "Peso 60 · 54,05 % del sorteo", or why the rarity takes no part in the draw. */
  protected columnShare(column: ChestRarityColumn): string {
    if (column.rows.length === 0) {
      return column.emptyWithWeight ? this.i18n.t('marketplace.chests.editor.rarities.empty') : '';
    }
    if (column.cannotBeDrawn) {
      return this.i18n.t('marketplace.chests.manage.detail.groups.notDrawn');
    }
    return column.shareHundredths == null
      ? ''
      : this.i18n.t('marketplace.chests.editor.rarities.share', {
          share: formatProbability(column.shareHundredths / 100, this.i18n.locale()),
        });
  }

  protected countText(column: ChestRarityColumn): string {
    const count = column.rows.length;
    if (count === 0) return this.i18n.t('marketplace.chests.editor.rarities.countNone');
    return count === 1
      ? this.i18n.t('marketplace.chests.editor.preview.prizesCountOne')
      : this.i18n.t('marketplace.chests.editor.preview.prizesCountMany', { count });
  }

  protected probabilityText(row: ChestRarityPrizeRow): string {
    return row.probability == null ? '—' : formatProbability(row.probability, this.i18n.locale());
  }

  /** "Sugerida", or "Elegida · sugerida: Rara" for a prize the professor moved. */
  protected originText(row: ChestRarityPrizeRow): string {
    const { prize } = row;
    if (!prize.isCustomRarity) return this.i18n.t('marketplace.chests.editor.rarities.suggested');
    return prize.suggestedRarity
      ? this.i18n.t('marketplace.chests.editor.rarities.picked', {
          rarity: this.rarityLabel(prize.suggestedRarity),
        })
      : this.i18n.t('marketplace.chests.editor.rarities.pickedNoSuggestion');
  }

  /** The rarity one step down (-1) or up (+1), or `null` at the end. */
  protected neighbour(rarity: ChestRarity, step: -1 | 1): ChestRarity | null {
    return CHEST_RARITY_ORDER[CHEST_RARITY_ORDER.indexOf(rarity) + step] ?? null;
  }

  protected moveLabel(row: ChestRarityPrizeRow, step: -1 | 1): string {
    const target = this.neighbour(row.prize.rarity, step);
    return this.i18n.t(
      step < 0
        ? 'marketplace.chests.editor.rarities.moveDown'
        : 'marketplace.chests.editor.rarities.moveUp',
      { name: row.item.name, rarity: this.rarityLabel(target ?? row.prize.rarity) },
    );
  }

  protected resetLabel(row: ChestRarityPrizeRow): string {
    return this.i18n.t('marketplace.chests.editor.rarities.resetPrize', {
      name: row.item.name,
      rarity: this.rarityLabel(row.prize.suggestedRarity),
    });
  }

  /**
   * Moves the prize one rarity down or up with its arrow button. The keyboard stays on the same
   * button of the moved prize, or on its other arrow when it reached the end.
   */
  protected step(row: ChestRarityPrizeRow, step: -1 | 1): void {
    const target = this.neighbour(row.prize.rarity, step);
    if (!target) return;
    this.move(row, target, `[data-prize="${row.prize.id}"] [data-move="${step}"]`);
  }

  /** Drops a dragged prize in another column. */
  protected dropped(event: CdkDragDrop<ChestRarity, ChestRarity, ChestRarityPrizeRow>): void {
    if (event.container === event.previousContainer) return;
    this.move(event.item.data, event.container.data, `[data-prize="${event.item.data.prize.id}"]`);
  }

  protected resetPrize(row: ChestRarityPrizeRow): void {
    if (this.isFrozen()) return;
    this.formChange.emit({ prizes: resetChestPrizeRarity(this.form(), row.prize.id).prizes });
    this.lastAction.set({ movedPrizeId: row.prize.id });
    this.focusAfterRender(...this.prizeFocus(row.prize.id));
  }

  protected resetAll(): void {
    if (this.isFrozen()) return;
    this.formChange.emit({ prizes: resetAllChestPrizeRarities(this.form()).prizes });
    this.lastAction.set({ text: this.i18n.t('marketplace.chests.editor.rarities.allResuggested') });
    // The button goes away with the last moved prize: the keyboard goes to "Restablecer pesos".
    this.focusAfterRender('.reset-weights button');
  }

  protected resetWeights(): void {
    if (this.isFrozen()) return;
    this.formChange.emit({ rarityWeights: resetChestRarityWeights(this.form()).rarityWeights });
    this.blurredWeights.set(new Set());
    this.lastAction.set({ text: this.i18n.t('marketplace.chests.editor.rarities.weightsReset') });
  }

  private move(row: ChestRarityPrizeRow, rarity: ChestRarity, focus: string): void {
    if (this.isFrozen() || row.prize.rarity === rarity) return;
    this.formChange.emit({
      prizes: moveChestEditorPrize(this.form(), row.prize.id, rarity).prizes,
    });
    this.lastAction.set({ movedPrizeId: row.prize.id });
    this.focusAfterRender(focus, ...this.prizeFocus(row.prize.id));
  }

  /** Where the keyboard goes on a prize: its down arrow, its up arrow, or the card. */
  private prizeFocus(prizeId: number): string[] {
    const card = `[data-prize="${prizeId}"]`;
    return [`${card} [data-move="-1"]`, `${card} [data-move="1"]`, card];
  }

  /** Focuses the first of `selectors` that is there and enabled, after the next render. */
  private focusAfterRender(...selectors: string[]): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        for (const selector of selectors) {
          const element = root.querySelector<HTMLElement>(selector);
          // A prize card takes the focus itself; a kit button, on its inner native button.
          const target = element?.matches('[tabindex]')
            ? element
            : (element?.querySelector<HTMLButtonElement>('button') ?? element);
          if (target && !(target as HTMLButtonElement).disabled) {
            target.focus();
            return;
          }
        }
      },
      { injector: this.injector },
    );
  }
}
