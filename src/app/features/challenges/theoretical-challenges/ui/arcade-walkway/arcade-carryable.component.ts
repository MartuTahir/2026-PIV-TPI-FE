import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type ArcadeCarryableKind = 'plank' | 'scroll' | 'crate' | 'altar' | 'pedestal';

@Component({
  selector: 'div[arcadeCarryable]',
  templateUrl: './arcade-carryable.component.html',
  styleUrl: './arcade-carryable.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeCarryableComponent {
  readonly kind = input.required<ArcadeCarryableKind>();
  readonly label = input<string | null>(null);
  readonly letter = input<string | null>(null);
  readonly occupant = input<string | null>(null);
  readonly skinned = input(false);
  readonly image = input<string | null>(null);
}
