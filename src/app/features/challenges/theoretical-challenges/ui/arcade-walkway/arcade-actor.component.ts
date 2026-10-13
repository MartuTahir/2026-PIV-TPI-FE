import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { QuestionOutcome } from './question-outcome';

export type ArcadeActorMode = 'npc' | 'player';

@Component({
  selector: 'div[arcadeActor]',
  templateUrl: './arcade-actor.component.html',
  styleUrl: './arcade-actor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeActorComponent {
  readonly mode = input.required<ArcadeActorMode>();
  readonly spriteStyle = input.required<Record<string, string>>();
  readonly facingLeft = input(false);
  readonly answered = input(false);
  readonly outcome = input<QuestionOutcome | null>(null);
  readonly outcomeLabel = input<string | null>(null);
  readonly bubbleMark = input('');
  readonly pop = input(false);
}
