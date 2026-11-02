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
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericItemIcon,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../core/format';
import { ChestEditorFormValue } from '../../../data-access/chest-editor-form';
import { ChestEditorPrizeItem } from '../../../data-access/chest-editor-prizes';
import { chestIconOf } from '../../../data-access/chest-icon';
import { CHEST_PRIZE_BLOCK_KEYS } from '../../../data-access/chest-prize-offers';
import { chestRarityLabelKey, chestRarityTone } from '../../chest-rarity';

/**
 * Presentational live preview of the chest being built in the wizard.
 * Renders in a 21.25rem right column, reflecting name, coin price,
 * purchase limit, probabilities visibility, and the prizes in real time;
 * each prize can be taken out from here while the prizes are not fixed (#14154).
 */
@Component({
  selector: 'app-chest-preview',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, GenericIcon, GenericItemIcon, TPipe],
  templateUrl: './chest-preview.component.html',
  styleUrl: './chest-preview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestPreviewComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly form = input.required<ChestEditorFormValue>();
  /** The prizes, in their order, with the name and icon to show. */
  readonly prizes = input<readonly ChestEditorPrizeItem[]>([]);
  /** Whether each prize shows its "Quitar" button: not in a published or deactivated chest. */
  readonly canRemove = input(false);

  /** The professor takes a prize out, by its editor id. */
  readonly prizeRemoved = output<number>();

  protected readonly icon = computed(() => chestIconOf(this.form()));
  readonly trimmedName = computed<string>(() => this.form().name.trim());
  readonly trimmedDesc = computed<string>(() => this.form().description.trim());
  readonly priceDisplay = computed<string | null>(() => {
    const raw = this.form().coinPrice.trim();
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? this.regionalFormat.number(num) : raw;
  });

  readonly limitText = computed<string>(() => {
    const { limitEnabled, limitMax, limitPeriod } = this.form();
    if (!limitEnabled) {
      return this.i18n.t('marketplace.chests.editor.preview.unlimited');
    }
    const max = limitMax.trim();
    if (!max) {
      return this.i18n.t('marketplace.chests.editor.preview.unlimited');
    }
    const periodLabel = this.i18n.t(`marketplace.chests.manage.period.${limitPeriod}`);
    return this.i18n.t('marketplace.chests.editor.preview.limit', {
      max,
      period: periodLabel,
    });
  });

  readonly prizesCount = computed<number>(() => this.form().prizes.length);

  protected readonly rarityTone = chestRarityTone;

  protected rarityLabel(item: ChestEditorPrizeItem): string {
    return this.i18n.t(chestRarityLabelKey(item.rarity));
  }

  protected blockedText(item: ChestEditorPrizeItem): string {
    return item.blockedReason
      ? this.i18n.t('marketplace.chests.editor.preview.blockedPrize', {
          reason: this.i18n.t(CHEST_PRIZE_BLOCK_KEYS[item.blockedReason]),
        })
      : '';
  }

  /**
   * Takes the prize out and keeps the keyboard where it was: on the "Quitar" of the next prize, of
   * the previous one when it was the last, or on the prize count ("Sin premios todavía") when none
   * is left, since the list and its heading go away with the last prize.
   */
  protected remove(index: number): void {
    const item = this.prizes()[index];
    if (!item) return;
    this.prizeRemoved.emit(item.id);
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        const buttons = root.querySelectorAll<HTMLElement>('.prize-remove button');
        const target =
          buttons[Math.min(index, buttons.length - 1)] ??
          root.querySelector<HTMLElement>('.prizes-title') ??
          root.querySelector<HTMLElement>('.preview-prizes-summary');
        target?.focus();
      },
      { injector: this.injector },
    );
  }
}
