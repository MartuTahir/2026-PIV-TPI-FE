import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'div[arcadeChoiceDoor]',
  templateUrl: './arcade-choice-door.component.html',
  styleUrl: './arcade-choice-door.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeChoiceDoorComponent {
  readonly letter = input.required<string>();
  readonly gapLabel = input<string | null>(null);
}
