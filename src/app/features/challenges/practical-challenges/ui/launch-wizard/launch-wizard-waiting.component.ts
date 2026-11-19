import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BugGuardComponent } from '../bug-guard/bug-guard.component';

/** The dots that blink one after the other while something is on its way. */
const PIXELS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/**
 * What the launch wizard shows while it waits for the student's app or for the attempt: a row of
 * blinking dots with a short text, and in the link stage a small game to pass the time.
 */
@Component({
  selector: 'app-launch-wizard-waiting',
  imports: [BugGuardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (game()) {
      <div class="waiting waiting--game" data-testid="waiting">
        <div class="waiting-head" role="status" aria-describedby="waiting-game-foot">
          <div class="pix" aria-hidden="true">
            @for (cell of pixels; track cell) {
              <i class="pix-cell"></i>
            }
          </div>
          <p class="retro">{{ title() }}</p>
        </div>
        <app-bug-guard class="bug-guard" ratio="16 / 9" />
        <p id="waiting-game-foot" class="small waiting-foot">{{ body() }}</p>
      </div>
    } @else {
      <div class="waiting" role="status" data-testid="link-pending">
        <div class="pix" aria-hidden="true">
          @for (cell of pixels; track cell) {
            <i class="pix-cell"></i>
          }
        </div>
        <p class="retro">{{ title() }}</p>
        <p class="small">{{ body() }}</p>
      </div>
    }
  `,
  styleUrl: './launch-wizard-waiting.component.css',
})
export class LaunchWizardWaitingComponent {
  /** The link stage waits with a game; the preparing screen only with its text. */
  readonly game = input(false);
  readonly title = input.required<string>();
  readonly body = input.required<string>();
  protected readonly pixels = PIXELS;
}
