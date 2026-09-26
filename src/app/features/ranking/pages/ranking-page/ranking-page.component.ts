import { ChangeDetectionStrategy, Component } from '@angular/core';

import { RankingPanelComponent } from '../../ui/ranking-panel/ranking-panel.component';

/**
 * Ranking of the cohort (student and staff views). This page mounts the ranking cabinet in the
 * flow of the page (the roadmap opens the same cabinet as a modal from the 3D world).
 */
@Component({
  selector: 'app-ranking-page',
  imports: [RankingPanelComponent],
  template: `
    <app-ranking-panel [inline]="true" />
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPageComponent {}
