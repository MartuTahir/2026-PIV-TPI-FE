import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import type { DrawnRelation } from './learning-map-canvas.component';

/** Renders the map's interactive relation paths without owning connection state. */
@Component({
  selector: 'app-learning-map-edges',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './learning-map-edges.component.html',
  styleUrl: './learning-map-edges.component.css',
})
export class LearningMapEdgesComponent {
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly drawn = input.required<readonly DrawnRelation[]>();
  readonly selectedRelationKey = input<string | null>(null);
  readonly pendingPaths = input.required<readonly { readonly key: string; readonly d: string }[]>();
  readonly previewPath = input<string | null>(null);
  readonly previewValid = input(false);
  readonly hovered = output<string | null>();
  readonly focused = output<string>();
  readonly edgeBlurred = output<FocusEvent>();
  readonly edgeKeydown = output<{ event: KeyboardEvent; item: DrawnRelation }>();
  readonly edgeChosen = output<DrawnRelation>();
}
