import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { edgeAnchor, nearestEdgeSide } from '../../domain/map-layout/edge-custom-route';
import type { Point } from '../../domain/map-layout/edge-router';
import type { MapRect } from '../../domain/map-layout/map-layout';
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
  readonly manualEditing = input(false);
  readonly handleDown = output<{ event: PointerEvent; item: DrawnRelation; index: number }>();
  readonly handleMove = output<PointerEvent>();
  readonly handleUp = output<PointerEvent>();
  readonly handleKeydown = output<{ event: KeyboardEvent; item: DrawnRelation; index: number }>();
  protected portPoint(item: DrawnRelation, source: boolean): Point {
    const rect = source ? item.routeInput.source : item.routeInput.target;
    const point = source ? item.route.points[0] : item.route.points[item.route.points.length - 1];
    return edgeAnchor(rect, nearestEdgeSide(rect, point));
  }
  readonly ports = input.required<readonly MapRect[]>();
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly drawn = input.required<readonly DrawnRelation[]>();
  readonly selectedRelationKey = input<string | null>(null);
  readonly editingKey = input<string | null>(null);
  readonly pendingPaths = input.required<readonly { readonly key: string; readonly d: string }[]>();
  readonly previewPath = input<string | null>(null);
  readonly previewValid = input(false);
  readonly hovered = output<string | null>();
  readonly focused = output<string>();
  readonly edgeBlurred = output<FocusEvent>();
  readonly edgeKeydown = output<{ event: KeyboardEvent; item: DrawnRelation }>();
  readonly edgeChosen = output<DrawnRelation>();
}
