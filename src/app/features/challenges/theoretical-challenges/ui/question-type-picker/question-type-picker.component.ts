import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  output,
} from '@angular/core';
import { TheoryItemType } from '../../data-access/theory-bank.models';
import { QuestionTypeIconComponent } from '../question-type-icon/question-type-icon.component';

/** One type of question the professor can pick: its name and what it asks for, in a line. */
export interface QuestionTypeChoice {
  type: TheoryItemType;
  title: string;
  description: string;
}

/**
 * The types in the order a professor is likely to use them (HU122): the first page holds the
 * six of every theory exam, the second one the rest. A type not listed goes last.
 */
export const QUESTION_TYPE_PRIORITY: readonly TheoryItemType[] = [
  'TRUE_FALSE',
  'MULTIPLE_CHOICE',
  'SHORT_ANSWER',
  'MATCHING',
  'OPEN_ANSWER',
  'MISSING_WORD',
  'NUMERIC',
  'ORDERING',
  'CLOZE',
  'CALCULATED',
  'CALCULATED_SIMPLE',
  'CALCULATED_MULTIPLE_CHOICE',
];

/** Types per page: the most used on the first one, the rest on the second. */
export const QUESTION_TYPE_PAGE_SIZE = 6;

const priorityOf = (type: TheoryItemType): number => {
  const at = QUESTION_TYPE_PRIORITY.indexOf(type);
  return at < 0 ? QUESTION_TYPE_PRIORITY.length : at;
};

/**
 * Picks the type of a question (HU122): one row per type, with its icon, its name and a short
 * description. The most used types are on the first page and the rest on the second, and the
 * parent shows the pager; the rows share one height, so they keep their size whatever the
 * form beside them needs. The chosen type stays marked while the professor writes it.
 */
@Component({
  selector: 'app-question-type-picker',
  imports: [QuestionTypeIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="type-list" role="group" [attr.aria-label]="label()">
      @for (choice of shown(); track choice.type) {
        <!-- Plain buttons with aria-pressed: a radio group would need the arrow keys and one tab stop. -->
        <!-- ui-kit#223: GenericListItem has no slot for our own icons nor a selected state yet. -->
        <button
          type="button"
          class="type-row"
          [class.selected]="choice.type === value()"
          [attr.aria-pressed]="choice.type === value()"
          [disabled]="locked() && choice.type !== value()"
          (click)="picked.emit(choice.type)"
        >
          <span class="type-icon" aria-hidden="true">
            <app-question-type-icon [type]="choice.type" [size]="26" />
          </span>
          <span class="type-text">
            <span class="type-title">{{ choice.title }}</span>
            <span class="type-description">{{ choice.description }}</span>
          </span>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    /*
     * Every row has the same height, whatever the form beside the list needs: the list only takes
     * what its rows take, so a long form never stretches the types. On a short window all the rows
     * give way by the same amount (down to a minimum) before the list scrolls, and even then it
     * shows no scrollbar: the list is still reachable with the wheel and the keyboard.
     */
    .type-list {
      flex: 0 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
      overflow-y: auto;
      scrollbar-width: none;
    }

    .type-list::-webkit-scrollbar {
      display: none;
    }

    .type-row {
      flex: 0 1 6.5rem;
      min-height: 3.5rem;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 0 var(--space-4);
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface-alt);
      color: var(--text-primary);
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition:
        border-color var(--duration-fast),
        background var(--duration-fast);
    }

    .type-row:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .type-row:hover:not(:disabled) {
      border-color: var(--border-highlight);
    }

    /* The type being written: a strong border and the accent behind its icon. */
    .type-row.selected {
      border: 2px solid var(--accent-secondary);
      background: var(--bg-surface);
    }

    .type-row.selected .type-icon {
      background: var(--accent-secondary);
      color: var(--on-accent-secondary);
    }

    /*
     * Arcade: each type is a key of a calculator. It stands on its edge, rises a little under
     * the pointer and sinks when pressed; the chosen one stays pressed while it is written.
     */
    :host-context(html:not([data-appearance='sober'])) .type-list {
      gap: 16px;
      padding: 6px 0 10px;
    }

    :host-context(html:not([data-appearance='sober'])) .type-row {
      transform: translateY(-4px);
      box-shadow:
        0 8px 0 var(--tpi-border),
        0 10px 0 var(--bg-app);
      transition:
        transform 90ms ease-out,
        box-shadow 90ms ease-out,
        border-color var(--duration-fast);
    }

    :host-context(html:not([data-appearance='sober'])) .type-row:hover:not(:disabled) {
      transform: translateY(-6px);
      box-shadow:
        0 10px 0 var(--tpi-border),
        0 12px 0 var(--bg-app);
    }

    :host-context(html:not([data-appearance='sober'])) .type-row:active,
    :host-context(html:not([data-appearance='sober'])) .type-row.selected {
      transform: translateY(4px);
      box-shadow:
        0 2px 0 var(--accent-secondary-fill),
        inset 0 4px 0 var(--bg-app);
    }

    :host-context(html:not([data-appearance='sober'])) .type-row.selected {
      border: 2px solid var(--accent-secondary);
      background: var(--bg-surface-alt);
    }

    @media (prefers-reduced-motion: reduce) {
      .type-row,
      :host-context(html:not([data-appearance='sober'])) .type-row {
        transition: none;
      }
    }

    .type-row:focus-visible {
      outline: 2px solid var(--border-highlight);
      outline-offset: 2px;
    }

    .type-icon {
      flex: none;
      display: inline-grid;
      place-items: center;
      width: 48px;
      height: 48px;
      border-radius: var(--radius-control);
      background: var(--bg-surface);
      color: var(--accent-secondary);
    }

    .type-text {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-width: 0;
    }

    .type-title {
      font-size: var(--fs-lead);
      font-weight: 600;
    }

    .type-description {
      font-size: var(--fs-ui);
      line-height: 1.35;
      color: var(--text-secondary);
    }
  `,
})
export class QuestionTypePickerComponent {
  readonly choices = input.required<readonly QuestionTypeChoice[]>();
  /** The type being written, marked in the list. */
  readonly value = input<TheoryItemType | null>(null);
  readonly label = input('');
  /** An existing question keeps its type: the others show but cannot be picked. */
  readonly locked = input(false);
  readonly picked = output<TheoryItemType>();

  /** Zero-based page, two-way with the pager the parent shows. */
  readonly page = model(0);

  readonly ordered = computed(() =>
    [...this.choices()].sort((a, b) => priorityOf(a.type) - priorityOf(b.type)),
  );

  readonly shown = computed(() =>
    this.ordered().slice(
      this.page() * QUESTION_TYPE_PAGE_SIZE,
      (this.page() + 1) * QUESTION_TYPE_PAGE_SIZE,
    ),
  );

  constructor() {
    // A type chosen from elsewhere (an edit, a change of type) shows the page it is on.
    effect(() => {
      const value = this.value();
      const at = this.ordered().findIndex(choice => choice.type === value);
      if (at >= 0) {
        this.page.set(Math.floor(at / QUESTION_TYPE_PAGE_SIZE));
      }
    });
  }
}
