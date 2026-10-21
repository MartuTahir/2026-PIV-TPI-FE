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
  untracked,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { HttpResourceRef } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, map, Observable, of, switchMap, toArray } from 'rxjs';

import { GenericButton, GenericEmptyState, GenericSkeleton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  DiscoveredModel,
  LlmScope,
  NewProvider,
  ProviderProblem,
  toProviderProblem,
} from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { ProviderTestState } from '../../../09-llm-providers/ui/llm-provider-card/llm-provider-card.component';
import {
  DrawerError,
  LlmProviderDrawerComponent,
} from '../../../09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component';
import {
  choicesOf,
  courseChoicesOf,
  CourseAssignment,
  COURSE_FUNCTIONS,
  CourseSetup,
  EMPTY_DRAFT,
  FunctionDraft,
  isUnassigned,
  FUNCTIONS,
  FunctionSpec,
  LlmFunction,
  MAX_MODELS_PER_PROVIDER,
  ModelChoice,
  SingleAssignment,
} from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';
import {
  LlmCourseSetupDrawerComponent,
  SetupKey,
} from '../../ui/llm-course-setup-drawer/llm-course-setup-drawer.component';
import { ChatModerationCardComponent } from '../../ui/chat-moderation-card/chat-moderation-card.component';
import {
  CourseFunctionState,
  EvaluatorState,
  LlmFunctionCardComponent,
} from '../../ui/llm-function-card/llm-function-card.component';

/** The key typed in "Usar en este curso", before it is saved. */
const NEW_KEY = 'new';

/**
 * Which model each AI function uses, for the platform (ADMIN) or a course (its teacher or an
 * ADMIN), as the approved mockup shows it. The selectors offer the registered and the discovered
 * models of every provider; picking one that is not registered registers it on save (ADR-027).
 */
@Component({
  selector: 'app-llm-functions-panel',
  imports: [
    ChatModerationCardComponent,
    GenericButton,
    GenericEmptyState,
    GenericSkeleton,
    LlmCourseSetupDrawerComponent,
    LlmFunctionCardComponent,
    LlmProviderDrawerComponent,
    TPipe,
  ],
  templateUrl: './llm-functions-panel.component.html',
  styleUrl: './llm-functions-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionsPanelComponent {
  private readonly providers = inject(LlmProvidersService);
  private readonly models = inject(FunctionModelsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);

  readonly scope = input.required<LlmScope>();
  /**
   * Where the keys whose models can be picked live. In a course, the teacher's own keys
   * ("Mis claves"); by default, the panel's own scope.
   */
  readonly keysScope = input<LlmScope | null>(null);
  /** "Ir a Calibración" from the platform evaluator candidate. */
  readonly goToCalibration = output<void>();
  /** "Usar en este curso" was applied: a new key of mine may now exist. */
  readonly applied = output<void>();

  private readonly courseId = computed(() => {
    const scope = this.scope();
    return scope.kind === 'course' ? scope.courseId : undefined;
  });
  readonly isCourse = computed(() => this.scope().kind === 'course');
  /** A course only shows the functions it may override; the Generator is platform only. */
  readonly functions = computed<readonly FunctionSpec[]>(() =>
    this.isCourse() ? COURSE_FUNCTIONS : FUNCTIONS,
  );
  private readonly isGlobal = (): boolean => this.scope().kind === 'global';
  private readonly keys = computed<LlmScope>(() => this.keysScope() ?? this.scope());
  readonly cards = this.providers.cardsResource(() => this.keys());

  // Platform
  readonly tutor = this.models.tutorResource(this.isGlobal);
  readonly moderator = this.models.singleResource('MODERATOR', this.isGlobal);
  readonly generator = this.models.singleResource('GENERATOR', this.isGlobal);
  readonly embedding = this.models.singleResource('EMBEDDING', this.isGlobal);
  private readonly singles = (): readonly HttpResourceRef<SingleAssignment | undefined>[] => [
    this.moderator,
    this.generator,
    this.embedding,
  ];
  readonly activeEvaluator = this.models.activeEvaluatorResource(this.isGlobal);
  readonly evaluatorCandidate = this.models.evaluatorCandidateResource(this.isGlobal);
  readonly overrides = this.models.overridesResource(this.isGlobal);
  /** Read only: the chat moderation models come from the llm-service configuration. */
  readonly chatModeration = this.models.chatModerationResource(this.isGlobal);
  readonly chatModerationStatus = computed(() =>
    this.chatModeration.error() ? null : (this.chatModeration.value() ?? null),
  );

  // Course
  readonly courseAssignments = this.models.courseAssignmentsResource(() => this.courseId());
  readonly courseDeployments = this.models.courseDeploymentsResource(() => this.courseId());

  /** Models each provider offers, from one connection test per provider. */
  readonly discovered = signal<Readonly<Record<string, readonly DiscoveredModel[]>>>({});
  readonly tests = signal<Readonly<Record<string, ProviderTestState>>>({});
  readonly busy = signal<Partial<Record<LlmFunction, boolean>>>({});
  readonly setupOpen = signal(false);
  readonly setupBusy = signal(false);
  readonly setupError = signal<string | null>(null);
  /** "Cargar una clave nueva" inside the setup: the provider drawer, on top of it. */
  readonly newKeyOpen = signal(false);
  readonly newKeyBusy = signal(false);
  readonly newKeyTest = signal<ProviderTestState | null>(null);
  readonly newKeyError = signal<DrawerError | null>(null);
  /**
   * The key typed in the setup and the models it offers. It is not saved on its own: it goes with
   * the model and the functions in one request, and it is dropped when the setup closes.
   */
  readonly pendingKey = signal<{
    readonly provider: NewProvider;
    readonly models: readonly DiscoveredModel[];
  } | null>(null);
  /** The key the setup opens with: the new one, right after typing it. */
  readonly setupPreselect = signal('');
  /** Same attempt, same key: a retry after a cut does not load the key twice. */
  private setupAttempt: { readonly body: string; readonly key: string } | null = null;
  private readonly asked = new Set<string>();

  readonly choices = computed<ModelChoice[]>(() =>
    this.isCourse()
      ? courseChoicesOf(this.cards.value(), this.discovered(), this.courseDeployments.value())
      : choicesOf(this.cards.value(), this.discovered(), 'platform'),
  );

  /** "Usar en este curso" needs the teacher's own keys: only in a course with "Mis claves". */
  readonly canSetup = computed(() => this.isCourse() && this.keysScope()?.kind === 'mine');
  readonly setupKeys = computed<SetupKey[]>(() => {
    const mine = this.cards.value().map(card => ({ id: card.id, displayName: card.displayName }));
    const pending = this.pendingKey();
    return pending
      ? [
          ...mine,
          {
            id: NEW_KEY,
            displayName: this.i18n.t('admin.llm.setup.newKey', {
              name: pending.provider.displayName,
            }),
          },
        ]
      : mine;
  });
  /** The models of my keys, registered or only offered by the provider, and of the new one. */
  readonly setupModels = computed<ModelChoice[]>(() => {
    const mine = this.choices().filter(choice => choice.origin === 'course');
    const pending = this.pendingKey();
    return pending
      ? [
          ...mine,
          ...pending.models.map(model => ({
            ref: `${NEW_KEY}:${model.modelId}`,
            credentialId: NEW_KEY,
            providerName: pending.provider.displayName,
            modelId: model.modelId,
            kind: model.kind,
            deploymentId: null,
            origin: 'course' as const,
          })),
        ]
      : mine;
  });
  /** Protocols for a new key of mine; only fetched where the setup exists. */
  readonly protocols = this.providers.protocolsResource(() =>
    this.canSetup() ? (this.keysScope() ?? undefined) : undefined,
  );

  readonly fullProviders = computed(() =>
    this.cards
      .value()
      .filter(card => card.models.length >= MAX_MODELS_PER_PROVIDER)
      .map(card => card.id),
  );

  readonly loading = computed(() =>
    this.isCourse()
      ? this.courseAssignments.isLoading() && this.courseAssignments.value().length === 0
      : this.cards.isLoading() && this.cards.value().length === 0,
  );

  /** A single-model read that failed for a reason other than "no model" (409) fails the screen. */
  readonly failed = computed(() =>
    this.isCourse()
      ? !!this.courseAssignments.error()
      : !!this.cards.error() ||
        this.singles().some(single => !!single.error() && !isUnassigned(single.error())),
  );

  readonly evaluatorState = computed<EvaluatorState>(() => {
    const active = this.activeEvaluator.value();
    const candidate = this.evaluatorCandidate.value();
    const isCandidate = !!candidate && candidate.id !== active?.id;
    return {
      activeLabel: active ? `${active.modelId} · ${active.credentialName}` : null,
      candidateId: isCandidate ? candidate.id : null,
      candidateLabel: isCandidate ? `${candidate.modelId} · ${candidate.credentialName}` : null,
    };
  });

  constructor() {
    effect(() => {
      const scope = this.keys();
      // A disabled key cannot be tested (404): it only offers what it already registered.
      for (const card of this.cards.value().filter(item => item.state === 'ACTIVE')) {
        untracked(() => this.discover(scope, card.id));
      }
    });
  }

  /**
   * What is saved today for every function, as selector values. A computed, so each card gets the
   * same object between change detection passes and its draft is not reset under the user.
   */
  readonly savedDrafts = computed<Record<LlmFunction, FunctionDraft>>(() => {
    const drafts = {} as Record<LlmFunction, FunctionDraft>;
    for (const fn of FUNCTIONS) {
      drafts[fn.key] = this.savedOf(fn.key);
    }
    return drafts;
  });

  private savedOf(fn: LlmFunction): FunctionDraft {
    if (this.isCourse()) {
      const assignment = this.assignmentOf(fn);
      if (assignment?.source !== 'COURSE') {
        return EMPTY_DRAFT;
      }
      return {
        principal: this.refOf(assignment.principalModelDeploymentId),
        backups: assignment.backups.map(backup => this.refOf(backup.modelDeploymentId)),
      };
    }
    switch (fn) {
      case 'TUTOR': {
        const chain = this.tutor.value();
        return chain
          ? {
              principal: this.refOf(chain.principalModelDeploymentId),
              backups: chain.backups.map(backup => this.refOf(backup.modelDeploymentId)),
            }
          : EMPTY_DRAFT;
      }
      case 'MODERATOR':
        return this.singleDraft(this.moderator);
      case 'GENERATOR':
        return this.singleDraft(this.generator);
      case 'EMBEDDING':
        return this.singleDraft(this.embedding);
      case 'EVALUATOR': {
        // "Guardar como candidato" saves the candidate, so the card is clean once it is proposed.
        const candidate = this.evaluatorState().candidateId;
        return candidate ? { principal: this.refOf(candidate), backups: [] } : EMPTY_DRAFT;
      }
    }
  }

  // A function without a model answers 409 (any other failure fails the whole screen, see `failed`);
  // reading value() of a failed resource throws, so the card shows it empty instead.
  private singleDraft(
    assignment: Pick<HttpResourceRef<SingleAssignment | undefined>, 'value' | 'error'>,
  ): FunctionDraft {
    if (assignment.error()) {
      return EMPTY_DRAFT;
    }
    return { principal: this.refOf(assignment.value()?.modelDeploymentId ?? null), backups: [] };
  }

  /**
   * @param fn a function
   * @returns the course variant state, or null on the platform
   */
  courseState(fn: LlmFunction): CourseFunctionState | null {
    if (!this.isCourse()) {
      return null;
    }
    const assignment = this.assignmentOf(fn);
    const principal = assignment?.principalModelDeploymentId ?? null;
    // Without a principal there is nothing in use; a discovered model has no deployment id either.
    const choice = principal
      ? this.choices().find(item => item.deploymentId === principal)
      : undefined;
    return {
      source: assignment?.source ?? 'GLOBAL',
      pending: assignment?.activationState === 'PENDING_CALIBRATION',
      currentLabel: choice ? `${choice.providerName} · ${choice.modelId}` : '',
      assignedLabel: assignment?.source === 'COURSE' ? this.assignedLabelOf(assignment) : '',
    };
  }

  /**
   * @param fn a function
   * @returns how many courses override it
   */
  overridesOf(fn: LlmFunction): number {
    return this.isCourse() ? 0 : this.overrides.value().filter(item => item.function === fn).length;
  }

  /**
   * "Probar": runs the connection test of the model's provider.
   *
   * @param ref selector value
   */
  test(ref: string): void {
    const choice = this.choices().find(item => item.ref === ref);
    if (!choice) {
      return;
    }
    if (choice.credentialId.startsWith('platform:')) {
      this.tests.update(current => ({
        ...current,
        [ref]: { status: 'error', message: this.i18n.t('admin.llm.functions.platformTest') },
      }));
      return;
    }
    this.tests.update(current => ({ ...current, [ref]: { status: 'running' } }));
    this.providers
      .testExisting(this.keys(), choice.credentialId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          const offered = result.models.some(model => model.modelId === choice.modelId);
          this.tests.update(current => ({
            ...current,
            [ref]: offered
              ? { status: 'ok', latencyMs: result.latencyMs }
              : { status: 'error', message: this.i18n.t('admin.llm.functions.notOffered') },
          }));
        },
        error: () =>
          this.tests.update(current => ({
            ...current,
            [ref]: {
              status: 'error',
              message: this.i18n.t('admin.llm.providers.errors.unreachableShort'),
            },
          })),
      });
  }

  /**
   * Registers the models that are only discovered, then saves the function.
   *
   * @param fn the function
   * @param draft what the card is saving
   */
  save(fn: LlmFunction, draft: FunctionDraft): void {
    const refs = [draft.principal, ...draft.backups].filter((ref): ref is string => !!ref);
    this.setBusy(fn, true);
    this.registered(refs)
      .pipe(
        switchMap(([principal, ...backups]) => this.persist(fn, principal, backups)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.setBusy(fn, false);
          this.toast.success(this.savedTitle(fn), this.savedBody(fn));
          this.reload(fn);
        },
        error: (failure: unknown) => {
          this.setBusy(fn, false);
          this.toastProblem(toProviderProblem(failure));
          this.cards.reload();
        },
      });
  }

  /** @param fn function to give back to the platform configuration */
  reset(fn: LlmFunction): void {
    const courseId = this.courseId();
    if (!courseId) {
      return;
    }
    this.setBusy(fn, true);
    this.models
      .resetForCourse(courseId, fn)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.setBusy(fn, false);
          this.toast.success(
            this.i18n.t('admin.llm.functions.toast.reset', { name: this.nameOf(fn) }),
          );
          this.courseAssignments.reload();
        },
        error: (failure: unknown) => {
          this.setBusy(fn, false);
          this.toastProblem(toProviderProblem(failure));
        },
      });
  }

  /** @param candidateId evaluator candidate to drop */
  dropCandidate(candidateId: string): void {
    this.setBusy('EVALUATOR', true);
    this.models
      .dropEvaluatorCandidate(candidateId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.setBusy('EVALUATOR', false);
          this.toast.success(this.i18n.t('admin.llm.functions.toast.candidateDropped'));
          this.evaluatorCandidate.reload();
        },
        error: (failure: unknown) => {
          this.setBusy('EVALUATOR', false);
          this.toastProblem(toProviderProblem(failure));
        },
      });
  }

  openSetup(): void {
    this.setupError.set(null);
    this.setupPreselect.set('');
    this.setupOpen.set(true);
  }

  /** Closing the setup drops the new key, if one was typed: nothing of it was saved. */
  closeSetup(): void {
    if (!this.setupBusy()) {
      this.setupOpen.set(false);
      this.pendingKey.set(null);
      this.setupAttempt = null;
    }
  }

  /** "Cargar una clave nueva": the provider drawer replaces the setup until the key is ready. */
  openNewKey(): void {
    this.setupOpen.set(false);
    this.newKeyTest.set(null);
    this.newKeyError.set(null);
    this.newKeyOpen.set(true);
  }

  /** Back to the setup without a new key. */
  closeNewKey(): void {
    if (!this.newKeyBusy()) {
      this.newKeyOpen.set(false);
      this.setupOpen.set(true);
    }
  }

  /** @param provider the key being typed; "Probar conexión" saves nothing */
  testNewKey(provider: Omit<NewProvider, 'displayName'>): void {
    const scope = this.keysScope();
    if (!scope) {
      return;
    }
    this.newKeyTest.set({ status: 'running' });
    this.newKeyError.set(null);
    this.providers
      .testNew(scope, provider)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => this.newKeyTest.set({ status: 'ok', latencyMs: result.latencyMs }),
        error: (failure: unknown) => this.failNewKey(toProviderProblem(failure)),
      });
  }

  /**
   * The key is tried to learn its models, and goes back to the setup without being saved: it is
   * saved with the model and the functions, all or nothing.
   *
   * @param provider the new key
   */
  useNewKey(provider: NewProvider): void {
    const scope = this.keysScope();
    if (!scope) {
      return;
    }
    this.newKeyBusy.set(true);
    this.newKeyError.set(null);
    this.providers
      .testNew(scope, provider)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.newKeyBusy.set(false);
          this.pendingKey.set({ provider, models: result.models });
          this.setupPreselect.set(NEW_KEY);
          this.setupError.set(null);
          this.newKeyOpen.set(false);
          this.setupOpen.set(true);
        },
        error: (failure: unknown) => {
          this.newKeyBusy.set(false);
          this.failNewKey(toProviderProblem(failure));
        },
      });
  }

  private failNewKey(problem: ProviderProblem): void {
    this.newKeyTest.set({
      status: 'error',
      message: this.i18n.t(
        problem.status === 422
          ? 'admin.llm.providers.errors.rejectedShort'
          : problem.status === 429
            ? 'admin.llm.providers.errors.rateLimitedShort'
            : 'admin.llm.providers.errors.unreachableShort',
      ),
    });
    this.newKeyError.set(
      problem.status === 422
        ? {
            title: this.i18n.t('admin.llm.providers.errors.rejectedTitle'),
            body: this.i18n.t('admin.llm.providers.errors.rejectedBody', {
              detail: problem.detail ?? '',
            }),
          }
        : {
            title: this.i18n.t('admin.llm.common.failedTitle'),
            body:
              problem.status === 429
                ? this.i18n.t('admin.llm.common.rateLimited')
                : (problem.detail ?? this.i18n.t('admin.llm.common.unavailable')),
          },
    );
  }

  /** @param picked my key (or the new one), the model and the functions, applied all or nothing */
  applySetup(picked: CourseSetup): void {
    const courseId = this.courseId();
    if (!courseId) {
      return;
    }
    const pending = this.pendingKey();
    const setup: CourseSetup =
      picked.credentialId === NEW_KEY && pending
        ? { ...picked, credentialId: null, newCredential: pending.provider }
        : picked;
    this.setupBusy.set(true);
    this.setupError.set(null);
    this.models
      .applyCourseSetup(courseId, setup, this.attemptKey(courseId, setup))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.setupBusy.set(false);
          this.setupOpen.set(false);
          this.pendingKey.set(null);
          this.setupAttempt = null;
          this.applied.emit();
          this.toast.success(
            this.i18n.t('admin.llm.setup.done', { model: setup.modelId }),
            this.i18n.t(
              setup.functions.includes('EVALUATOR')
                ? 'admin.llm.setup.doneEvaluator'
                : 'admin.llm.setup.doneBody',
              { functions: setup.functions.map(fn => this.nameOf(fn)).join(', ') },
            ),
          );
          this.cards.reload();
          this.courseAssignments.reload();
          this.courseDeployments.reload();
        },
        error: (failure: unknown) => {
          this.setupBusy.set(false);
          const problem = toProviderProblem(failure);
          this.setupError.set(
            problem.detail ??
              this.i18n.t(
                problem.status === 0 || problem.status >= 500
                  ? 'admin.llm.common.unavailable'
                  : 'admin.llm.common.unexpected',
              ),
          );
        },
      });
  }

  // The same request keeps its key, so a retry after a cut gets the first answer back; a changed
  // request is another attempt.
  private attemptKey(courseId: string, setup: CourseSetup): string {
    const body = JSON.stringify([courseId, setup]);
    if (this.setupAttempt?.body !== body) {
      this.setupAttempt = { body, key: crypto.randomUUID() };
    }
    return this.setupAttempt.key;
  }

  /**
   * "Mis claves" changed on the same page: a new key offers its models, a removed one stops being
   * selectable.
   */
  refreshKeys(): void {
    this.rediscover();
    this.cards.reload();
    if (this.isCourse()) {
      this.courseDeployments.reload();
    }
  }

  /** Retry after the screen failed to load. */
  retry(): void {
    this.rediscover();
    this.cards.reload();
    if (this.isCourse()) {
      this.courseAssignments.reload();
      this.courseDeployments.reload();
      return;
    }
    for (const single of this.singles()) {
      if (single.error()) {
        single.reload();
      }
    }
  }

  /** The next load of the keys asks each provider for its models again. */
  private rediscover(): void {
    this.asked.clear();
  }

  private discover(scope: LlmScope, credentialId: string): void {
    const key = `${scope.kind === 'course' ? scope.courseId : scope.kind}:${credentialId}`;
    if (this.asked.has(key)) {
      return;
    }
    this.asked.add(key);
    this.providers
      .testExisting(scope, credentialId, { quiet: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result =>
          this.discovered.update(current => ({ ...current, [credentialId]: result.models })),
        // A provider that does not answer only offers its registered models.
        error: () => undefined,
      });
  }

  // Gana la última asignación: se muestra quién la hizo y cuándo (decisión del 16/10).
  private assignedLabelOf(assignment: CourseAssignment): string {
    if (!assignment.assignedAt) {
      return '';
    }
    const when = formatDate(assignment.assignedAt, 'dd/MM/yyyy', this.i18n.locale());
    const mine = assignment.assignedByUserId === this.auth.currentUser()?.id;
    return this.i18n.t(
      mine ? 'admin.llm.functions.assignedByMe' : 'admin.llm.functions.assignedByOther',
      { date: when },
    );
  }

  private assignmentOf(fn: LlmFunction): CourseAssignment | undefined {
    return this.courseAssignments.value().find(item => item.function === fn);
  }

  private refOf(deploymentId: string | null): string | null {
    if (!deploymentId) {
      return null;
    }
    return this.choices().find(choice => choice.deploymentId === deploymentId)?.ref ?? null;
  }

  /** Deployment ids of the picked models, registering the ones that are only discovered. */
  private registered(refs: readonly string[]): Observable<string[]> {
    return from(refs).pipe(
      concatMap(ref => {
        const choice = this.choices().find(item => item.ref === ref);
        if (!choice) {
          throw new Error(`Unknown model ${ref}`);
        }
        if (choice.deploymentId) {
          return of(choice.deploymentId);
        }
        return this.providers
          .registerModel(this.keys(), choice.credentialId, choice.modelId, choice.kind ?? undefined)
          .pipe(map(model => model.id));
      }),
      toArray(),
    );
  }

  private persist(
    fn: LlmFunction,
    principal: string,
    backups: readonly string[],
  ): Observable<unknown> {
    const courseId = this.courseId();
    if (courseId) {
      return this.models.saveForCourse(courseId, fn, principal, backups);
    }
    const key = crypto.randomUUID();
    switch (fn) {
      case 'TUTOR':
        return this.models.saveTutor(principal, backups, key);
      case 'EVALUATOR':
        return this.models.proposeEvaluator(principal);
      default:
        return this.models.saveSingle(fn, principal, key);
    }
  }

  private reload(fn: LlmFunction): void {
    this.cards.reload();
    if (this.isCourse()) {
      this.courseAssignments.reload();
      this.courseDeployments.reload();
      return;
    }
    switch (fn) {
      case 'TUTOR':
        this.tutor.reload();
        return;
      case 'MODERATOR':
        this.moderator.reload();
        return;
      case 'GENERATOR':
        this.generator.reload();
        return;
      case 'EMBEDDING':
        this.embedding.reload();
        return;
      default:
        this.evaluatorCandidate.reload();
    }
  }

  private setBusy(fn: LlmFunction, value: boolean): void {
    this.busy.update(current => ({ ...current, [fn]: value }));
  }

  private nameOf(fn: LlmFunction): string {
    return this.i18n.t(`admin.llm.functions.${fn}.name`);
  }

  private savedTitle(fn: LlmFunction): string {
    if (fn === 'EVALUATOR' && !this.isCourse()) {
      return this.i18n.t('admin.llm.functions.toast.candidateSaved');
    }
    return fn === 'EMBEDDING'
      ? this.i18n.t('admin.llm.functions.toast.embeddingSaved')
      : this.i18n.t('admin.llm.functions.toast.saved', { name: this.nameOf(fn) });
  }

  private savedBody(fn: LlmFunction): string {
    if (fn === 'EVALUATOR') {
      return this.i18n.t(
        this.isCourse()
          ? 'admin.llm.functions.toast.coursePendingBody'
          : 'admin.llm.functions.toast.candidateBody',
      );
    }
    return this.i18n.t('admin.llm.functions.toast.savedBody');
  }

  private toastProblem(problem: ProviderProblem): void {
    const detail =
      problem.error === 'model_limit'
        ? this.i18n.t('admin.llm.functions.limitBody')
        : problem.status === 429
          ? this.i18n.t('admin.llm.common.rateLimited')
          : (problem.detail ??
            this.i18n.t(
              problem.status === 0 || problem.status >= 500
                ? 'admin.llm.common.unavailable'
                : 'admin.llm.common.unexpected',
            ));
    this.toast.error(this.i18n.t('admin.llm.common.failedTitle'), detail);
  }
}
