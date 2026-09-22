import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * Stylesheet host of the activity (challenge) modal content, shared by the 3D world page and the map page (kept apart to stay under the build budget for component styles).
 */
@Component({
  selector: 'app-activity-modal-styles',
  template: '',
  styleUrl: './activity-modal-styles.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityModalStylesComponent {}
