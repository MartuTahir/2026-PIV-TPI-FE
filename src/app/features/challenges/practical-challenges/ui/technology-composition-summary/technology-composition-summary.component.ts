import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  ExecutionFunction,
  SelectionQuestion,
  SelectionResolution,
  TechnologyOption,
} from '../../data-access/technology-selection.models';
import { SelectionState } from '../../data-access/technology-selection.store';

const FUNCTIONS: readonly ExecutionFunction[] = ['BACKEND', 'FRONTEND'];

/**
 * What the backend answered for the picked technologies: the composition it resolved (each
 * technology with the function it executes as), the question it asks, the reason it refuses, or a
 * retryable failure. Everything shown comes from the answer; nothing is deduced here. The region is
 * live so a screen reader hears the answer change after each tick.
 */
@Component({
  selector: 'app-technology-composition-summary',
  imports: [GenericBadge, GenericButton, GenericCallout, GenericRadioGroup, GenericSpinner, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="summary"
      aria-live="polite"
      [attr.aria-busy]="state() === 'loading'"
      [attr.aria-label]="'technologySelector.summary.title' | t"
    >
      @switch (state()) {
        @case ('idle') {
          <p class="muted">{{ 'technologySelector.summary.idle' | t }}</p>
        }
        @case ('loading') {
          <generic-spinner [label]="'technologySelector.summary.loading' | t" />
        }
        @case ('error') {
          <generic-callout tone="danger" [title]="'technologySelector.summary.failed' | t">
            <p>{{ 'technologySelector.summary.failedHint' | t }}</p>
            <generic-button
              action
              variant="secondary"
              size="sm"
              type="button"
              (click)="retry.emit()"
            >
              {{ 'technologySelector.summary.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @case ('answered') {
          @if (result(); as answer) {
            @switch (answer.status) {
              @case ('RESOLVED') {
                <p class="title">{{ 'technologySelector.summary.resolved' | t }}</p>
                <ul class="components">
                  @for (component of answer.components; track component.technology) {
                    <li>
                      <span class="name">{{ nameOf(component.technology) }}</span>
                      <generic-badge tone="neutral" appearance="solid" size="sm">
                        {{ roleLabel(component.role) }}
                      </generic-badge>
                      <span class="muted">{{ component.runtime }}</span>
                    </li>
                  }
                </ul>
              }
              @case ('NEEDS_CLARIFICATION') {
                <generic-callout tone="info" [title]="'technologySelector.summary.needsTitle' | t">
                  <p>{{ clarificationText(answer) }}</p>
                </generic-callout>
              }
              @default {
                <generic-callout
                  tone="warning"
                  [title]="'technologySelector.summary.unsupportedTitle' | t"
                >
                  <p>{{ unsupportedText(answer) }}</p>
                </generic-callout>
              }
            }
          }
        }
      }
      @if (asksFunction()) {
        <generic-radio-group
          name="execution-function"
          [label]="'technologySelector.function.label' | t"
          [options]="functionOptions()"
          [value]="shownFunction()"
          (valueChange)="chooseFunction($event)"
        />
      }
    </section>
  `,
  styles: `
    .summary {
      display: grid;
      gap: 0.5rem;
      overflow-wrap: anywhere;
    }
    .title {
      margin: 0;
      font-weight: 600;
    }
    .muted {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .components {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .components li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .name {
      font-weight: 600;
    }
  `,
})
export class TechnologyCompositionSummaryComponent {
  private readonly i18n = inject(I18nPort);

  readonly state = input.required<SelectionState>();
  readonly result = input<SelectionResolution | undefined>(undefined);
  /** Catalog entries, to name each component. */
  readonly options = input<readonly TechnologyOption[]>([]);
  /** The question the backend asked, when it did. */
  readonly question = input<SelectionQuestion | undefined>(undefined);
  /** Whether the execution function picker is shown (the backend asked for it or resolved with one). */
  readonly asksFunction = input(false);
  /** The function the author chose; the backend's own answer shows while there is none. */
  readonly chosenFunction = input<ExecutionFunction | null>(null);

  readonly functionChosen = output<ExecutionFunction>();
  readonly retry = output<void>();

  protected readonly shownFunction = computed(
    () => this.chosenFunction() ?? this.result()?.executionFunction ?? undefined,
  );

  protected readonly functionOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    const offered = this.question()?.options.filter(isFunction) ?? FUNCTIONS;
    return offered.map(value => ({
      value,
      label: this.i18n.t(`technologySelector.function.${value}`),
    }));
  });

  protected nameOf(id: string): string {
    return this.options().find(option => option.id === id)?.name ?? id;
  }

  protected roleLabel(role: string): string {
    this.i18n.lang();
    const key = `technologySelector.role.${role}`;
    return this.i18n.has(key) ? this.i18n.t(key) : role;
  }

  protected clarificationText(answer: SelectionResolution): string {
    this.i18n.lang();
    const id = answer.questions[0]?.id;
    const key = `technologySelector.question.${id}`;
    return id && this.i18n.has(key) ? this.i18n.t(key) : (answer.message ?? '');
  }

  protected unsupportedText(answer: SelectionResolution): string {
    this.i18n.lang();
    const key = `technologySelector.unsupported.${answer.unsupportedReason}`;
    return answer.unsupportedReason && this.i18n.has(key)
      ? this.i18n.t(key)
      : (answer.message ?? this.i18n.t('technologySelector.unsupported.generic'));
  }

  protected chooseFunction(value: string | undefined): void {
    if (isFunction(value)) this.functionChosen.emit(value);
  }
}

function isFunction(value: unknown): value is ExecutionFunction {
  return value === 'BACKEND' || value === 'FRONTEND';
}
