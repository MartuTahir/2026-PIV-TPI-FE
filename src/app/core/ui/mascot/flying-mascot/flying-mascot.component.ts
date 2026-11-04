import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MascotComponent } from '../mascot.component';

/** What the flying robot is doing: hovering, or celebrating with a hop and raised arms. */
export type FlyingMascotPose = 'idle' | 'cheer';

/**
 * Full-body version of the platform robot for the arcade appearance: the same head
 * (`app-mascot`, which follows the pointer) on a body with a jet flame. Decorative only.
 * The head always stays `idle`: its happy mood hops the head alone, which would pull it off
 * the neck, so `cheer` hops the whole body instead.
 */
@Component({
  selector: 'app-flying-mascot',
  standalone: true,
  imports: [MascotComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flying-mascot.component.html',
  styleUrl: './flying-mascot.component.css',
})
export class FlyingMascotComponent {
  readonly pose = input<FlyingMascotPose>('idle');
}
