import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Guide, GUIDE_TONE_PALETTES } from '../../data-access/help-center-catalog';

/** Card of the help center catalog: the whole card navigates and the button is the main action. */
@Component({
  selector: 'app-help-guide-card',
  imports: [RouterLink, GenericButton, GenericIcon, TPipe],
  templateUrl: './help-guide-card.component.html',
  styleUrl: './help-guide-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpGuideCardComponent {
  readonly guide = input.required<Guide>();

  protected readonly palette = computed(() => GUIDE_TONE_PALETTES[this.guide().tone]);
}
