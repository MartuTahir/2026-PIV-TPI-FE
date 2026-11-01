import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericItemIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../core/format';
import { ChestEditorFormValue } from '../../../data-access/chest-editor-form';

/**
 * Presentational live preview of the chest being built in the wizard.
 * Renders in a 21.25rem right column, reflecting name, coin price,
 * purchase limit, probabilities visibility, and prizes summary in real time.
 */
@Component({
  selector: 'app-chest-preview',
  standalone: true,
  imports: [GenericBadge, GenericCard, GenericItemIcon, TPipe],
  templateUrl: './chest-preview.component.html',
  styleUrl: './chest-preview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestPreviewComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly form = input.required<ChestEditorFormValue>();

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
}
