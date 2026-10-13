import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

@Component({
  selector: 'section[arcadeFinishSign]',
  imports: [TPipe],
  templateUrl: './arcade-finish-sign.component.html',
  styleUrl: './arcade-finish-sign.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeFinishSignComponent {
  readonly score = input.required<number>();
  readonly total = input.required<number>();
  readonly grade = input<string | null>(null);
  readonly detail = output<void>();
}
