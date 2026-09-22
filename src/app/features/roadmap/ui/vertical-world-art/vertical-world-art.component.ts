import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * Stylesheet host of the vertical world map art. The map is drawn from SVG/HTML strings
 * (`domain/vertical-world`), which Angular does not tag for view encapsulation, so its rules
 * have to be global; they live in their own component to keep every component style under the
 * build budget. Render it once next to the map.
 */
@Component({
  selector: 'app-vertical-world-art',
  template: '',
  styleUrl: './vertical-world-art.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerticalWorldArtComponent {}
