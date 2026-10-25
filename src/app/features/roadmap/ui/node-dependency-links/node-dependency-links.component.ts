import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';

/** One drawn link: from the row that needs a prerequisite to that prerequisite row. */
export interface DependencyLink {
  /** Id of the prerequisite node the link points to. */
  readonly id: string;
  /** SVG path data, in the coordinates of the list the overlay covers. */
  readonly d: string;
  /** AND links are solid, OR links dashed (the inline summary says it in words too). */
  readonly mode: PrerequisiteMode;
}

/** Box of a row relative to the list, the only geometry a link needs. */
export interface RowBox {
  readonly top: number;
  readonly left: number;
  readonly height: number;
}

export interface DependencyTarget {
  readonly id: string;
  readonly box: RowBox;
  readonly mode: PrerequisiteMode;
}

/** Shared geometry is drawn once, independently of the arrowheaded branches. */
export interface DependencyLayout {
  readonly source: string | null;
  readonly trunk: string | null;
  readonly links: readonly DependencyLink[];
}

export const EMPTY_DEPENDENCY_LAYOUT: DependencyLayout = {
  source: null,
  trunk: null,
  links: [],
};

/** Space between a link endpoint and its card, in CSS px. */
const CARD_GAP = 4;
/** Distance of the first vertical lane outside the cards, without changing their layout. */
const LANE_OFFSET = 36;
const CORNER_RADIUS = 6;

/**
 * Elbow connector outside the list. Horizontal ends make the source and destination
 * explicit; rounded corners keep the vertical lane distinct from the unit border.
 */
export function dependencyPath(from: RowBox, to: RowBox): string {
  const startX = from.left - CARD_GAP;
  const endX = to.left - CARD_GAP;
  const startY = from.top + from.height / 2;
  const endY = to.top + to.height / 2;
  const laneX = Math.min(from.left, to.left) - LANE_OFFSET;
  const direction = endY >= startY ? 1 : -1;
  const radius = Math.min(CORNER_RADIUS, Math.abs(endY - startY) / 2);
  return (
    `M ${startX} ${startY} H ${laneX + radius} ` +
    `Q ${laneX} ${startY} ${laneX} ${startY + direction * radius} ` +
    `V ${endY - direction * radius} ` +
    `Q ${laneX} ${endY} ${laneX + radius} ${endY} H ${endX}`
  );
}

/** One source, one shared vertical trunk and one branch per local prerequisite. */
export function dependencyLayout(
  from: RowBox,
  targets: readonly DependencyTarget[],
): DependencyLayout {
  if (!targets.length) return EMPTY_DEPENDENCY_LAYOUT;
  if (targets.length === 1) {
    const target = targets[0];
    return {
      source: null,
      trunk: null,
      links: [{ id: target.id, mode: target.mode, d: dependencyPath(from, target.box) }],
    };
  }

  const sourceY = from.top + from.height / 2;
  const targetYs = targets.map(target => target.box.top + target.box.height / 2);
  const minY = Math.min(sourceY, ...targetYs);
  const maxY = Math.max(sourceY, ...targetYs);
  const laneX = Math.min(from.left, ...targets.map(target => target.box.left)) - LANE_OFFSET;
  const radius = Math.min(CORNER_RADIUS, (maxY - minY) / 2);
  let source = `M ${from.left - CARD_GAP} ${sourceY} H ${laneX}`;
  if (sourceY === minY || sourceY === maxY) {
    const direction = sourceY === minY ? 1 : -1;
    source =
      `M ${from.left - CARD_GAP} ${sourceY} H ${laneX + radius} ` +
      `Q ${laneX} ${sourceY} ${laneX} ${sourceY + direction * radius}`;
  }
  const links = targets.map((target, index) => {
    const y = targetYs[index];
    let d = `M ${laneX} ${y}`;
    if (y !== sourceY && (y === minY || y === maxY)) {
      const direction = y === minY ? 1 : -1;
      d = `M ${laneX} ${y + direction * radius} Q ${laneX} ${y} ${laneX + radius} ${y}`;
    }
    return { id: target.id, mode: target.mode, d: `${d} H ${target.box.left - CARD_GAP}` };
  });
  return { source, trunk: `M ${laneX} ${minY + radius} V ${maxY - radius}`, links };
}

let nextMarkerId = 0;

/**
 * Lines from the focused node to its prerequisites, drawn over the list of its unit while the node is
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
          [attr.id]="originMarkerId"
          markerUnits="userSpaceOnUse"
          viewBox="0 0 6 6"
          refX="3"
          refY="3"
          markerWidth="6"
          markerHeight="6"
        >
          <circle class="origin" cx="3" cy="3" r="3" />
        </marker>
        <marker
          [attr.id]="markerId"
          markerUnits="userSpaceOnUse"
          viewBox="0 0 9 9"
          refX="8"
          refY="4.5"
          markerWidth="9"
          markerHeight="9"
          orient="auto"
        >
          <path class="arrow" d="M 0 0 L 9 4.5 L 0 9 z" />
        </marker>
      </defs>
      @if (layout().source; as source) {
        <path
          class="stem"
          [class.any]="isAny()"
          [attr.d]="source"
          [attr.marker-start]="'url(#' + originMarkerId + ')'"
        />
      }
      @if (layout().trunk; as trunk) {
        <path class="trunk" [class.any]="isAny()" [attr.d]="trunk" />
      }
      @for (link of layout().links; track link.id) {
        <path
          class="link"
          [class.any]="link.mode === 'OR'"
          [attr.d]="link.d"
          [attr.marker-start]="layout().source ? null : 'url(#' + originMarkerId + ')'"
          [attr.marker-end]="'url(#' + markerId + ')'"
        />
      }
    </svg>
  `,
  styleUrl: './node-dependency-links.component.css',
})
export class NodeDependencyLinksComponent {
  readonly layout = input.required<DependencyLayout>();
  protected readonly isAny = computed(
    () => this.layout().links.length > 0 && this.layout().links.every(link => link.mode === 'OR'),
  );

  /** Own id per list: several units are on the page at once. */
  protected readonly markerId = `node-dependency-arrow-${nextMarkerId++}`;
  protected readonly originMarkerId = `${this.markerId}-origin`;
}
