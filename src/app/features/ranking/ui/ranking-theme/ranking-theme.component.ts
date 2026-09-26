import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * Stylesheet host of the look of the ranking (palette and fonts). It is rendered by the ranking panel,
 * which also carries the `rk-scope` class.
 */
@Component({
  selector: 'app-ranking-theme',
  template: '',
  styleUrl: './ranking-theme.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingThemeComponent {}
