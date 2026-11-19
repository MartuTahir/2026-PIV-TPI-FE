import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TPipe } from '../../../../core/i18n';

/**
 * The stars of the student on the card of an island: a bar with one notch for each star, a star
 * that rides the end of the filled part, and the count in words. The card computes every number.
 */
@Component({
  selector: 'app-island-dock-progress',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="island-progress"
      role="progressbar"
      aria-valuemin="0"
      [class.complete]="complete()"
      [attr.aria-valuemax]="total()"
      [attr.aria-valuenow]="done()"
      [attr.aria-label]="'islandCard.stars' | t: { visited: done(), total: total() }"
    >
      <!-- The star rides the end of the filled part of the bar, where the student has got to. -->
      <span class="island-track" [style.--p]="percent()">
        <span class="island-bar" aria-hidden="true" [style.--n]="notches()">
          <span class="island-bar-fill" [style.width.%]="percent()"></span>
        </span>
        <span class="island-star-badge" aria-hidden="true">
          <img class="island-star-icon" src="assets/roadmap/ui/star.svg" alt="" />
        </span>
      </span>
      <span class="island-stars">
        {{ 'islandCard.stars' | t: { visited: done(), total: total() } }}
      </span>
    </div>
  `,
  styleUrl: './island-dock-progress.component.css',
})
export class IslandDockProgressComponent {
  /** Stars earned: contents read plus challenges passed. */
  readonly done = input.required<number>();
  /** Stars the island has. */
  readonly total = input.required<number>();
  /** How much of the island is done, for the bar. */
  readonly percent = input.required<number>();
  /** The notches of the bar; 0 when there are too many to tell apart. */
  readonly notches = input.required<number>();
  /** A finished island has a bigger, golden star. */
  readonly complete = input(false);
}
