import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, switchMap } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ToastService } from '../../../../core/services/toast.service';
<<<<<<< HEAD
import { AUTHORING_SCOPE, PLATFORM_SCOPE } from '../../data-access/authoring-scope';
import { blankDraft, CaseDraft, caseProblemCount, I18nText } from '../../data-access/bundle-draft';
import { describeBundleError } from '../../data-access/bundle-errors';
=======
import { AUTHORING_SCOPE } from '../../data-access/authoring-scope';
import { blankDraft, CaseDraft, caseProblemCount, I18nText } from '../../data-access/bundle-draft';
import { describeBundleError } from '../../data-access/bundle-errors';
import { modelFailureKey } from '../../data-access/calibration-models';
>>>>>>> origin/develop
import { failureAnswer } from '../../data-access/calibration.models';
import { isFinishedJob, pollJob } from '../../data-access/job-polling';
import { authoringErrorCode, RubricAuthoringService } from '../../data-access/rubric-authoring-api';
import {
  AUTHORING_LIMITS,
  AuthoringOrigin,
  GoldenCasesBundle,
  GoldenCasesProposalInput,
  GoldenSetConfirmationInput,
  RubricBundle,
  RubricBundleError,
} from '../../data-access/rubric-authoring.models';
import { rubricStartOf } from '../../data-access/rubric-start';
import { CalibrationModelSelectComponent } from '../../ui/calibration-model-select/calibration-model-select.component';
import { CasesEditorComponent } from '../../ui/cases-editor/cases-editor.component';
import {
  ExternalAiPanelComponent,
  PasteCheck,
} from '../../ui/external-ai-panel/external-ai-panel.component';

/**
 * "Casos de prueba nuevos" for a published rubric (P3): the same cases step of the creation flow,
 * on its own. They are written by hand, proposed by the platform AI or pasted from another AI
 * (`who`); the AI ones are reviewed in the same editor. Saving publishes them prepared for the
 * rubric and starts its calibration; the rubric does not change.
 */
@Component({
  selector: 'app-new-cases-page',
  imports: [
    CalibrationModelSelectComponent,
    CasesEditorComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSkeleton,
    GenericTextarea,
    ExternalAiPanelComponent,
    PageComponent,
    TPipe,
  ],
  templateUrl: './new-cases-page.component.html',
  styleUrl: './new-cases-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewCasesPageComponent {
  /** The course, or the platform for the admin. */
  private readonly scope = inject(AUTHORING_SCOPE);
  private readonly api = inject(RubricAuthoringService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly courseId = this.scope.id;
  private readonly packs = this.scope.rubrics;

  /** The published rubric the cases are for; null while it loads or when it does not exist. */
  readonly rubric = computed(
    () =>
      (this.packs.value()?.items ?? []).find(
        item => item.id === this.query().get('rubric') && item.state === 'PUBLISHED',
      ) ?? null,
  );
  readonly loading = computed(() => !this.packs.value() && !this.packs.error());
  readonly criteria = computed(() => {
    const rubric = this.rubric();
    return rubric ? rubricStartOf(rubric).criteria : [];
  });
  private readonly count = computed(() => {
    const asked = Number(this.query().get('count')) || AUTHORING_LIMITS.defaultCases;
    return Math.max(AUTHORING_LIMITS.minCases, Math.min(AUTHORING_LIMITS.maxCases, asked));
  });

  // The drafts restart only when the number of criteria or cases changes, not when the rubrics
  // reload and hand back the same rubric as new objects (that would wipe what was written).
  private readonly criteriaCount = computed(() => this.criteria().length);
  readonly cases = linkedSignal<CaseDraft[]>(
    () => blankDraft(this.criteriaCount(), this.count()).cases,
  );
  readonly index = signal(0);
  private readonly defaultName = computed(() => {
    const rubric = this.rubric();
    return rubric
      ? this.i18n.t('calibrationFlow.newCases.defaultName', {
          name: rubric.name,
          version: rubric.version,
          date: new Intl.DateTimeFormat(this.i18n.locale(), {
            day: '2-digit',
            month: '2-digit',
          }).format(new Date()),
        })
      : '';
  });
  readonly name = linkedSignal(() => this.defaultName());

  /** Scores and messages still missing across the cases. */
  readonly missing = computed(() =>
    this.cases().reduce((total, item) => total + caseProblemCount(item), 0),
  );
  readonly saving = signal(false);
  readonly error = signal('');

<<<<<<< HEAD
  // ---- With AI: ask for the cases first, then review them in the editor -------------------

  /** The institutional rubric (admin) stays by hand. */
  readonly who = computed(() => {
    const asked = this.query().get('who');
    return this.courseId() !== PLATFORM_SCOPE && (asked === 'platform' || asked === 'external')
      ? asked
      : 'manual';
=======
  /** The model the calibration runs with: the scope's default until the teacher picks another. */
  readonly models = this.scope.models;
  readonly modelId = linkedSignal(() => this.models.defaultId());
  readonly modelReady = computed(() =>
    this.models.options().some(item => item.id === this.modelId()),
  );
  /** There are models, but none is chosen: the reason the start is disabled. */
  readonly modelPending = computed(() => !this.modelReady() && this.models.options().length > 0);
  /**
   * No model can be sent. A read that failed does not block: without `deployment_id` the server uses
   * its default model, so the teacher is not stopped by a transient failure of an optional list.
   */
  readonly modelBlocked = computed(() => !this.modelReady() && !this.models.failed());

  // ---- With AI: ask for the cases first, then review them in the editor -------------------

  /** Who writes the cases: the course's teacher and the admin's institutional template alike. */
  readonly who = computed(() => {
    const asked = this.query().get('who');
    return asked === 'platform' || asked === 'external' ? asked : 'manual';
>>>>>>> origin/develop
  });
  /** Who wrote the cases that are under review. */
  private readonly origin = signal<AuthoringOrigin>('MANUAL');
  /** Whether the cases of the AI are already in the editor. */
  readonly loaded = signal(false);
  readonly prompt = signal('');
  readonly statement = signal('');
  readonly loadError = signal('');
  readonly askError = signal('');
  readonly generating = signal(false);
  readonly copyText = signal<string | null>(null);
  readonly pasted = signal('');
  readonly pasteCheck = signal<PasteCheck>(null);
  readonly checking = signal(false);
  private validated: GoldenCasesBundle | null = null;
  private readonly rubricId = computed(() => this.rubric()?.id ?? null);
  /**
   * The last request and its Idempotency-Key. The same content keeps the key, so a double click or
   * a retry after a lost answer starts one run; other content takes a new one, because the server
   * refuses a key that comes back with something else.
   */
<<<<<<< HEAD
  private lastSent: { content: string; key: string } | null = null;
=======
  private lastSent: { content: string; model: string; key: string; uncertain: boolean } | null =
    null;
>>>>>>> origin/develop
  private lastProposal: { content: string; key: string } | null = null;

  readonly launchLink = computed(() => [...this.scope.hubLink(), 'launch']);

  constructor() {
    effect(() => {
      this.rubricId();
      if (this.who() !== 'manual') untracked(() => this.loadPrompt());
    });
  }

  /** The suggested prompt, already loaded with the rubric; with another AI, its template too. */
  loadPrompt(): void {
    const courseId = this.courseId();
    const id = this.rubricId();
    if (!courseId || !id) return;
    this.loadError.set('');
    this.copyText.set(null);
    this.api.previewCasesPrompt(courseId, id, this.count()).subscribe({
      next: preview => {
        this.prompt.set(preview.user_prompt);
        if (this.who() === 'external') this.loadTemplate(courseId, id);
      },
      error: (failure: unknown) => this.loadError.set(this.failureText(failure)),
    });
  }

  /** The teacher edited the prompt: the text to copy is built again with it. */
  refreshTemplate(): void {
    const courseId = this.courseId();
    const id = this.rubricId();
    if (!courseId || !id || !this.prompt().trim()) return;
    this.copyText.set(null);
    this.pasteCheck.set(null);
    this.loadTemplate(courseId, id);
  }

  private loadTemplate(courseId: string, id: string): void {
    this.api.casesExternalTemplate(courseId, id, this.prompt().trim(), this.count()).subscribe({
      next: template =>
        this.copyText.set(
          `${template.instructions_text.trim()}\n\n${this.i18n.t(
            'calibrationFlow.external.templateHeading',
          )}\n${JSON.stringify(template.json_template, null, 2)}`,
        ),
      error: (failure: unknown) => this.loadError.set(this.failureText(failure)),
    });
  }

  setPasted(text: string): void {
    this.pasted.set(text.slice(0, AUTHORING_LIMITS.pastedMax));
    this.pasteCheck.set(null);
  }

  validatePasted(): void {
    const courseId = this.courseId();
    const id = this.rubricId();
    if (!courseId || !id || !this.pasted().trim()) return;
    this.checking.set(true);
    this.api
      .validateCasesExternal(courseId, id, this.pasted())
      .pipe(finalize(() => this.checking.set(false)))
      .subscribe({
        next: result => {
          this.validated = result.valid ? (result.bundle ?? null) : null;
          this.pasteCheck.set(
            this.validated
              ? { valid: true }
              : { valid: false, problems: result.errors.map(error => this.problemText(error)) },
          );
        },
        error: (failure: unknown) =>
          this.pasteCheck.set({ valid: false, problems: [this.failureText(failure)] }),
      });
  }

  /** The pasted cases passed the check: they go to the editor to be reviewed. */
  reviewPasted(): void {
    if (this.validated) this.useCases(this.validated, 'EXTERNAL_AI');
  }

  /** Asks the platform AI for the cases and waits for them. */
  generate(): void {
    const courseId = this.courseId();
    const id = this.rubricId();
    if (!courseId || !id || !this.prompt().trim() || this.generating()) return;
    const statement = this.statement().trim();
    const body: GoldenCasesProposalInput = {
      user_prompt: this.prompt().trim(),
      case_count: this.count(),
      ...(statement ? { challenge_context: { statement } } : {}),
    };
    const content = JSON.stringify(body);
    if (this.lastProposal?.content !== content) {
      this.lastProposal = { content, key: crypto.randomUUID() };
    }
    this.generating.set(true);
    this.askError.set('');
    this.api
      .requestCasesProposal(courseId, id, body, this.lastProposal.key)
      .pipe(
        switchMap(job => pollJob(() => this.api.casesProposal(courseId, id, job.id))),
        finalize(() => this.generating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: job => {
          if (!isFinishedJob(job.status)) return;
          if (job.status === 'COMPLETED' && job.result) this.useCases(job.result, 'AI_ASSISTED');
          else {
            this.askError.set(
              this.i18n.t(`calibrationFlow.prompt.failure.${job.failure_code ?? 'UNKNOWN'}`),
            );
          }
        },
        error: (failure: unknown) =>
          this.askError.set(
            authoringErrorCode(failure) === 'AUTHORING_JOB_ACTIVE'
              ? this.i18n.t('calibrationFlow.prompt.failure.JOB_ACTIVE')
              : this.failureText(failure),
          ),
      });
  }

  /** Puts the cases of the AI in the editor, under the keys of the rubric. */
  private useCases(bundle: GoldenCasesBundle, origin: AuthoringOrigin): void {
    const keys = (this.rubric()?.dimensions ?? []).map(item => item.key);
    this.cases.set(
      bundle.golden_cases.map(item => ({
<<<<<<< HEAD
        hint: item.level_hint ?? 'MEDIUM',
=======
        hint: item.level_hint ?? null,
>>>>>>> origin/develop
        messages: item.transcript.map(message => ({ role: message.role, text: message.content })),
        scores: keys.map(key => item.reference_scores?.[key] ?? null),
        justifications: keys.map(key => item.score_justifications?.[key] ?? ''),
      })),
    );
    this.index.set(0);
    this.origin.set(origin);
    this.loaded.set(true);
  }

  private problemText(error: RubricBundleError): string {
    const problem = describeBundleError(error, this.criteria());
    const text = (value: I18nText): string => this.i18n.t(value.key, value.params);
    return `${text(problem.where)}: ${text(problem.what)}`;
  }

  private failureText(failure: unknown): string {
    const status = failureAnswer(failure)?.status;
    return this.i18n.t(
      status === 403
        ? 'calibrationFlow.common.forbidden'
        : status === 404
          ? 'calibrationFlow.common.notEnabled'
          : 'calibrationFlow.common.failed',
    );
  }

  updateCase(change: { index: number; value: CaseDraft }): void {
    this.cases.update(list =>
      list.map((item, position) => (position === change.index ? change.value : item)),
    );
  }

  save(): void {
    const courseId = this.courseId();
    const rubric = this.rubric();
    if (!courseId || !rubric || this.missing() || !this.name().trim() || this.saving()) return;
    if (this.modelBlocked()) return;
    // The scores go under the rubric's own keys, the ones the cases are prepared for.
    const keys = (rubric.dimensions ?? []).map(item => item.key);
    const goldenCases: RubricBundle['golden_cases'] = this.cases().map(item => ({
      ...(item.hint ? { level_hint: item.hint } : {}),
      transcript: item.messages.map(message => ({ role: message.role, content: message.text })),
      reference_scores: Object.fromEntries(keys.map((key, i) => [key, item.scores[i] ?? 0])),
      score_justifications: Object.fromEntries(
        keys.map((key, i) => [key, item.justifications[i]?.trim() ?? '']),
      ),
    }));
    const body: GoldenSetConfirmationInput = {
      origin: this.origin(),
      name: this.name().trim(),
      golden_cases: goldenCases,
    };
    const content = JSON.stringify([rubric.id, body]);
    const last = this.lastSent;
    // After a lost answer the run may exist: the same content repeats the same key and model (none
    // if the first try had none), because the server refuses a repeated key with another model.
    const model =
      last?.uncertain && last.content === content
        ? last.model
        : this.modelReady()
          ? this.modelId()
          : '';
    const sent =
      last?.content === content && last.model === model
        ? last
        : { content, model, key: crypto.randomUUID(), uncertain: false };
    this.lastSent = sent;
    this.saving.set(true);
    this.error.set('');
    const key = sent.key;
    this.api
      .confirmCases(
        courseId,
        rubric.id,
        { ...body, ...(model ? { deployment_id: model } : {}) },
        key,
      )
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: confirmation => {
          this.toast.success(this.i18n.t('calibrationFlow.confirm.started'));
          void this.router.navigate(this.launchLink(), {
            queryParams: { rubric: rubric.id, run: confirmation.calibration_run_id },
          });
        },
        error: (failure: unknown) => {
          const code = authoringErrorCode(failure);
          const status = failureAnswer(failure)?.status;
          sent.uncertain = status === undefined || status === 0 || status === 408 || status >= 500;
          if (code === 'LLM_IDEMPOTENCY_KEY_REUSED') this.lastSent = null;
          const modelKey = modelFailureKey(failure);
          if (modelKey) this.models.reload();
          this.error.set(
            this.i18n.t(
              modelKey ??
                (code === 'LLM_GOLDEN_SET_NAME_TAKEN'
                  ? 'calibrationFlow.newCases.nameTaken'
                  : code === 'RUBRIC_BUNDLE_INVALID'
                    ? 'calibrationFlow.confirm.invalid'
                    : 'calibrationFlow.confirm.failed'),
            ),
          );
        },
      });
  }
}
