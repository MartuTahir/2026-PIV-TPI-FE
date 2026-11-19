import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

/** One criterion's name over the XP bar, with where it sits and when it fades in. */
export interface XpLabelSegment {
  readonly id: string;
  readonly label: string;
  readonly xpText: string;
  readonly center: number;
  readonly delay: number;
}

/** The criterion the student points at: its name, what it earned and a short explanation. */
export interface ActiveXpLabel {
  readonly name: string;
  readonly xp: string;
  readonly detail: string;
  readonly color: string;
}

/**
 * The names that run over the XP bar of the result summary: each one fades in when its segment
 * fills, and the one the student points at is shown in full. The summary computes every value.
 */
@Component({
  selector: 'app-result-xp-labels',
  imports: [TPipe],
  templateUrl: './result-xp-labels.component.html',
  styleUrl: './result-xp-labels.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultXpLabelsComponent {
  readonly segments = input.required<readonly XpLabelSegment[]>();
  readonly active = input<ActiveXpLabel | null>(null);
  /** Where the active label sits along the bar, in percent. */
  readonly activePosition = input(50);
}
