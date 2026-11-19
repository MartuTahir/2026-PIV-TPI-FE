import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

/**
 * The levels of the launch wizard drawn as game hexagons: the one the student is on, the ones
 * done (a star) and the ones ahead. The wizard owns the stage; this only draws it and says which
 * level the student picked.
 */
@Component({
  selector: 'app-launch-wizard-steps',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (level of levels(); track level) {
      <!-- ui-kit#341: wizard hex step indicator -->
      <button
        type="button"
        class="ws"
        [class.entered]="stage() !== 0"
        [class.cur]="level === stage()"
        [class.done]="level < stage()"
        [class.spin]="level === spinning()"
        [attr.aria-current]="level === stage() ? 'step' : null"
        [attr.title]="'attemptLaunch.wizard.levelHint.' + level | t"
        [attr.tabindex]="stage() === 0 ? -1 : null"
        (click)="levelSelected.emit(level)"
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
            {{ 'attemptLaunch.wizard.levelState.' + stateOf(level) | t }}
          </span>
        </span>
        @if (level < levels.length) {
          <span class="ws-seg" aria-hidden="true"><i class="ws-seg-fill"></i></span>
        }
      </button>
    }
  `,
  styleUrl: './launch-wizard-steps.component.css',
})
export class LaunchWizardStepsComponent {
  /** The levels, in order. */
  readonly levels = input.required<readonly number[]>();
  /** Stage shown: 0 is the statement, 1 to 3 the levels. */
  readonly stage = input.required<number>();
  /** The level that was just reached, while its hexagon levels up. */
  readonly spinning = input<number | null>(null);
  readonly levelSelected = output<number>();

  /**
   * State of a level as its badge says it.
   * @param level the level, 1 to 3
   * @returns done, current or pending
   */
  protected stateOf(level: number): 'done' | 'current' | 'pending' {
    if (level < this.stage()) {
      return 'done';
    }
    return level === this.stage() ? 'current' : 'pending';
  }
}
