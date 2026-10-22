import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ProviderTestState } from '../../../09-llm-providers/ui/llm-provider-card/llm-provider-card.component';
import {
  FunctionDraft,
  FunctionSpec,
  fitsKind,
  MAX_BACKUPS,
  ModelChoice,
  sameDraft,
  tutorProblem,
} from '../../data-access/function-models.models';

/** How a course stands on a function, for the course variant of the card. */
export interface CourseFunctionState {
  readonly source: 'COURSE' | 'GLOBAL';
  readonly pending: boolean;
  /** What the course uses today, readable ("Groq · llama-3.3-70b-versatile"). */
  readonly currentLabel: string;
  /** Who assigned it and when ("Asignado por vos el 16/10/2026"), or empty when GLOBAL. */
  readonly assignedLabel?: string;
}

/** The platform evaluator: the one in use and the candidate waiting for calibration. */
export interface EvaluatorState {
  readonly activeLabel: string | null;
  readonly candidateId: string | null;
  readonly candidateLabel: string | null;
}

/**
 * One AI function as the approved mockup shows it: what it does, one selector per slot (Tutor:
 * principal and up to 2 backups), "Probar" per model, and Descartar / Guardar while there are
 * unsaved changes. The course variant adds "Usa la configuración global" / "Personalizado" with
 * "Personalizar para este curso" and "Volver a la configuración global".
 */
@Component({
  selector: 'app-llm-function-card',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSelect,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './llm-function-card.component.html',
  styleUrl: './llm-function-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly spec = input.required<FunctionSpec>();
  readonly scopeKind = input<'global' | 'course' | 'mine'>('global');
  /** Every model of the scope; the card keeps the ones of its kind. */
  readonly choices = input<readonly ModelChoice[]>([]);
  /** Providers that already hold 3 registered models: their unregistered models are disabled. */
  readonly fullProviders = input<readonly string[]>([]);
  /** What is saved today. */
  readonly saved = input<FunctionDraft>({ principal: null, backups: [] });
  readonly busy = input(false);
  readonly tests = input<Readonly<Record<string, ProviderTestState>>>({});
  /** Courses that override this function (platform variant). */
  readonly overrides = input(0);
  readonly evaluator = input<EvaluatorState | null>(null);
  readonly course = input<CourseFunctionState | null>(null);

  readonly saveRequested = output<FunctionDraft>();
  readonly testRequested = output<string>();
  readonly resetRequested = output<void>();
  readonly dropCandidate = output<string>();
  readonly goToCalibration = output<void>();

  readonly maxBackups = MAX_BACKUPS;
  /** `saved` by value: a new object with the same models must not reset the draft. */
  private readonly savedValue = computed(() => this.saved(), { equal: sameDraft });
  readonly draft = linkedSignal<FunctionDraft>(() => this.savedValue());
  /** Course variant: the teacher opened the selectors of an inherited function. */
  readonly customizing = signal(false);

  readonly key = computed(() => this.spec().key);
  readonly isTutor = computed(() => this.key() === 'TUTOR');
  readonly isEvaluator = computed(() => this.key() === 'EVALUATOR');
  readonly isEmbedding = computed(() => this.key() === 'EMBEDDING');
  readonly isCourse = computed(() => this.scopeKind() === 'course');
  readonly name = computed(() => this.i18n.t(`admin.llm.functions.${this.key()}.name`));
  readonly description = computed(() =>
    this.i18n.t(`admin.llm.functions.${this.key()}.description`),
  );

  /** Platform evaluator with a candidate: no selector until it is calibrated or dropped. */
  readonly hasCandidate = computed(() => this.isEvaluator() && !!this.evaluator()?.candidateId);

  /** The course variant shows the selectors once personalized or while personalizing. */
  readonly showSelectors = computed(() => {
    if (this.hasCandidate()) {
      return false;
    }
    return !this.isCourse() || this.course()?.source === 'COURSE' || this.customizing();
  });

  readonly dirty = computed(() => !sameDraft(this.draft(), this.savedValue()));

  readonly problem = computed(() => {
    const draft = this.draft();
    if (!draft.principal) {
      return 'missing';
    }
    return this.isTutor() ? tutorProblem(draft, this.choices()) : null;
  });

  readonly options = computed<GenericSelectOption[]>(() => {
    const kind = this.spec().kind;
    const full = new Set(this.fullProviders());
    const fn = this.spec().key;
    const isRecommended = (choice: ModelChoice): number =>
      choice.recommendedFor.includes(fn) ? 0 : 1;
    return (
      this.choices()
        .filter(choice => fitsKind(choice, kind))
        // Recommended models first; the stable sort keeps the provider order inside each group.
        .sort((a, b) => isRecommended(a) - isRecommended(b))
        .map(choice => {
          const blocked = choice.deploymentId === null && full.has(choice.credentialId);
          const recommended = this.i18n.t('admin.llm.functions.recommended');
          return {
            value: choice.ref,
            label:
              this.label(choice) +
              (blocked ? ` ${this.i18n.t('admin.llm.functions.limitReached')}` : ''),
            disabled: blocked,
            // A text badge with its own accessible name, not only a color or the star.
            ...(isRecommended(choice) === 0
              ? {
                  badge: {
                    label: `☆ ${recommended}`,
                    tone: 'primary' as const,
                    ariaLabel: recommended,
                  },
                }
              : {}),
          };
        })
    );
  });

  readonly status = computed<{ tone: 'success' | 'gold' | 'primary'; text: string }>(() => {
    if (this.dirty()) {
      return { tone: 'primary', text: this.i18n.t('admin.llm.functions.unsaved') };
    }
    const course = this.course();
    if (course?.pending) {
      return { tone: 'gold', text: this.i18n.t('admin.llm.functions.pendingCalibration') };
    }
    if (this.hasCandidate()) {
      return { tone: 'gold', text: this.i18n.t('admin.llm.functions.candidatePending') };
    }
    return { tone: 'success', text: this.i18n.t('admin.llm.functions.active') };
  });

  readonly saveLabel = computed(() => {
    if (this.busy()) {
      return this.i18n.t('admin.llm.functions.saving');
    }
    if (this.isEvaluator() && !this.isCourse()) {
      return this.i18n.t('admin.llm.functions.saveCandidate');
    }
    return this.i18n.t(
      this.isEmbedding() ? 'admin.llm.functions.saveReindex' : 'admin.llm.functions.save',
    );
  });

  /** Labels of the selectors: principal, then "Respaldo N". */
  readonly slots = computed(() => {
    const draft = this.draft();
    const first = this.isTutor()
      ? 'admin.llm.functions.principal'
      : this.isEvaluator() && !this.isCourse()
        ? 'admin.llm.functions.changeTo'
        : 'admin.llm.functions.model';
    const options = this.options();
    // The picked row already carries the listbox check: its badge would sit out of line with the rest.
    const optionsFor = (ref: string | null): GenericSelectOption[] =>
      options.map(option => (option.value === ref ? { ...option, badge: undefined } : option));
    return [
      {
        index: 0,
        label: this.i18n.t(first),
        ref: draft.principal,
        removable: false,
        options: optionsFor(draft.principal),
      },
      ...draft.backups.map((ref, i) => ({
        index: i + 1,
        label: this.i18n.t('admin.llm.functions.backup', { n: i + 1 }),
        ref,
        removable: true,
        options: optionsFor(ref),
      })),
    ];
  });

  /**
   * @param choice a model
   * @returns "Groq · llama-3.3-70b-versatile", with its origin in a course
   */
  // TODO(ui-kit#105): group the options by provider once GenericSelect supports option groups.
  label(choice: ModelChoice): string {
    const base =
      choice.origin === 'platform' && this.isCourse()
        ? `${this.i18n.t('admin.llm.functions.originPlatform')} · ${choice.modelId}`
        : `${choice.providerName} · ${choice.modelId}`;
    return this.isCourse() && choice.origin === 'course'
      ? `${this.i18n.t('admin.llm.functions.originCourse')} · ${base}`
      : base;
  }

  /**
   * @param ref selector value
   * @returns test badge text and tone, if the model was tested
   */
  testOf(ref: string | null): ProviderTestState | null {
    return ref ? (this.tests()[ref] ?? null) : null;
  }

  /**
   * @param result a finished test
   * @returns its badge text
   */
  testText(result: ProviderTestState): string {
    if (result.status === 'ok') {
      return this.i18n.t('admin.llm.common.testOk', { ms: result.latencyMs });
    }
    return result.status === 'error' ? result.message : '';
  }

  /**
   * @param index 0 for the principal, N for backup N
   * @param ref picked model, or empty
   */
  pick(index: number, ref: string): void {
    const value = ref || null;
    this.draft.update(draft =>
      index === 0
        ? { ...draft, principal: value }
        : {
            ...draft,
            backups: draft.backups.map((backup, i) => (i === index - 1 ? value : backup)),
          },
    );
  }

  addBackup(): void {
    this.draft.update(draft =>
      draft.backups.length >= MAX_BACKUPS ? draft : { ...draft, backups: [...draft.backups, null] },
    );
  }

  /** @param index backup number (1 or 2) */
  removeBackup(index: number): void {
    this.draft.update(draft => ({
      ...draft,
      backups: draft.backups.filter((_, i) => i !== index - 1),
    }));
  }

  discard(): void {
    this.draft.set(this.savedValue());
    this.customizing.set(false);
  }

  save(): void {
    if (!this.problem()) {
      this.saveRequested.emit(this.draft());
    }
  }

  personalize(): void {
    this.customizing.set(true);
  }
}
