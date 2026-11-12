import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericIcon } from '@2026-p4-fe/ui';

import { Guide, GUIDE_TONE_PALETTES } from '../../data-access/help-center-catalog';

/** Row of the help center catalog: the whole row navigates. */
@Component({
  selector: 'app-help-guide-row',
  imports: [RouterLink, GenericIcon],
  templateUrl: './help-guide-row.component.html',
  styleUrl: './help-guide-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpGuideRowComponent {
  readonly guide = input.required<Guide>();

  protected readonly palette = computed(() => GUIDE_TONE_PALETTES[this.guide().tone]);
}
