import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * Stylesheet host of the nodes, popups and dust of the vertical world map. The nodes are also drawn from SVG strings, so the rules are global; see `VerticalWorldArtComponent`.
 */
@Component({
  selector: 'app-vertical-world-nodes',
  template: '',
  styleUrl: './vertical-world-nodes.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerticalWorldNodesComponent {}
