import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

/** The levels of the launch wizard, 1 to 3. */
export const LAUNCH_LEVELS = [1, 2, 3] as const;

/** What the badge of a level says. */
export type LaunchLevelState = 'done' | 'current' | 'pending';

/**
 * State of a level as its badge says it.
 * @param level the level, 1 to 3
 * @param stage the stage the wizard shows, 0 being the statement
 * @returns done, current or pending
 */
export function launchLevelState(level: number, stage: number): LaunchLevelState {
  if (level < stage) {
    return 'done';
  }
  return level === stage ? 'current' : 'pending';
}

/**
 * The three levels of the launch wizard, drawn as pixel hexagons joined by a segment. A finished
 * level shows a star, the current one pulses, and the one the student just moved to levels up. It
 * owns no state: the wizard says the stage and decides what a pick does.
 */
@Component({
  selector: 'app-launch-levels',
  imports: [TPipe],
  template: `
    <nav
      class="levels"
      [class.entered]="stage() !== 0"
      [attr.aria-label]="'attemptLaunch.wizard.levels' | t"
    >
      @for (level of levels; track level) {
        <!-- ui-kit#341: wizard hex step indicator -->
        <button
          type="button"
          class="ws"
          [class.cur]="level === stage()"
          [class.done]="level < stage()"
          [class.spin]="level === spinning()"
          [attr.aria-current]="level === stage() ? 'step' : null"
          [attr.title]="'attemptLaunch.wizard.levelHint.' + level | t"
          [attr.tabindex]="stage() === 0 ? -1 : null"
          (click)="pick.emit(level)"
          [attr.data-testid]="'level-' + level"
        >
          <span class="hexw" aria-hidden="true">
            <span class="hex">
              <span class="num">
                @if (level < stage()) {
                  <svg viewBox="0 0 8 8" class="star">
                    <path
                      d="M0 4h1v1H0zM1 5h1v1H1zM2 6h1v1H2zM3 5h1v1H3zM4 4h1v1H4zM5 3h1v1H5zM6 2h1v1H6zM7 1h1v1H7zM1 4h1v1H1zM2 5h1v1H2zM3 4h1v1H3zM4 3h1v1H4zM5 2h1v1H5zM6 1h1v1H6z"
                    />
                  </svg>
                } @else {
                  {{ level }}
                }
              </span>
            </span>
          </span>
          <span class="wt">
            <small class="lv">{{ 'attemptLaunch.wizard.level' | t: { n: level } }}</small>
            <span class="nm">{{ 'attemptLaunch.wizard.stages.' + level | t }}</span>
            <span class="st">
              {{ 'attemptLaunch.wizard.levelState.' + levelState(level) | t }}
            </span>
          </span>
          @if (level < levels.length) {
            <span class="ws-seg" aria-hidden="true"><i class="ws-seg-fill"></i></span>
          }
        </button>
      }
    </nav>
  `,
  styleUrl: './launch-levels.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchLevelsComponent {
  /** Stage the wizard shows: 0 is the statement, 1 to 3 the levels. */
  readonly stage = input.required<number>();
  /** Level whose hexagon plays the level-up animation, or null. */
  readonly spinning = input<number | null>(null);
  /** The student picked a level. */
  readonly pick = output<number>();

  protected readonly levels = LAUNCH_LEVELS;

  protected levelState(level: number): LaunchLevelState {
    return launchLevelState(level, this.stage());
  }
}
