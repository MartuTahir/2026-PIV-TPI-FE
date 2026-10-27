import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/** One challenge of the correction queue, as its card in the list shows it (HU123, HU96). */
export interface CorrectionGroupCard {
  readonly contentId: string;
  readonly title: string;
  readonly pending: number;
  readonly graded: number;
  readonly total: number;
  /** When the challenge was open to take ("Se tomó del 20/10 al 22/10"), or null. */
  readonly period: string | null;
  /** The professor's deadline as one sentence, or empty once it passed. */
  readonly teacherDue: string;
  /** The cutoff of the correction as one sentence, or empty without one. */
  readonly closes: string;
  /** The professor's deadline without the sentence ("en 47 h (29/10, 18:00)"), for the table. */
  readonly teacherDueShort: string;
  /** The cutoff without the sentence, for the table. */
  readonly closesShort: string;
  /** How long is left of the closest deadline when it is under a day ("en 5 h"); null otherwise. */
  readonly urgentIn: string | null;
}

/**
 * The card of one challenge in the list of the correction queue: what is pending, the deadlines with the
 * closest one marked when it is under a day, the progress and one way in.
 *
 * Presentational (AGENTS.md §2): the page works out every text and passes it in.
 */
@Component({
  selector: 'app-correction-group-card',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericProgress,
    TPipe,
  ],
  templateUrl: './correction-group-card.component.html',
  styleUrl: './correction-group-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorrectionGroupCardComponent {
  readonly card = input.required<CorrectionGroupCard>();
}
