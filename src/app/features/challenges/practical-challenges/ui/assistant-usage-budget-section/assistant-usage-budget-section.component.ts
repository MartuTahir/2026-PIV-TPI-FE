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
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSegmented,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  ASSISTANT_USAGE_BUDGET_MAX,
  ASSISTANT_USAGE_BUDGET_MIN,
  AssistantUsageBudget,
  AssistantUsageBudgetField,
  AssistantUsageBudgetIssue,
  AssistantUsageBudgetRequest,
  budgetFieldOf,
  budgetFieldsEqual,
  budgetIssueOf,
  budgetRequestOf,
} from '../../data-access/assistant-usage-budget.models';

const ISSUE_KEYS: Record<AssistantUsageBudgetIssue, string> = {
  required: 'assistantUsageBudget.errors.required',
  'not-integer': 'assistantUsageBudget.errors.notInteger',
  'too-small': 'assistantUsageBudget.errors.tooSmall',
  'too-large': 'assistantUsageBudget.errors.tooLarge',
};

/**
 * Turn budget of the AI assistant per attempt, set by the teacher on the challenge. The turns
 * are unlimited or a custom whole number; steps are only a metric and are not limited. Presentational: the page reads and saves.
 */
@Component({
  selector: 'app-assistant-usage-budget-section',
  imports: [GenericButton, GenericCallout, GenericInput, GenericSegmented, GenericSkeleton, TPipe],
  template: `
    <section
      class="budget"
      data-testid="usage-budget-section"
      [attr.aria-busy]="loading()"
      aria-labelledby="assistant-usage-budget-title"
    >
      <header class="heading">
        <h2 id="assistant-usage-budget-title">{{ 'assistantUsageBudget.title' | t }}</h2>
        <p class="intro">{{ 'assistantUsageBudget.intro' | t }}</p>
      </header>

      @if (loading()) {
        <generic-skeleton variant="card" [lines]="3" />
      } @else if (loadFailed() && loadStatus() === 403) {
        <generic-callout
          class="load-forbidden"
          tone="warning"
          [title]="'assistantUsageBudget.errors.loadForbidden' | t"
        >
          <p>{{ 'assistantUsageBudget.errors.loadForbiddenBody' | t }}</p>
        </generic-callout>
      } @else if (loadFailed() && loadStatus() === 404) {
        <generic-callout
          class="load-not-found"
          tone="warning"
          [title]="'assistantUsageBudget.errors.loadNotFound' | t"
        >
          <p>{{ 'assistantUsageBudget.errors.loadNotFoundBody' | t }}</p>
        </generic-callout>
      } @else if (loadFailed()) {
        <generic-callout
          class="load-error"
          tone="danger"
          [title]="'assistantUsageBudget.errors.load' | t"
        >
          <p>{{ 'assistantUsageBudget.errors.loadBody' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="retry.emit()">
            {{ 'assistantUsageBudget.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <generic-callout
          class="scope-note"
          tone="info"
          density="compact"
          [title]="'assistantUsageBudget.scopeNote' | t"
        />
        @if (readOnly()) {
          <generic-callout
            class="read-only-note"
            tone="info"
            density="compact"
            [title]="'assistantUsageBudget.readOnly' | t"
          />
        }

        <form class="fields" novalidate (submit)="submit($event)">
          <div class="field" data-testid="usage-budget-maxTurns">
            <p class="field-title">{{ 'assistantUsageBudget.turns.label' | t }}</p>
            <generic-segmented
              [label]="'assistantUsageBudget.turns.label' | t"
              [options]="modeOptions()"
              [value]="draft().mode"
              [fullWidth]="true"
              (valueChange)="changeMode($event)"
            />
            @if (draft().mode === 'custom') {
              <generic-input
                type="number"
                inputmode="numeric"
                [label]="'assistantUsageBudget.customLabel' | t"
                [hint]="'assistantUsageBudget.turns.hint' | t"
                [unit]="'assistantUsageBudget.turns.unit' | t"
                [value]="draft().value"
                [min]="min"
                [max]="max"
                [step]="1"
                [disabled]="saving() || readOnly()"
                [error]="message()"
                (valueChange)="changeValue($event)"
              />
            } @else {
              <p class="unlimited-hint">{{ 'assistantUsageBudget.unlimitedHint' | t }}</p>
            }
          </div>

          @if (draft().mode === 'unlimited') {
            <generic-callout
              class="cost-note"
              tone="warning"
              density="compact"
              [title]="'assistantUsageBudget.costNote' | t"
            />
          }

          @if (!readOnly()) {
            <div class="actions">
              <generic-button type="submit" variant="primary" [disabled]="!canSave()">
                {{ (saving() ? 'assistantUsageBudget.saving' : 'assistantUsageBudget.save') | t }}
              </generic-button>
            </div>
          }
        </form>
      }
    </section>
  `,
  styleUrl: './assistant-usage-budget-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantUsageBudgetSectionComponent {
  /** Stored budget, once loaded. */
  readonly budget = input<AssistantUsageBudget | undefined>();
  readonly loading = input(false);
  readonly loadFailed = input(false);
  /** HTTP status of the failed read (403 and 404 get their own message, no retry); null otherwise. */
  readonly loadStatus = input<number | null>(null);
  readonly saving = input(false);
  /** The viewer may read the budget but not change it. */
  readonly readOnly = input(false);

  /** The teacher asked to save this value. */
  readonly saveBudget = output<AssistantUsageBudgetRequest>();
  /** The teacher asked to read the budget again. */
  readonly retry = output<void>();

  protected readonly min = ASSISTANT_USAGE_BUDGET_MIN;
  protected readonly max = ASSISTANT_USAGE_BUDGET_MAX;
  private readonly i18n = inject(I18nPort);

  protected readonly modeOptions = computed(() => {
    this.i18n.lang();
    const disabled = this.saving() || this.readOnly();
    return [
      { value: 'unlimited', label: this.i18n.t('assistantUsageBudget.mode.unlimited'), disabled },
      { value: 'custom', label: this.i18n.t('assistantUsageBudget.mode.custom'), disabled },
    ];
  });

  /** State of the field; it restarts from the stored budget whenever that changes. */
  protected readonly draft = linkedSignal<AssistantUsageBudgetField>(() =>
    budgetFieldOf(this.budget()?.maxTurns),
  );

  private readonly issue = computed(() => budgetIssueOf(this.draft()));

  private readonly changed = computed(
    () => !budgetFieldsEqual(budgetFieldOf(this.budget()?.maxTurns), this.draft()),
  );

  /** The teacher edited the budget and has not saved it yet. */
  readonly dirty = computed(() => !this.readOnly() && this.changed());

  /** Saving needs write access, a valid field, a change and no save in flight. */
  readonly canSave = computed(
    () => !this.readOnly() && !this.saving() && this.changed() && this.issue() === null,
  );

  protected changeMode(mode: string): void {
    if (this.readOnly() || (mode !== 'unlimited' && mode !== 'custom')) return;
    this.draft.update(current => ({ ...current, mode }));
  }

  protected changeValue(value: string): void {
    this.draft.update(current => ({ ...current, value }));
  }

  protected message(): string {
    const issue = this.issue();
    return issue ? this.i18n.t(ISSUE_KEYS[issue]) : '';
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.canSave()) this.saveBudget.emit(budgetRequestOf(this.draft()));
  }
}
