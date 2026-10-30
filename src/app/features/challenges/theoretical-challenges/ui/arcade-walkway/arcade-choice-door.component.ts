import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'div[arcadeChoiceDoor]',
  templateUrl: './arcade-choice-door.component.html',
  styleUrl: './arcade-choice-door.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeChoiceDoorComponent {
  /** Letter of the chest; null when nobody picks it by hand (the autopilot answers), so no sign is drawn. */
  readonly letter = input<string | null>(null);
  readonly gapLabel = input<string | null>(null);
  /** Whether the chest spills its gold now: the coins fly out once, when it opens the first time. */
  readonly gold = input(false);
  protected readonly coins = [0, 1, 2, 3, 4, 5];
}
