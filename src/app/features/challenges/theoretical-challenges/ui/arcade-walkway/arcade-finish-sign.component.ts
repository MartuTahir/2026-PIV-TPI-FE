import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

@Component({
  selector: 'section[arcadeFinishSign]',
  imports: [GenericButtonStyle, TPipe],
  templateUrl: './arcade-finish-sign.component.html',
  styleUrl: './arcade-finish-sign.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeFinishSignComponent {
  readonly score = input.required<number>();
  readonly total = input.required<number>();
  readonly grade = input<string | null>(null);
  /** The attempt waits for the professor to grade some answers: no grade yet, only what was corrected. */
  readonly awaitingReview = input(false);
  /** How many answers the professor still has to grade; only said while the attempt is under review. */
  readonly pendingCount = input(0);
  /** Whether the attempt came from a roadmap unit, which the way out then leads back to; else it leads home. */
  readonly hasRoadmap = input(false);
  readonly detail = output<void>();
  readonly back = output<void>();
}
