import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CasinoSession } from '../../data-access/casino-play.models';
import { CasinoRoom } from '../../data-access/casino.models';

/** Placeholder container for the 3D blackjack game (implemented in a follow-up task). */
@Component({
  selector: 'app-blackjack-game',
  imports: [GenericCard, GenericEmptyState, TPipe],
  template: `
    <generic-card>
      <generic-empty-state
        appearance="plain"
        [title]="'casino.play.comingSoon.blackjackTitle' | t"
        [description]="'casino.play.comingSoon.description' | t"
      />
    </generic-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlackjackGameComponent {
  readonly courseId = input.required<string>();
  readonly room = input.required<CasinoRoom>();
  readonly session = input.required<CasinoSession>();

  readonly chipsChange = output<number>();
  readonly sessionChange = output<CasinoSession>();
}
