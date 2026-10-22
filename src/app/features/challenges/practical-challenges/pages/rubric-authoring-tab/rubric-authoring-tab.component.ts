import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

import { GradingEvaluator } from '../../data-access/llm-grading-rubric.models';
import {
  LlmGradingRubricService,
  LlmRubricWriteError,
} from '../../data-access/llm-grading-rubric.service';
import { languageFailureKey, WriteHttpError } from '../../data-access/write-http-error';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { EvaluationRubricRequest } from '../../data-access/rubric-authoring.models';
import {
  RubricAuthoringService,
  RubricWriteError,
} from '../../data-access/rubric-authoring.service';
import { LlmGradingRubricTabComponent } from '../llm-grading-rubric-tab/llm-grading-rubric-tab.component';
import { RubricEditorComponent } from '../../ui/rubric-editor/rubric-editor.component';

/** The evaluator control: the labels say what each one grades with, not just its enum name. */
const EVALUATOR_OPTIONS: readonly GenericSegmentedOption[] = [
  { value: 'INTERNAL', label: 'llmGradingRubric.evaluator.internal' },
  { value: 'LLM', label: 'llmGradingRubric.evaluator.llm' },
];

/**
 * Container of the rubric tab of the authoring screen.
 *
 * When the course has AI enabled, it adds the evaluator selection on top of the tab. `INTERNAL`
 * keeps the institutional editor exactly as it was; `LLM` swaps it for the challenge-owned LLM
 * rubric, whose first save starts from the backend template. A course without AI never sees the
 * selector and never sends an LLM-related request.
 */
@Component({
  selector: 'app-rubric-authoring-tab',
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericSegmented,
    GenericSpinner,
    LlmGradingRubricTabComponent,
    RubricEditorComponent,
    TPipe,
  ],
  template: `
    <div class="rubric-tab" [attr.aria-busy]="isLoading() || evaluatorLoading()">
      @if (aiEnabled()) {
        <section class="evaluator" [attr.aria-busy]="evaluatorLoading()">
          <generic-segmented
            [label]="'llmGradingRubric.evaluator.label' | t"
            [options]="evaluatorOptions()"
            [value]="evaluator()"
            (valueChange)="chooseEvaluator($event)"
          />
          <p class="evaluator-hint">{{ 'llmGradingRubric.evaluator.hint' | t }}</p>
          @if (evaluatorLoading()) {
            <p class="evaluator-status" role="status">
              {{ 'llmGradingRubric.evaluator.loading' | t }}
            </p>
          } @else if (evaluatorFailure(); as failure) {
            <generic-callout tone="warning" [title]="'llmGradingRubric.evaluator.readError' | t">
              <p>{{ failure }}</p>
              <generic-button action variant="secondary" size="sm" (click)="reloadEvaluator()">
                {{ 'llmGradingRubric.errors.retry' | t }}
              </generic-button>
            </generic-callout>
          }
        </section>
      }

      @if (showLlm()) {
        <app-llm-grading-rubric-tab [challengeId]="challengeId()" />
      } @else if (isReady()) {
        <app-rubric-editor
          [profiles]="service.profiles.value() ?? []"
          [rubric]="service.rubric.value()!"
          [languageDescriptor]="languageCatalog.descriptor(service.rubric.value()!.language)"
          [saving]="saving()"
          (saved)="save($event)"
        />
      } @else if (hasError()) {
        <generic-callout tone="danger" [title]="'rubricAuthoring.loadError' | t">
          <p>{{ 'rubricAuthoring.loadErrorDescription' | t }}</p>
          <generic-button variant="secondary" size="sm" (click)="service.reload()">
            {{ 'rubricAuthoring.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <div class="rubric-loading" aria-live="polite">
          <generic-spinner [label]="'rubricAuthoring.loading' | t" />
          <p>{{ 'rubricAuthoring.loading' | t }}</p>
        </div>
      }

      @if (aiEnabled()) {
        <generic-confirm-modal
          [open]="costOpen()"
          [title]="'llmGradingRubric.evaluator.costTitle' | t"
          [message]="'llmGradingRubric.evaluator.costBody' | t"
          [confirmLabel]="'llmGradingRubric.evaluator.activate' | t"
          [cancelLabel]="'llmGradingRubric.evaluator.cancel' | t"
          (confirmed)="confirmLlm()"
          (cancelled)="costOpen.set(false)"
        >
          <ul class="cost-list">
            <li>{{ 'llmGradingRubric.evaluator.costPointOne' | t }}</li>
            <li>{{ 'llmGradingRubric.evaluator.costPointTwo' | t }}</li>
            <li>{{ 'llmGradingRubric.evaluator.costPointThree' | t }}</li>
          </ul>
        </generic-confirm-modal>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .rubric-tab {
      display: grid;
      gap: 1.25rem;
    }

    .evaluator {
      display: grid;
      gap: 0.5rem;
      padding: 0.9rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface-subtle);
    }

    .evaluator-hint,
    .evaluator-status {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .cost-list {
      margin: 0;
      padding-left: 1.1rem;
    }

    .rubric-loading {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .rubric-loading p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricAuthoringTabComponent {
  readonly challengeId = input.required<string>();
  /** Whether the course has AI enabled; it gates every LLM read and the evaluator control. */
  readonly aiEnabled = input(false);

  readonly service = inject(RubricAuthoringService);
  readonly languageCatalog = inject(LanguageCatalogService);
  private readonly llm = inject(LlmGradingRubricService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly saving = signal(false);
  readonly costOpen = signal(false);
  readonly evaluatorSaving = signal(false);
  /** Failure the screen explains next to the evaluator control. */
  readonly evaluatorError = signal<string | null>(null);

  readonly evaluatorOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const locked = this.evaluatorLoading() || this.evaluatorSaving();
    return EVALUATOR_OPTIONS.map(option => ({
      ...option,
      label: this.i18n.t(option.label),
      disabled: locked,
    }));
  });

  /**
   * Evaluator of the selected challenge. A course without AI never reads it, so the tab behaves
   * exactly as before for those courses; a failed read falls back to the safe `INTERNAL`.
   */
  private readonly evaluatorResource = this.llm.evaluator(() =>
    this.aiEnabled() ? this.challengeId() : undefined,
  );
  readonly evaluator = computed<GradingEvaluator>(() => {
    const value = this.evaluatorResource.hasValue() ? this.evaluatorResource.value() : undefined;
    return value?.challengeId === this.challengeId() ? value.evaluator : 'INTERNAL';
  });
  readonly evaluatorLoading = computed(
    () => this.aiEnabled() && !this.evaluatorResource.hasValue() && !this.evaluatorResource.error(),
  );
  /**
   * What the evaluator control explains: a failed selection, or a read that could not confirm the
   * evaluator (the safe `INTERNAL` is shown meanwhile).
   */
  readonly evaluatorFailure = computed(() => {
    if (this.evaluatorError()) return this.evaluatorError();
    return this.evaluatorResource.error()
      ? this.i18n.t('llmGradingRubric.evaluator.readErrorBody')
      : null;
  });
  /** Only when the challenge really grades with the LLM does the tab show its own rubric. */
  readonly showLlm = computed(() => this.aiEnabled() && this.evaluator() === 'LLM');

  readonly isReady = computed(
    () => this.service.profiles.hasValue() && this.service.rubric.hasValue(),
  );
  readonly hasError = computed(
    () => !!this.service.profiles.error() || !!this.service.rubric.error(),
  );
  readonly isLoading = computed(() => !this.isReady() && !this.hasError());

  private readonly editor = viewChild(RubricEditorComponent);
  private readonly llmTab = viewChild(LlmGradingRubricTabComponent);

  /** How many things differ from the saved rubric; the page shows it in its header. */
  readonly pendingChanges = computed(() =>
    this.showLlm()
      ? (this.llmTab()?.pendingChanges() ?? 0)
      : (this.editor()?.pendingChanges() ?? 0),
  );
  /** Whether there is something to save or discard. */
  readonly isDirty = computed(() => this.pendingChanges() > 0);
  /** Shares the active editor button's validation, including confirmation of an unchanged preset. */
  readonly canSaveChanges = computed(
    () =>
      !this.saving() &&
      (this.showLlm() ? (this.llmTab()?.canSave() ?? false) : (this.editor()?.canSave() ?? false)),
  );

  constructor() {
    effect(() => this.service.select(this.challengeId()));
    inject(DestroyRef).onDestroy(() => this.service.select(undefined));
  }

  /** Saves from outside the editor with the same path as its own button. */
  saveChanges(): void {
    if (!this.canSaveChanges()) return;
    if (this.showLlm()) {
      this.llmTab()?.save();
      return;
    }
    this.editor()?.save();
  }

  /** Goes back to the last saved rubric. */
  discardChanges(): void {
    if (this.saving()) return;
    if (this.showLlm()) {
      this.llmTab()?.reset();
      return;
    }
    this.editor()?.reset();
  }

  reloadEvaluator(): void {
    this.evaluatorError.set(null);
    this.evaluatorResource.reload();
  }

  /** Selecting `LLM` asks for confirmation first: it turns on the paid evaluator. */
  chooseEvaluator(value: string): void {
    if (value === this.evaluator() || this.evaluatorSaving()) return;
    if (value === 'LLM') {
      this.costOpen.set(true);
      return;
    }
    this.applyEvaluator('INTERNAL');
  }

  confirmLlm(): void {
    this.costOpen.set(false);
    this.applyEvaluator('LLM');
  }

  save(request: EvaluationRubricRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.service.save(request).subscribe({
      next: saved => {
        this.service.rubric.set(saved);
        this.saving.set(false);
        this.toast.success(this.i18n.t('rubricAuthoring.saved'));
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (error instanceof RubricWriteError && error.status === 409) {
          // The rubric changed meanwhile: read it again and show the stored one.
          this.service.rubric.reload();
          this.toast.warning(this.i18n.t('rubricAuthoring.conflict'));
          return;
        }
        // A 400 explains itself (an unknown style check, an empty list with weight on Style):
        // show the backend text as it comes next to the generic message.
        const detail =
          error instanceof RubricWriteError && error.status === 400 ? error.detail : undefined;
        this.toast.error(
          this.i18n.t(
            error instanceof WriteHttpError
              ? (languageFailureKey(error.code ?? error.type) ?? 'rubricAuthoring.saveError')
              : 'rubricAuthoring.saveError',
          ),
          detail,
        );
      },
    });
  }

  private applyEvaluator(evaluator: GradingEvaluator): void {
    this.evaluatorError.set(null);
    this.evaluatorSaving.set(true);
    this.llm.selectEvaluator(this.challengeId(), evaluator).subscribe({
      next: selected => {
        this.evaluatorSaving.set(false);
        this.evaluatorResource.set(selected);
        this.toast.success(
          this.i18n.t(
            evaluator === 'LLM'
              ? 'llmGradingRubric.evaluator.activated'
              : 'llmGradingRubric.evaluator.deactivated',
          ),
        );
      },
      error: (failure: unknown) => {
        this.evaluatorSaving.set(false);
        this.evaluatorError.set(
          this.i18n.t(
            failure instanceof LlmRubricWriteError && failure.status === 400
              ? 'llmGradingRubric.evaluator.needsRubric'
              : 'llmGradingRubric.evaluator.saveError',
          ),
        );
        this.evaluatorResource.reload();
      },
    });
  }
}
