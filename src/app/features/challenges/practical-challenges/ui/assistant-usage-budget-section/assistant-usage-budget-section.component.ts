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
  ASSISTANT_USAGE_BUDGET_KEYS,
  ASSISTANT_USAGE_BUDGET_MAX,
  ASSISTANT_USAGE_BUDGET_MIN,
  AssistantUsageBudget,
  AssistantUsageBudgetDraft,
  AssistantUsageBudgetIssue,
  AssistantUsageBudgetKey,
  AssistantUsageBudgetRequest,
  budgetDraftOf,
  budgetFieldsEqual,
  budgetIssueOf,
  budgetRequestOf,
} from '../../data-access/assistant-usage-budget.models';

const ISSUE_KEYS: Record<AssistantUsageBudgetIssue, Record<AssistantUsageBudgetKey, string>> = {
  required: {
    maxTurns: 'assistantUsageBudget.errors.required',
    maxSteps: 'assistantUsageBudget.errors.required',
  },
  'not-integer': {
    maxTurns: 'assistantUsageBudget.errors.notInteger',
    maxSteps: 'assistantUsageBudget.errors.notInteger',
  },
  'too-small': {
    maxTurns: 'assistantUsageBudget.errors.tooSmall',
    maxSteps: 'assistantUsageBudget.errors.tooSmall',
  },
  'too-large': {
    maxTurns: 'assistantUsageBudget.errors.tooLargeTurns',
    maxSteps: 'assistantUsageBudget.errors.tooLargeSteps',
  },
};

/**
 * Turn and step budget of the AI assistant per attempt, set by the teacher on the challenge. Each
 * dimension is unlimited or a custom whole number. Presentational: the page reads and saves.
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
          @for (key of keys; track key) {
            <div class="field" [attr.data-testid]="'usage-budget-' + key">
              <p class="field-title">{{ labelKeys[key] | t }}</p>
              <generic-segmented
                [label]="labelKeys[key] | t"
                [options]="modeOptions()"
                [value]="draft()[key].mode"
                [fullWidth]="true"
                (valueChange)="changeMode(key, $event)"
              />
              @if (draft()[key].mode === 'custom') {
                <generic-input
                  type="number"
                  inputmode="numeric"
                  [label]="'assistantUsageBudget.customLabel' | t"
                  [hint]="hintKeys[key] | t"
                  [unit]="unitKeys[key] | t"
                  [value]="draft()[key].value"
                  [min]="min"
                  [max]="maxOf[key]"
                  [step]="1"
                  [disabled]="saving() || readOnly()"
                  [error]="messageFor(key)"
                  (valueChange)="changeValue(key, $event)"
                />
              } @else {
                <p class="unlimited-hint">{{ 'assistantUsageBudget.unlimitedHint' | t }}</p>
              }
            </div>
          }

          @if (draft().maxTurns.mode === 'unlimited') {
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

  /** The teacher asked to save these two values. */
  readonly saveBudget = output<AssistantUsageBudgetRequest>();
  /** The teacher asked to read the budget again. */
  readonly retry = output<void>();

  protected readonly keys = ASSISTANT_USAGE_BUDGET_KEYS;
  protected readonly min = ASSISTANT_USAGE_BUDGET_MIN;
  protected readonly maxOf = ASSISTANT_USAGE_BUDGET_MAX;
  private readonly i18n = inject(I18nPort);
  protected readonly labelKeys: Record<AssistantUsageBudgetKey, string> = {
    maxTurns: 'assistantUsageBudget.turns.label',
    maxSteps: 'assistantUsageBudget.steps.label',
  };
  protected readonly hintKeys: Record<AssistantUsageBudgetKey, string> = {
    maxTurns: 'assistantUsageBudget.turns.hint',
    maxSteps: 'assistantUsageBudget.steps.hint',
  };
  protected readonly unitKeys: Record<AssistantUsageBudgetKey, string> = {
    maxTurns: 'assistantUsageBudget.turns.unit',
    maxSteps: 'assistantUsageBudget.steps.unit',
  };

  protected readonly modeOptions = computed(() => {
    this.i18n.lang();
    const disabled = this.saving() || this.readOnly();
    return [
      { value: 'unlimited', label: this.i18n.t('assistantUsageBudget.mode.unlimited'), disabled },
      { value: 'custom', label: this.i18n.t('assistantUsageBudget.mode.custom'), disabled },
    ];
  });

  /** State of the fields; it restarts from the stored budget whenever that changes. */
  protected readonly draft = linkedSignal<AssistantUsageBudgetDraft>(() =>
    budgetDraftOf(this.budget()),
  );

  private readonly issues = computed(() => {
    const draft = this.draft();
    return Object.fromEntries(
      ASSISTANT_USAGE_BUDGET_KEYS.map(key => [key, budgetIssueOf(key, draft[key])]),
    ) as Record<AssistantUsageBudgetKey, AssistantUsageBudgetIssue | null>;
  });

  private readonly changed = computed(() => {
    const saved = budgetDraftOf(this.budget());
    const draft = this.draft();
    return ASSISTANT_USAGE_BUDGET_KEYS.some(key => !budgetFieldsEqual(saved[key], draft[key]));
  });

  /** The teacher edited the budget and has not saved it yet. */
  readonly dirty = computed(() => !this.readOnly() && this.changed());

  /** Saving needs write access, valid fields, a change and no save in flight. */
  readonly canSave = computed(
    () =>
      !this.readOnly() &&
      !this.saving() &&
      this.changed() &&
      ASSISTANT_USAGE_BUDGET_KEYS.every(key => this.issues()[key] === null),
  );

  protected changeMode(key: AssistantUsageBudgetKey, mode: string): void {
    if (this.readOnly() || (mode !== 'unlimited' && mode !== 'custom')) return;
    this.draft.update(current => ({
      ...current,
      [key]: { ...current[key], mode },
    }));
  }

  protected changeValue(key: AssistantUsageBudgetKey, value: string): void {
    this.draft.update(current => ({ ...current, [key]: { ...current[key], value } }));
  }

  protected messageFor(key: AssistantUsageBudgetKey): string {
    const issue = this.issues()[key];
    return issue ? this.i18n.t(ISSUE_KEYS[issue][key]) : '';
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.canSave()) this.saveBudget.emit(budgetRequestOf(this.draft()));
  }
}
