import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/** One question of the side grid: its number and where the student stands on it. */
export interface AttemptNavItem {
  readonly answered: boolean;
  /** The answer is fixed for good (`FORWARD_ONLY`, already passed). */
  readonly fixed: boolean;
}

/**
 * The questions of the attempt as numbered squares next to the question on screen. In a free
 * navigation each square takes the student to its question; in a sequential one the squares only
 * show the progress. Presentational: the page owns the position and the answers.
 */
@Component({
  selector: 'app-attempt-question-nav',
  imports: [GenericButtonStyle, GenericIcon, TPipe],
  template: `
    <nav class="question-nav" [attr.aria-label]="'theoretical.attempt.nav.label' | t">
      <div class="nav-head">
        <h2 class="nav-title">{{ 'theoretical.attempt.nav.title' | t }}</h2>
        <p class="nav-count">
          {{
            'theoretical.attempt.nav.progress' | t: { answered: answered(), total: items().length }
          }}
        </p>
        <div class="nav-bar" aria-hidden="true">
          <span [style.width.%]="items().length ? (answered() / items().length) * 100 : 0"></span>
        </div>
      </div>
      <ol class="grid">
        @for (item of items(); track $index) {
          <li>
            @if (free()) {
              <button
                genericButton
                variant="quiet"
                size="sm"
                type="button"
                class="cell"
                [class.is-current]="$index === current()"
                [class.is-answered]="item.answered"
                [attr.aria-current]="$index === current() ? 'step' : null"
                [attr.aria-label]="label($index, item) | t: { position: $index + 1 }"
                (click)="go.emit($index)"
              >
                {{ $index + 1 }}
                @if (item.answered) {
                  <span class="answered-mark"><generic-icon name="check" [size]="10" /></span>
                }
              </button>
            } @else {
              <span
                class="cell"
                role="img"
                [class.is-current]="$index === current()"
                [class.is-answered]="item.answered"
                [class.is-fixed]="item.fixed"
                [attr.aria-current]="$index === current() ? 'step' : null"
                [attr.aria-label]="label($index, item) | t: { position: $index + 1 }"
              >
                {{ $index + 1 }}
                @if (item.answered) {
                  <span class="answered-mark"><generic-icon name="check" [size]="10" /></span>
                }
              </span>
            }
          </li>
        }
      </ol>
      <ul class="legend" aria-hidden="true">
        <li>
          <span class="swatch is-current"></span>
          {{ 'theoretical.attempt.nav.legendCurrent' | t }}
        </li>
        <li>
          <span class="swatch is-answered"><generic-icon name="check" [size]="10" /></span>
          {{ 'theoretical.attempt.nav.legendAnswered' | t }}
        </li>
        <li>
          <span class="swatch"></span>
          {{ 'theoretical.attempt.nav.legendPending' | t }}
        </li>
      </ul>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    /* No frame of its own: the page sets it beside the question, inside the same panel. */
    .question-nav {
      display: grid;
      gap: 0.85rem;
    }

    .nav-head {
      display: grid;
      gap: 0.35rem;
    }

    .nav-title {
      margin: 0;
      color: var(--tpi-text);
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .nav-count {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
    }

    .nav-bar {
      height: 0.3rem;
      overflow: hidden;
      border-radius: 999px;
      background: var(--tpi-border);
    }

    .nav-bar span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--tpi-success);
      transition: width 0.3s ease;
    }

    .legend {
      display: grid;
      gap: 0.3rem;
      margin: 0;
      padding: 0.75rem 0 0;
      border-top: 1px solid var(--tpi-border);
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
      list-style: none;
    }

    .legend li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .swatch {
      width: 0.8rem;
      height: 0.8rem;
      border: 1px solid var(--tpi-border);
      border-radius: 3px;
      background: var(--tpi-bg);
    }

    .swatch.is-answered {
      display: grid;
      place-items: center;
      color: var(--tpi-success);
      border-color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 14%, var(--tpi-surface));
    }

    .swatch.is-current {
      border-color: var(--tpi-primary);
      background: var(--tpi-primary);
    }

    @media (prefers-reduced-motion: reduce) {
      .nav-bar span {
        transition: none;
      }
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(2.4rem, 1fr));
      gap: 0.4rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .cell {
      position: relative;
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 1;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md, 8px);
      background: var(--tpi-bg);
      color: var(--tpi-text);
      font: inherit;
      font-weight: 600;
    }

    button.cell {
      cursor: pointer;
    }

    button.cell:hover {
      border-color: var(--tpi-primary);
    }

    button.cell:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .cell.is-answered {
      border-color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 14%, var(--tpi-surface));
    }

    /* Second cue besides the color, so answered and pending differ without perceiving it. */
    .answered-mark {
      position: absolute;
      top: 2px;
      right: 2px;
      display: flex;
      color: var(--tpi-success);
    }

    .cell.is-fixed {
      opacity: 0.6;
    }

    .cell.is-current {
      border-color: var(--tpi-primary);
      background: var(--tpi-primary);
      color: var(--tpi-surface);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptQuestionNavComponent {
  readonly items = input.required<readonly AttemptNavItem[]>();
  /** The question on screen, from 0. */
  readonly current = input.required<number>();
  /** Whether the student can jump to any question. */
  readonly free = input(true);

  readonly go = output<number>();

  /** How many questions have their whole answer, for the count over the grid. */
  readonly answered = computed(() => this.items().filter(item => item.answered).length);

  protected label(index: number, item: AttemptNavItem): string {
    if (index === this.current()) return 'theoretical.attempt.nav.current';
    if (item.fixed) return 'theoretical.attempt.nav.fixed';
    return item.answered ? 'theoretical.attempt.nav.answered' : 'theoretical.attempt.nav.pending';
  }
}
