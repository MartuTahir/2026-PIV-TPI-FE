import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  viewChild,
} from '@angular/core';

import { MascotKind } from '../../mascot/mascot.models';
import { MascotComponent, MascotMood } from './mascot.component';

/**
 * The mascot an organization picked. It takes the same inputs as `app-mascot` plus the `kind`
 * and renders nothing for `NONE`. It is the only place where a new mascot is added.
 */
@Component({
  selector: 'app-platform-mascot',
  standalone: true,
  imports: [MascotComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './platform-mascot.component.html',
  styleUrl: './platform-mascot.component.css',
})
export class PlatformMascotComponent {
  readonly kind = input.required<MascotKind>();
  readonly mood = input<MascotMood>('idle');
  /** Shows the arms gripping the card edge while the card spins. */
  readonly hanging = input(false);
  /** Shown on its own in a layout, not peeking over a card. */
  readonly inline = input(false, { transform: booleanAttribute });

  private readonly robot = viewChild(MascotComponent);

  /** Looks at the point of `field` where the typed text currently ends. */
  lookAtField(field: HTMLInputElement): void {
    this.robot()?.lookAtField(field);
  }
}
