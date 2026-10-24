import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { formatDate, NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map, Observable, of, switchMap } from 'rxjs';

import { type GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  DiscoveredModel,
  MINE_SCOPE,
  toProviderProblem,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../admin/slices/09-llm-providers/data-access/llm-providers.service';
import {
  choicesOf,
  LlmFunction,
  ModelChoice,
  PersonalKeyActivation,
  PersonalKeyUse,
} from '../../../admin/slices/10-llm-models/data-access/function-models.models';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';
import { PersonalKeyRow } from '../../data-access/personal-key-row.models';
import { CourseAiModelsComponent } from '../../ui/course-ai-models/course-ai-models.component';
import { PersonalKeyUseComponent } from '../../ui/personal-key-use/personal-key-use.component';

/** The uses that already show their key controls; the rest of the uses arrive with F2. */
type ShownUse = 'generator' | 'tutor';
const USES: readonly ShownUse[] = ['generator', 'tutor'];

/** The course function each personal-key use runs, to look up the models recommended for it. */
const FUNCTION_OF_USE: Readonly<Record<PersonalKeyUse, LlmFunction>> = {
  generator: 'GENERATOR',
  tutor: 'TUTOR',
  moderator: 'MODERATOR',
  authoring: 'AUTHORING',
  practical_grader: 'PRACTICAL_GRADER',
  open_answer_grader: 'OPEN_ANSWER_GRADER',
  agent: 'AGENT',
  evaluator: 'EVALUATOR',
};

/** Provider key of the embeddings that run inside llm-service. */
const LOCAL_EMBEDDINGS = 'onnx-local';

/**
 * "Modelos del curso" for a teacher: one read-only card per AI function, and in the cards of the
 * tutor and the theory generator the teacher can turn on a model of one of their personal keys
 * (only their requests for the generator; every student for the tutor, one per course). The rest
 * of the course AI keeps the platform key. The keys themselves live in the account ("Mis claves").
 */
@Component({
  selector: 'app-course-ai-panel',
  imports: [CourseAiModelsComponent, NgTemplateOutlet, PersonalKeyUseComponent],
  templateUrl: './course-ai-panel.component.html',
  styleUrl: './course-ai-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAiPanelComponent {
  private readonly providers = inject(LlmProvidersService);
  private readonly models = inject(FunctionModelsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  /** A use was turned on or off: whoever shows the course AI refreshes it. */
  readonly changed = output<void>();

  readonly uses = USES;
  readonly assignments = this.models.courseAssignmentsResource(() => this.courseId());
  readonly deployments = this.models.courseDeploymentsResource(() => this.courseId());
  readonly activations = this.models.personalKeysResource(() => this.courseId());
  /** My personal keys; their models are the only ones that can be turned on. */
  readonly cards = this.providers.cardsResource(() => MINE_SCOPE);
  /** Models each of my keys offers, from one quiet connection test per key. */
  readonly discovered = signal<Readonly<Record<string, readonly DiscoveredModel[]>>>({});
  /** Picked model per use, before turning it on. */
  readonly picked = signal<Partial<Record<PersonalKeyUse, string>>>({});
  readonly busy = signal<Partial<Record<PersonalKeyUse, boolean>>>({});
  private readonly asked = new Set<string>();

  /** My keys that can answer chat: the local ONNX one only runs embeddings. */
  private readonly chatCards = computed(() =>
    this.cards.value().filter(card => card.providerKey !== LOCAL_EMBEDDINGS),
  );
  /** Chat models of my keys, registered or only offered by the provider. */
  readonly choices = computed<ModelChoice[]>(() =>
    choicesOf(this.chatCards(), this.discovered(), 'course').filter(
      choice => choice.kind !== 'embedding' && choice.kind !== 'moderation',
    ),
  );
  readonly options = computed<GenericSelectOption[]>(() =>
    this.choices().map(choice => ({
      value: choice.ref,
      label: `${choice.providerName} · ${choice.modelId}`,
    })),
  );
  /** Same models for both uses, the ones recommended for that use first and badged. */
  readonly optionsByUse = computed<Record<ShownUse, GenericSelectOption[]>>(() => {
    const recommended = this.i18n.t('admin.llm.functions.recommended');
    const optionsFor = (use: PersonalKeyUse): GenericSelectOption[] => {
      const fits = (choice: ModelChoice): boolean =>
        choice.recommendedFor.includes(FUNCTION_OF_USE[use]);
      const picked = this.pickedOf(use);
      return [...this.choices()]
        .sort((a, b) => Number(fits(b)) - Number(fits(a)))
        .map(choice => ({
          value: choice.ref,
          label: `${choice.providerName} · ${choice.modelId}`,
          // A text badge with its own accessible name, not only a color or the star.
          // The picked row already carries the listbox check: its badge would sit out of line.
          ...(fits(choice) && choice.ref !== picked
            ? {
                badge: {
                  label: `☆ ${recommended}`,
                  tone: 'primary' as const,
                  ariaLabel: recommended,
                },
              }
            : {}),
        }));
    };
    return Object.fromEntries(USES.map(use => [use, optionsFor(use)])) as Record<
      ShownUse,
      GenericSelectOption[]
    >;
  });
  readonly hasKeys = computed(() => !this.cards.error() && this.cards.value().length > 0);
  /** The cards wait for the assignments; the key controls only need the activations to be there. */
  readonly loading = computed(
    () => this.assignments.isLoading() && this.assignments.value().length === 0,
  );
  /** Only the assignments feed the cards; each key drawer shows the errors of the keys itself. */
  readonly failed = computed(() => !!this.assignments.error());
  readonly deploymentsFailed = computed(() => !!this.deployments.error());
  readonly keysFailed = computed(() => !!this.cards.error());

  /** What the course runs for the tutor when the personal key fails: principal, then backups. */
  readonly tutorFallback = computed<string[]>(() => {
    const assignment = this.assignments.value().find(item => item.function === 'TUTOR');
    if (!assignment?.principalModelDeploymentId) {
      return [];
    }
    const ids = [
      assignment.principalModelDeploymentId,
      ...[...assignment.backups]
        .sort((a, b) => a.priority - b.priority)
        .map(backup => backup.modelDeploymentId),
    ];
    const deployments = this.deployments.value();
    return ids.flatMap(id => {
      const deployment = deployments.find(item => item.id === id);
      return deployment
        ? [`${deployment.credentialName ?? deployment.provider} · ${deployment.modelId}`]
        : [];
    });
  });

  readonly rows = computed<PersonalKeyRow[]>(() =>
    USES.map(use => this.rowOf(use, this.activations.value())),
  );

  private readonly tutorKey = viewChild.required<TemplateRef<unknown>>('tutorKey');
  private readonly generatorKey = viewChild.required<TemplateRef<unknown>>('generatorKey');
  /** Where each use of a key lives: in the drawer of the card of its function. */
  readonly extras = computed<Partial<Record<LlmFunction, TemplateRef<unknown>>>>(() => ({
    [FUNCTION_OF_USE.tutor]: this.tutorKey(),
    [FUNCTION_OF_USE.generator]: this.generatorKey(),
  }));

  constructor() {
    effect(() => {
      // A disabled key cannot be tested (404): it only offers what it already registered.
      for (const card of this.chatCards().filter(item => item.state === 'ACTIVE')) {
        untracked(() => this.discover(card.id));
      }
    });
  }

  /**
   * @param use generator or tutor
   * @returns the models its select offers
   */
  optionsOf(use: ShownUse): GenericSelectOption[] {
    return this.optionsByUse()[use];
  }

  /**
   * @param use generator or tutor
   * @returns whether turning it on or off is in flight
   */
  busyOf(use: PersonalKeyUse): boolean {
    return this.busy()[use] ?? false;
  }

  /**
   * @param use generator or tutor
   * @returns the model picked for it, or the one it already runs with
   */
  pickedOf(use: PersonalKeyUse): string {
    const picked = this.picked()[use];
    if (picked !== undefined) {
      return picked;
    }
    const current = this.rows().find(row => row.use === use)?.activation?.model?.modelDeploymentId;
    return this.choices().find(choice => choice.deploymentId === current)?.ref ?? '';
  }

  /**
   * @param use generator or tutor
   * @param ref selector value
   */
  pick(use: PersonalKeyUse, ref: string): void {
    this.picked.update(current => ({ ...current, [use]: ref }));
  }

  /**
   * "Usar mi key": registers the model if it is only offered by the provider, then turns it on.
   *
   * @param use generator or tutor
   */
  activate(use: PersonalKeyUse): void {
    const choice = this.choices().find(item => item.ref === this.pickedOf(use));
    if (!choice) {
      return;
    }
    this.setBusy(use, true);
    this.registered(choice)
      .pipe(
        switchMap(deploymentId =>
          this.models.activatePersonalKey(this.courseId(), use, deploymentId),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.setBusy(use, false);
          this.toast.success(
            this.i18n.t('courses.aiSettings.personal.activated'),
            this.i18n.t(`courses.aiSettings.personal.uses.${use}.title`),
          );
          this.activations.reload();
          this.cards.reload();
          this.changed.emit();
        },
        error: (failure: unknown) => this.fail(use, failure),
      });
  }

  /**
   * "Dejar de usar": my generator, or the course tutor whoever turned it on.
   *
   * @param use generator or tutor
   */
  deactivate(use: PersonalKeyUse): void {
    this.setBusy(use, true);
    this.models
      .deactivatePersonalKey(this.courseId(), use)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.setBusy(use, false);
          this.picked.update(current => ({ ...current, [use]: undefined }));
          this.toast.success(
            this.i18n.t('courses.aiSettings.personal.stopped'),
            this.i18n.t(`courses.aiSettings.personal.uses.${use}.title`),
          );
          this.activations.reload();
          this.changed.emit();
        },
        error: (failure: unknown) => this.fail(use, failure),
      });
  }

  /** "Mis keys" changed on the same page: a new key offers its models, a removed one stops. */
  refreshKeys(): void {
    this.asked.clear();
    this.cards.reload();
    this.activations.reload();
  }

  /** Retry after the cards or the activations failed to load. */
  retry(): void {
    this.assignments.reload();
    this.deployments.reload();
    this.activations.reload();
  }

  /**
   * @param use generator or tutor
   * @returns how that use stands for the teacher
   */
  rowFor(use: PersonalKeyUse): PersonalKeyRow {
    return this.rows().find(row => row.use === use) ?? this.rowOf(use, []);
  }

  /** Retry after the personal keys failed to load. */
  retryKeys(): void {
    this.cards.reload();
  }

  private rowOf(
    use: PersonalKeyUse,
    activations: readonly PersonalKeyActivation[],
  ): PersonalKeyRow {
    const activation = activations.find(item => item.function === use) ?? null;
    if (!activation) {
      return {
        use,
        state: 'platform',
        activation,
        summary: this.i18n.t('courses.aiSettings.personal.platform'),
        failure: '',
      };
    }
    if (!activation.mine) {
      return {
        use,
        state: 'other',
        activation,
        summary: this.i18n.t('courses.aiSettings.personal.otherActive'),
        failure: '',
      };
    }
    const summary =
      activation.status === 'UNAVAILABLE' || !activation.model
        ? this.i18n.t('courses.aiSettings.personal.unavailable')
        : this.i18n.t('courses.aiSettings.personal.mineActive', {
            key: activation.model.credentialName,
            model: activation.model.modelId,
          });
    const failure = activation.lastFailureAt
      ? this.i18n.t(
          use === 'tutor'
            ? 'courses.aiSettings.personal.failedTutor'
            : 'courses.aiSettings.personal.failedGenerator',
          { date: formatDate(activation.lastFailureAt, 'dd/MM/yyyy HH:mm', this.i18n.locale()) },
        )
      : '';
    return { use, state: 'mine', activation, summary, failure };
  }

  /** Deployment id of the picked model, registering it when it is only discovered. */
  private registered(choice: ModelChoice): Observable<string> {
    if (choice.deploymentId) {
      return of(choice.deploymentId);
    }
    return this.providers
      .registerModel(MINE_SCOPE, choice.credentialId, choice.modelId, choice.kind ?? undefined)
      .pipe(map(model => model.id));
  }

  private discover(credentialId: string): void {
    if (this.asked.has(credentialId)) {
      return;
    }
    this.asked.add(credentialId);
    this.providers
      .testExisting(MINE_SCOPE, credentialId, { quiet: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result =>
          this.discovered.update(current => ({ ...current, [credentialId]: result.models })),
        // A key that does not answer only offers its registered models.
        error: () => undefined,
      });
  }

  private fail(use: PersonalKeyUse, failure: unknown): void {
    this.setBusy(use, false);
    const problem = toProviderProblem(failure);
    this.toast.error(
      this.i18n.t('admin.llm.common.failedTitle'),
      this.i18n.t(
        problem.status === 0 || problem.status >= 500
          ? 'admin.llm.common.unavailable'
          : 'admin.llm.common.unexpected',
      ),
    );
    this.cards.reload();
  }

  private setBusy(use: PersonalKeyUse, value: boolean): void {
    this.busy.update(current => ({ ...current, [use]: value }));
  }
}
