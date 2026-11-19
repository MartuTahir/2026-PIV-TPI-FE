import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * The big button of the card of an island: it goes in, reviews a finished island, or says the unit
 * is closed. It has no box of its own: the button is a cell of the card's row.
 */
@Component({
  selector: 'app-island-dock-enter',
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      genericButton
      variant="primary"
      class="island-enter"
      type="button"
      [disabled]="locked()"
      (click)="enter.emit()"
    >
      @if (locked()) {
        <span>{{ 'islandCard.locked' | t }}</span>
      } @else {
        <span>{{ complete() ? ('islandCard.review' | t) : label() }}</span>
      }
    </button>
  `,
  styleUrl: './island-dock-enter.component.css',
})
export class IslandDockEnterComponent {
  /** The unit cannot be entered yet. */
  readonly locked = input(false);
  /** A finished island is reviewed instead of entered. */
  readonly complete = input(false);
  readonly label = input('');
  readonly enter = output<void>();
}
