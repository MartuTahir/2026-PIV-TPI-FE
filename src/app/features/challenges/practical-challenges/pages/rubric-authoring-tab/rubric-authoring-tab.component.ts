import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';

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

import {
  GradingEvaluator,
  LlmGradingEvaluator,
  LlmGradingRubricRequest,
  LlmRubricIssue,
  LlmRubricValidationError,
  draftOf,
  requestOf,
  validateLlmRubric,
} from '../../data-access/llm-grading-rubric.models';
import { LlmGradingRubricService } from '../../data-access/llm-grading-rubric.service';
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

/** What the screen explains next to the evaluator control when it could not read or change it. */
interface EvaluatorFailure {
  readonly title: string;
  readonly message: string;
  /** Backend detail, shown verbatim when the API answered with a problem document. */
  readonly reason?: string;
  /** Whether the screen offers to read the evaluator again. */
  readonly retry: boolean;
}

/** One failed step of the activation: which write refused, and what the API answered. */
class ActivationStepFailure {
  constructor(
    readonly step: 'rubric' | 'evaluator',
    readonly cause: unknown,
  ) {}
}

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
            [(value)]="selection"
            (valueChange)="chooseEvaluator($event)"
          />
          <p class="evaluator-hint">{{ 'llmGradingRubric.evaluator.hint' | t }}</p>
          @if (evaluatorLoading()) {
            <p class="evaluator-status" role="status">
              {{ 'llmGradingRubric.evaluator.loading' | t }}
            </p>
          } @else if (evaluatorFailure(); as failure) {
            <generic-callout tone="warning" [title]="failure.title">
              <p>{{ failure.message }}</p>
              @if (failure.reason; as reason) {
                <p class="backend-reason">
                  {{ 'llmGradingRubric.evaluator.backendReason' | t }} {{ reason }}
                </p>
              }
              @if (failure.retry) {
                <generic-button action variant="secondary" size="sm" (click)="reloadEvaluator()">
                  {{ 'llmGradingRubric.errors.retry' | t }}
                </generic-button>
              }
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
          (cancelled)="cancelLlm()"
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
  private readonly destroyRef = inject(DestroyRef);

  readonly saving = signal(false);
  readonly costOpen = signal(false);
  readonly evaluatorSaving = signal(false);
  /** Failure the screen explains next to the evaluator control. */
  readonly evaluatorError = signal<EvaluatorFailure | null>(null);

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
  /**
   * What the control shows. The kit writes the clicked option here; the switch only keeps it once
   * the backend confirms, so a rejected activation snaps back to the evaluator that is in force.
   */
  readonly selection = linkedSignal<GradingEvaluator>(() => this.evaluator());
  readonly evaluatorLoading = computed(
    () => this.aiEnabled() && !this.evaluatorResource.hasValue() && !this.evaluatorResource.error(),
  );
  /**
   * What the evaluator control explains: a rejected switch with its reason, or a read that could not
   * confirm the evaluator (the safe `INTERNAL` is shown meanwhile).
   */
  readonly evaluatorFailure = computed<EvaluatorFailure | null>(() => {
    const failure = this.evaluatorError();
    if (failure) return failure;
    if (!this.evaluatorResource.error()) return null;
    return {
      title: this.i18n.t('llmGradingRubric.evaluator.readError'),
      message: this.i18n.t('llmGradingRubric.evaluator.readErrorBody'),
      retry: true,
    };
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
    this.destroyRef.onDestroy(() => this.service.select(undefined));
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
    const current = this.evaluator();
    // The control follows the backend: a click that cannot change anything leaves the saved value.
    if (this.evaluatorSaving() || value === current) {
      this.selection.set(current);
      return;
    }
    // Switching swaps the editor on screen: its unsaved changes would be lost without a word.
    if (this.isDirty()) {
      this.selection.set(current);
      this.evaluatorError.set({
        title: this.i18n.t('llmGradingRubric.evaluator.unsavedTitle'),
        message: this.i18n.t('llmGradingRubric.evaluator.unsavedBody'),
        retry: false,
      });
      return;
    }
    if (value === 'LLM') {
      this.selection.set(current);
      this.costOpen.set(true);
      return;
    }
    this.applyEvaluator('INTERNAL');
  }

  /** Leaves the confirmation without touching anything: the control goes back to the real value. */
  cancelLlm(): void {
    this.costOpen.set(false);
    this.selection.set(this.evaluator());
  }

  confirmLlm(): void {
    this.costOpen.set(false);
    this.activateLlm();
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
    this.llm
      .selectEvaluator(this.challengeId(), evaluator)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: selected => this.evaluatorSaved(selected, evaluator),
        error: (failure: unknown) => this.evaluatorRejected(failure),
      });
  }

  /**
   * Turns `LLM` on. The backend refuses to grade with the LLM before the challenge has rubric
   * content, so the editor content (or the template that seeds it) is validated and stored first;
   * the evaluator is written only once the rubric was accepted. Nothing is activated optimistically:
   * any rejection leaves the switch and the rubric exactly where they were.
   */
  private activateLlm(): void {
    const challengeId = this.challengeId();
    this.evaluatorError.set(null);
    this.evaluatorSaving.set(true);
    this.llm
      .readRubric(challengeId)
      .pipe(
        // A stored rubric was already accepted by the backend: it only tells us there is nothing to write.
        switchMap(stored =>
          stored ? of<LlmGradingRubricRequest | null>(null) : this.rubricToSave(),
        ),
        switchMap(request =>
          request
            ? this.llm.save(challengeId, request).pipe(
                map(() => undefined),
                catchError(failure =>
                  throwError(() => new ActivationStepFailure('rubric', failure)),
                ),
              )
            : of(undefined),
        ),
        switchMap(() =>
          this.llm
            .selectEvaluator(challengeId, 'LLM')
            .pipe(
              catchError(failure =>
                throwError(() => new ActivationStepFailure('evaluator', failure)),
              ),
            ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: selected => this.evaluatorSaved(selected, 'LLM'),
        error: (failure: unknown) => this.evaluatorRejected(failure),
      });
  }

  /**
   * @returns the template content, validated with the same rules as the editor; it fails with
   * {@link LlmRubricValidationError} when the teacher has to fix it before anything is written
   */
  private rubricToSave(): Observable<LlmGradingRubricRequest> {
    return this.llm.readTemplate().pipe(
      map(template => draftOf(template)),
      map(draft => {
        const issues = validateLlmRubric(draft);
        if (issues.length > 0) throw new LlmRubricValidationError(issues);
        return requestOf(draft);
      }),
    );
  }

  private evaluatorSaved(selected: LlmGradingEvaluator, evaluator: GradingEvaluator): void {
    this.evaluatorSaving.set(false);
    this.evaluatorResource.set(selected);
    this.selection.set(selected.evaluator);
    this.toast.success(
      this.i18n.t(
        evaluator === 'LLM'
          ? 'llmGradingRubric.evaluator.activated'
          : 'llmGradingRubric.evaluator.deactivated',
      ),
    );
  }

  /** Explains a rejected switch and puts the control back on the evaluator that is still in force. */
  private evaluatorRejected(failure: unknown): void {
    this.evaluatorSaving.set(false);
    this.evaluatorError.set(
      failure instanceof LlmRubricValidationError
        ? {
            title: this.i18n.t('llmGradingRubric.evaluator.invalidRubric'),
            message: this.i18n.t('llmGradingRubric.evaluator.invalidRubricBody', {
              reasons: this.describeIssues(failure.issues),
            }),
            retry: false,
          }
        : this.backendFailure(failure),
    );
    this.selection.set(this.evaluator());
  }

  /** @returns the backend answer of a failed step, or a generic retry when it carried none. */
  private backendFailure(failure: unknown): EvaluatorFailure {
    const step = failure instanceof ActivationStepFailure ? failure.step : null;
    const cause = failure instanceof ActivationStepFailure ? failure.cause : failure;
    const status = cause instanceof WriteHttpError ? cause.status : undefined;
    const reason =
      cause instanceof WriteHttpError ? (cause.detail ?? cause.title ?? cause.code) : undefined;
    const title = this.i18n.t('llmGradingRubric.evaluator.changeError');

    if (status === 403) {
      return {
        title,
        message: this.i18n.t('llmGradingRubric.errors.forbidden'),
        reason,
        retry: false,
      };
    }
    if (status === 400) {
      return {
        title,
        message: this.i18n.t(
          step === 'rubric'
            ? 'llmGradingRubric.errors.save'
            : 'llmGradingRubric.evaluator.needsRubric',
        ),
        reason,
        retry: false,
      };
    }
    return {
      title,
      message: this.i18n.t('llmGradingRubric.evaluator.changeErrorBody'),
      reason,
      retry: false,
    };
  }

  /** @returns the issue messages the LLM editor would show, joined for the evaluator notice. */
  private describeIssues(issues: readonly LlmRubricIssue[]): string {
    return issues
      .map(issue => this.i18n.t(`llmGradingRubric.validation.${issue.key}`, issue.params))
      .join(' ');
  }
}
