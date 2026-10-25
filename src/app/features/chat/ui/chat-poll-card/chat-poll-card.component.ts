import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericProgress,
  GenericRadioGroup,
  GenericRadioOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ChatPoll } from '../../data-access/chat.models';

let nextPollCardId = 0;

/**
 * A poll inside its chat line: the question, the options with their votes and, while it is open,
 * the vote form. A single-choice poll takes one option (radio group), a multiple one up to
 * `maxSelections` (checkboxes). Voting again replaces the previous vote. Each result says its count
 * and share in text, so the bars are never the only cue.
 */
@Component({
  selector: 'app-chat-poll-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericProgress,
    GenericRadioGroup,
    TPipe,
  ],
  template: `
    <section class="poll" [attr.aria-labelledby]="questionId">
      <header class="poll__head">
        <p class="poll__eyebrow">{{ 'chat.poll.eyebrow' | t }}</p>
        <h3 class="poll__question" [id]="questionId">{{ poll().question }}</h3>
        <p class="poll__meta">
          {{ (poll().selectionMode === 'SINGLE' ? 'chat.poll.single' : 'chat.poll.multiple') | t }}
          · {{ 'chat.poll.voters' | t: { count: poll().totalVoters } }}
          @if (closed()) {
            <generic-badge tone="neutral" appearance="outline" size="sm">
              {{ 'chat.poll.closed' | t }}
            </generic-badge>
          }
        </p>
      </header>

      @if (!closed()) {
        @if (poll().selectionMode === 'SINGLE') {
          <generic-radio-group
            [name]="questionId + '-options'"
            [label]="'chat.poll.optionsLabel' | t"
            [options]="radioOptions()"
            [value]="selection()[0]"
            (valueChange)="pickSingle($event)"
          />
        } @else {
          <fieldset class="poll__options" [disabled]="busy()">
            <legend class="poll__legend">
              {{ 'chat.poll.pickUpTo' | t: { max: poll().maxSelections } }}
            </legend>
            @for (option of poll().options; track option.optionId) {
              <generic-checkbox
                [label]="option.text"
                [checked]="selection().includes(option.optionId)"
                [disabled]="busy() || (!selection().includes(option.optionId) && full())"
                (checkedChange)="toggle(option.optionId, $event)"
              />
            }
          </fieldset>
        }
      }

      <ul class="poll__results" [attr.aria-label]="'chat.poll.results' | t">
        @for (option of poll().options; track option.optionId) {
          <li class="poll__result">
            <span class="poll__result-text">
              {{ option.text }}
              @if (poll().myOptionIds.includes(option.optionId)) {
                <generic-badge tone="primary" appearance="soft" size="sm">
                  {{ 'chat.poll.yourVote' | t }}
                </generic-badge>
              }
            </span>
            <generic-progress
              size="sm"
              [value]="option.votes"
              [max]="poll().totalVoters || 1"
              [label]="option.text"
              [valueText]="resultText(option.votes)"
              [showValue]="false"
            />
            <span class="poll__result-count">{{ resultText(option.votes) }}</span>
          </li>
        }
      </ul>

      @if (!closed()) {
        <div class="poll__actions">
          <generic-button
            size="sm"
            type="button"
            [disabled]="!canVote()"
            (click)="vote.emit(selection())"
          >
            {{
              (busy()
                ? 'chat.poll.voting'
                : poll().myOptionIds.length > 0
                  ? 'chat.poll.changeVote'
                  : 'chat.poll.vote'
              ) | t
            }}
          </generic-button>
          @if (poll().canClose) {
            <generic-button
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="busy()"
              (click)="closePoll.emit()"
            >
              {{ 'chat.poll.close' | t }}
            </generic-button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .poll {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }

    .poll__head {
      display: grid;
      gap: var(--space-1);
    }

    .poll__eyebrow,
    .poll__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1);
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }

    .poll__question {
      margin: 0;
      font-size: var(--fs-body);
      overflow-wrap: anywhere;
    }

    .poll__options {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      border: 0;
    }

    .poll__legend {
      margin-bottom: var(--space-1);
      padding: 0;
      font-size: var(--fs-small);
    }

    .poll__results {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .poll__result {
      display: grid;
      gap: var(--space-1);
    }

    .poll__result-text {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1);
      overflow-wrap: anywhere;
    }

    .poll__result-count {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }

    .poll__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPollCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly poll = input.required<ChatPoll>();
  /** True while a vote or a close of this poll is in flight. */
  readonly busy = input(false);

  /** The options picked, replacing any previous vote. */
  readonly vote = output<readonly string[]>();
  /** The creator or the staff closed the poll. */
  readonly closePoll = output<void>();

  readonly questionId = `chat-poll-${nextPollCardId++}`;

  /** What the form has checked: the viewer's vote until they change it. */
  readonly selection = linkedSignal<readonly string[]>(() => this.poll().myOptionIds);

  readonly closed = computed(() => this.poll().status === 'CLOSED');

  /** A multiple-choice poll took as many options as it allows. */
  readonly full = computed(() => this.selection().length >= this.poll().maxSelections);

  readonly radioOptions = computed<GenericRadioOption[]>(() =>
    this.poll().options.map(option => ({
      value: option.optionId,
      label: option.text,
      disabled: this.busy(),
    })),
  );

  /** A valid choice that differs from the vote already counted. */
  readonly canVote = computed(() => {
    const picked = this.selection();
    const poll = this.poll();
    if (this.busy() || this.closed() || picked.length === 0) return false;
    if (poll.selectionMode === 'SINGLE' && picked.length !== 1) return false;
    if (picked.length > poll.maxSelections) return false;
    const mine = new Set(poll.myOptionIds);
    return picked.length !== mine.size || picked.some(id => !mine.has(id));
  });

  pickSingle(optionId: string | undefined): void {
    this.selection.set(optionId ? [optionId] : []);
  }

  toggle(optionId: string, checked: boolean): void {
    this.selection.update(current => {
      const without = current.filter(id => id !== optionId);
      return checked ? [...without, optionId] : without;
    });
  }

  /** "3 votos (60 %)": the count and the share, readable without the bar. */
  resultText(votes: number): string {
    const total = this.poll().totalVoters;
    const percent = total > 0 ? Math.round((votes / total) * 100) : 0;
    return this.i18n.t('chat.poll.result', { count: votes, percent });
  }
}
