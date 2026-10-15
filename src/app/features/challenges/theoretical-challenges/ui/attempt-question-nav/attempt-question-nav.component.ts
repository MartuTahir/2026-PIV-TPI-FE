import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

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
  imports: [TPipe],
  template: `
    <nav class="question-nav" [attr.aria-label]="'theoretical.attempt.nav.label' | t">
      <ol class="grid">
        @for (item of items(); track $index) {
          <li>
            @if (free()) {
              <button
                type="button"
                class="cell"
                [class.is-current]="$index === current()"
                [class.is-answered]="item.answered"
                [attr.aria-current]="$index === current() ? 'step' : null"
                [attr.aria-label]="label($index, item) | t: { position: $index + 1 }"
                (click)="go.emit($index)"
              >
                {{ $index + 1 }}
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
              </span>
            }
          </li>
        }
      </ol>
      @if (!free()) {
        <p class="hint">{{ 'theoretical.attempt.nav.sequentialHint' | t }}</p>
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .question-nav {
      display: grid;
      gap: 0.6rem;
      padding: 0.85rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-lg);
      background: var(--tpi-surface);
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

    .cell.is-fixed {
      opacity: 0.6;
    }

    .cell.is-current {
      border-color: var(--tpi-primary);
      background: var(--tpi-primary);
      color: var(--tpi-surface);
    }

    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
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

  protected label(index: number, item: AttemptNavItem): string {
    if (index === this.current()) return 'theoretical.attempt.nav.current';
    if (item.fixed) return 'theoretical.attempt.nav.fixed';
    return item.answered ? 'theoretical.attempt.nav.answered' : 'theoretical.attempt.nav.pending';
  }
}
