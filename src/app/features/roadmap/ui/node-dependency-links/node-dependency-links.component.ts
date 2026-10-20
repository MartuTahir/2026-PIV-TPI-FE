import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';

/** One drawn link: from a prerequisite row to the row that needs it. */
export interface DependencyLink {
  /** Id of the prerequisite node the link starts at. */
  readonly id: string;
  /** SVG path data, in the coordinates of the list the overlay covers. */
  readonly d: string;
  /** AND links are solid, OR links dashed (the panel says it in words too). */
  readonly mode: PrerequisiteMode;
}

/** Box of a row relative to the list, the only geometry a link needs. */
export interface RowBox {
  readonly top: number;
  readonly left: number;
  readonly height: number;
}

/** Widest bulge of a link into the left gutter of the list, in CSS px. */
const MAX_BULGE = 12;
/** Vertical gap between the ends of several links that reach the same row. */
const END_SPREAD = 5;

/**
 * Curved path along the left edge of the list, from the middle of the prerequisite row to the
 * middle of the row that needs it. Farther rows bulge more; several links to the same row land a
 * few pixels apart so each arrowhead stays visible.
 */
export function dependencyPath(from: RowBox, to: RowBox, index: number, count: number): string {
  const x = Math.min(from.left, to.left);
  const startY = from.top + from.height / 2;
  const endY = to.top + to.height / 2 + (index - (count - 1) / 2) * END_SPREAD;
  const bulge = Math.min(MAX_BULGE, 6 + Math.abs(endY - startY) / 40);
  const cx = x - bulge;
  return `M ${x} ${startY} C ${cx} ${startY}, ${cx} ${endY}, ${x} ${endY}`;
}

let nextMarkerId = 0;

/**
 * Lines from a node's prerequisites to the node, drawn over the list of its unit while the node is
 * hovered or focused. Purely decorative: the same information is in the rows' text, so the overlay
 * is hidden from assistive technology and never takes the pointer.
 */
@Component({
  selector: 'app-node-dependency-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="links" aria-hidden="true" focusable="false">
      <defs>
        <marker
          [attr.id]="markerId"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path class="arrow" d="M 0 0 L 8 4 L 0 8 z" />
        </marker>
      </defs>
      @for (link of links(); track link.id) {
        <path
          class="link"
          [class.any]="link.mode === 'OR'"
          [attr.d]="link.d"
          [attr.marker-end]="'url(#' + markerId + ')'"
        />
      }
    </svg>
  `,
  styleUrl: './node-dependency-links.component.css',
})
export class NodeDependencyLinksComponent {
  readonly links = input.required<readonly DependencyLink[]>();

  /** Own id per list: several units are on the page at once. */
  protected readonly markerId = `node-dependency-arrow-${nextMarkerId++}`;
}
