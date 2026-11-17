import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  TemplateRef,
  viewChildren,
} from '@angular/core';

import {
  type ButtonVariant,
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericDrawer,
  GenericPopover,
  GenericSelect,
  GenericSelectOption,
  GenericStatusIcon,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import type { HelpTopic } from '../../../../../../core/ui/help-hint/help-hint.models';
import { ProviderTestState } from '../../../09-llm-providers/ui/llm-provider-card/llm-provider-card.component';
import { LLM_MODELS_HELP_TOPICS } from '../../help-topics';
import { EvaluatorSlot } from '../../data-access/evaluator-slots';
import {
  FunctionDraft,
  FunctionSpec,
  fitsKind,
  LlmFunction,
  MAX_BACKUPS,
  ModelChoice,
  sameDraft,
  tutorProblem,
} from '../../data-access/function-models.models';
import { FunctionMode, FunctionModeValue, modesFor } from '../../data-access/function-modes.models';
import { EvaluatorCandidatesComponent } from '../evaluator-candidates/evaluator-candidates.component';
import {
  FunctionChatState,
  LlmChatProbeComponent,
} from '../llm-chat-probe/llm-chat-probe.component';

const FUNCTION_HELP_KEY_MAP: Record<LlmFunction, keyof typeof LLM_MODELS_HELP_TOPICS> = {
  TUTOR: 'tutor',
  MODERATOR: 'moderator',
  EVALUATOR: 'evaluator',
  PRACTICAL_GRADER: 'practicalGrader',
  GENERATOR: 'generator',
  AUTHORING: 'authoring',
  OPEN_ANSWER_GRADER: 'openAnswerGrader',
  AGENT: 'agent',
  CODE_AGENT: 'codeAgent',
  EMBEDDING: 'embedding',
};

/** How a course stands on a function, for the course variant of the card. */
export interface CourseFunctionState {
  readonly source: 'COURSE' | 'GLOBAL';
  readonly pending: boolean;
  /** What the course uses today, readable ("Groq · llama-3.3-70b-versatile"). */
  readonly currentLabel: string;
  readonly currentModel?: string | null;
  readonly currentProvider?: string | null;
  readonly currentRef?: string | null;
  /** Who assigned it and when ("Asignado por vos el 16/10/2026"), or empty when GLOBAL. */
  readonly assignedLabel?: string;
  /** Whose personal key answers, when one does; absent when the platform does. */
  readonly keyOwner?: 'mine' | 'other';
}

/** The platform evaluator: the one in use and the candidate waiting for calibration. */
export interface EvaluatorState {
  readonly activeModel?: string | null;
  readonly activeProvider?: string | null;
  readonly activeRef?: string | null;
  readonly activeLabel: string | null;
  readonly candidateId: string | null;
  readonly candidateLabel: string | null;
}

/**
 * One AI function card: concise overview on the card, opening a GenericDrawer on click
 * where the user can pick models, test them, and manage backups.
 */
@Component({
  selector: 'app-llm-function-card',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    EvaluatorCandidatesComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericDrawer,
    GenericPopover,
    GenericSelect,
    GenericStatusIcon,
    NgTemplateOutlet,
    OverlayFocusDirective,
    LlmChatProbeComponent,
    TPipe,
  ],
  templateUrl: './llm-function-card.component.html',
  styleUrl: './llm-function-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly dragHandles = viewChildren('dragHandle', { read: ElementRef });

  readonly spec = input.required<FunctionSpec>();
  readonly scopeKind = input<'global' | 'course' | 'mine'>('global');
  /** Every model of the scope; the card keeps the ones of its kind. */
  readonly choices = input<readonly ModelChoice[]>([]);
  /** Providers that already hold 3 registered models: their unregistered models are disabled. */
  readonly fullProviders = input<readonly string[]>([]);
  /** What is saved today. */
  readonly saved = input<FunctionDraft>({ principal: null, backups: [] });
  readonly busy = input(false);
  /** The chain is still being read: an empty card is not "unassigned" yet. */
  readonly loading = input(false);
  /** The Code agent row exists but is switched off: saving keeps it off. */
  readonly chainDisabled = input(false);
  readonly tests = input<Readonly<Record<string, ProviderTestState>>>({});
  /** Courses that override this function (platform variant). */
  readonly overrides = input(0);
  readonly evaluator = input<EvaluatorState | null>(null);
  /** Evaluator: the rows of "Candidatos (N de 3)"; null when they cannot be shown. */
  readonly places = input<readonly EvaluatorSlot[] | null>(null);
  /** Evaluator: the three places are taken, so no model can be proposed. */
  readonly placesFull = input(false);
  /** Evaluator: another administrator took the last place while this one was saving. */
  readonly slotRace = input(false);
  readonly course = input<CourseFunctionState | null>(null);
  /** Whether whoever looks may save the function or drop its candidate; otherwise it only reads. */
  readonly editable = input(true);
  /**
   * Only shows what the function runs with: no selectors, no test, no save. A teacher sees the
   * course AI this way, since only an ADMIN changes the models of a course.
   */
  readonly readOnly = input(false);
  /**
   * Extra content for the drawer of a read-only card (a teacher's personal key for the tutor and
   * the theory generator). When it is set the card offers a link to it.
   */
  readonly drawerExtra = input<TemplateRef<unknown> | null>(null);
  /** Platform Agent: `TUTOR` while it has no model of its own and uses the Tutor's. */
  readonly inheritsFrom = input<'TUTOR' | null>(null);
  /** Platform Agent with a model of its own: it can go back to the Tutor's. */
  readonly canInherit = input(false);
  /** The model it inherits, readable ("Groq · llama-3.3-70b-versatile"), when `inheritsFrom` is set. */
  readonly inheritedLabel = input('');
  /** The open administrator chat of this function, or null when it is closed. */
  readonly chat = input<FunctionChatState | null>(null);

  /** Cards or list: in a list the card is one row. */
  readonly layout = input<'card' | 'row'>('card');
  /** Whether the card shows its drag handle (the panel lets the person reorder the cards). */
  readonly sortable = input(false);
  /** The platform mode of this function; without it the card shows no mode selector. */
  readonly mode = input<FunctionMode | null>(null);
  /** The mode read is in flight: the card says so instead of showing no selector. */
  readonly modeLoading = input(false);
  /** The mode is being saved. */
  readonly modeBusy = input(false);
  /** The person cannot change the mode (no `llm.catalog.write`): the selector is disabled and says why. */
  readonly modeReadOnly = input(false);
  /** The handle was used with the keyboard: the panel moves the card one place. */
  readonly modeChange = output<FunctionModeValue>();
  readonly moveRequested = output<-1 | 1>();

  readonly saveRequested = output<FunctionDraft>();
  readonly testRequested = output<string>();
  /** "Probar en chat" of a saved or picked model. */
  readonly chatRequested = output<string>();
  readonly chatSent = output<string>();
  /** The function whose chat ended, so only that conversation is dropped. */
  readonly chatClosed = output<LlmFunction>();
  readonly resetRequested = output<void>();
  readonly dropCandidate = output<string>();
  readonly goToCalibration = output<void>();

  readonly maxBackups = MAX_BACKUPS;
  /** `saved` by value: a new object with the same models must not reset the draft. */
  private readonly savedValue = computed(() => this.saved(), { equal: sameDraft });
  readonly draft = linkedSignal<FunctionDraft>(() => this.savedValue());
  /** Course variant: the teacher opened the selectors of an inherited function. */
  readonly customizing = signal(false);
  readonly drawerOpen = signal(false);
  /** The "discard the unsaved changes?" question is open. */
  readonly confirmingDiscard = signal(false);
  readonly helpOpen = signal(false);
  readonly drawerHelpOpen = signal(false);
  readonly pipelineHelpOpen = signal(false);
  readonly saving = signal(false);

  readonly key = computed(() => this.spec().key);
  /** Tutor and Code agent: principal plus failover backups. */
  readonly hasChain = computed(() => this.key() === 'TUTOR' || this.key() === 'CODE_AGENT');
  readonly isEvaluator = computed(() => this.key() === 'EVALUATOR');
  readonly isEmbedding = computed(() => this.key() === 'EMBEDDING');
  readonly isCourse = computed(() => this.scopeKind() === 'course');
  readonly name = computed(() => this.i18n.t(`admin.llm.functions.${this.key()}.name`));
  readonly description = computed(() =>
    this.i18n.t(`admin.llm.functions.${this.key()}.description`),
  );

  readonly helpTopic = computed<HelpTopic>(() => {
    const helpKey = FUNCTION_HELP_KEY_MAP[this.key()];
    return LLM_MODELS_HELP_TOPICS[helpKey];
  });

  readonly principalModelInfo = computed(() => {
    const ref = this.draft().principal;
    if (!ref) {
      return null;
    }
    const choice = this.choices().find(c => c.ref === ref);
    if (choice) {
      return { provider: choice.providerName, model: choice.modelId };
    }
    const [provider, model] = ref.split('|');
    return { provider: provider ?? '', model: model ?? ref };
  });

  readonly evaluatorModelInfo = computed(() => {
    const ev = this.evaluator();
    if (!ev?.activeModel) {
      return null;
    }
    return { model: ev.activeModel, provider: ev.activeProvider ?? '' };
  });

  readonly courseModelInfo = computed(() => {
    const c = this.course();
    if (!c?.currentModel) {
      return null;
    }
    return { model: c.currentModel, provider: c.currentProvider ?? '' };
  });

  readonly backupCount = computed(() => {
    return this.draft().backups.filter((b): b is string => !!b).length;
  });

  /** Platform evaluator with a candidate: no selector until it is calibrated or dropped. */
  readonly hasCandidate = computed(() => this.isEvaluator() && !!this.evaluator()?.candidateId);

  /**
   * Platform evaluator with the three places taken: a model cannot be proposed (the back would
   * refuse it), so the selector and "Guardar" wait until a candidate is discarded.
   */
  readonly proposalBlocked = computed(
    () => this.isEvaluator() && !this.isCourse() && !this.readOnly() && this.placesFull(),
  );

  /** The course variant shows the selectors once personalized or while personalizing. */
  readonly showSelectors = computed(() => {
    if (this.readOnly() || this.hasCandidate()) {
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
    return this.hasChain() ? tutorProblem(draft, this.choices()) : null;
  });

  readonly principalDisplayLabel = computed(() => {
    const ref = this.draft().principal;
    if (!ref) {
      return this.i18n.t('admin.llm.functions.noModelAssigned');
    }
    const choice = this.choices().find(c => c.ref === ref);
    return choice ? this.label(choice) : ref;
  });

  backupDisplayLabel(index: number): string {
    const ref = this.draft().backups[index];
    if (!ref) {
      return this.i18n.t('admin.llm.functions.noBackupAssigned');
    }
    const choice = this.choices().find(c => c.ref === ref);
    return choice ? this.label(choice) : ref;
  }

  /** The modes the function offers (the moderator has no TEACHER_KEY_ONLY). */
  readonly modeOptions = computed<GenericSelectOption[]>(() => {
    const current = this.mode();
    return current
      ? modesFor(current.function).map(value => ({
          value,
          label: this.i18n.t(`admin.llm.functions.mode.${value}`),
        }))
      : [];
  });

  /**
   * "Only with the teacher's key" never serves the IDE assistant (the teacher's key does not apply
   * to it), so on the tutor and the code agent it switches the assistant off for every course.
   */
  readonly teacherKeyOnlyWarning = computed(() => {
    const current = this.mode();
    return (
      current?.mode === 'TEACHER_KEY_ONLY' &&
      (current.function === 'tutor' || current.function === 'code_agent')
    );
  });

  onModePick(value: string): void {
    const current = this.mode();
    if (current && value !== current.mode && modesFor(current.function).some(m => m === value)) {
      this.modeChange.emit(value as FunctionModeValue);
    }
  }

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
    return this.i18n.t(
      this.isEmbedding() ? 'admin.llm.functions.saveReindex' : 'admin.llm.functions.save',
    );
  });

  optionsFor(picked: string | null): GenericSelectOption[] {
    return this.options().map(option =>
      option.value === picked ? { ...option, badge: undefined } : option,
    );
  }

  /** Labels of the selectors: principal, then "Respaldo N". */
  readonly slots = computed(() => {
    const draft = this.draft();
    const first = this.hasChain()
      ? 'admin.llm.functions.principal'
      : this.isEvaluator() && !this.isCourse()
        ? 'admin.llm.functions.changeTo'
        : 'admin.llm.functions.model';
    return [
      {
        index: 0,
        label: this.i18n.t(first),
        ref: draft.principal,
        removable: false,
        options: this.optionsFor(draft.principal),
      },
      ...draft.backups.map((ref, i) => ({
        index: i + 1,
        label: this.i18n.t('admin.llm.functions.backup', { n: i + 1 }),
        ref,
        removable: true,
        options: this.optionsFor(ref),
      })),
    ];
  });

  /** The Code agent without a model is disabled; it never falls back to the Tutor's. */
  readonly unassignedKey = computed(() =>
    this.key() === 'CODE_AGENT'
      ? 'admin.llm.functions.CODE_AGENT.unassigned'
      : 'admin.llm.functions.noModelAssigned',
  );

  /** A course card without a model: the Code agent says it is disabled, the rest say none. */
  readonly noCourseModelKey = computed(() =>
    this.key() === 'CODE_AGENT' ? this.unassignedKey() : 'admin.llm.functions.none',
  );

  readonly pickedRef = computed(() => this.draft().principal);

  readonly activeModelLabel = computed(() => {
    if (this.isCourse()) {
      const current = this.course()?.currentLabel;
      if (current) {
        return current;
      }
      return this.i18n.t(this.noCourseModelKey());
    }
    if (this.isEvaluator()) {
      const active = this.evaluator()?.activeLabel;
      if (active) {
        return active;
      }
      return this.i18n.t('admin.llm.functions.none');
    }
    const ref = this.saved().principal;
    if (!ref) {
      // The Agent without a model of its own is served by the Tutor's.
      if (this.inheritsFrom()) {
        // It does inherit: when the Tutor's model is not in the list, say so instead of "none".
        return this.inheritedLabel() || this.i18n.t('admin.llm.functions.inheritedUnknown');
      }
      return this.i18n.t(this.unassignedKey());
    }
    const choice = this.choices().find(c => c.ref === ref);
    return choice ? this.label(choice) : ref;
  });

  readonly activeModelRef = computed(() => {
    if (this.isCourse()) {
      return this.course()?.currentRef ?? null;
    }
    if (this.isEvaluator()) {
      return this.evaluator()?.activeRef ?? null;
    }
    return this.saved().principal ?? null;
  });

  constructor() {
    effect(() => {
      const saved = this.savedValue();
      if (this.saving() && sameDraft(this.draft(), saved)) {
        this.saving.set(false);
        // Saving closes the drawer without going through closeDrawer(): the chat must end too,
        // or its stream would keep running for a panel that is no longer shown.
        this.endChat();
        this.drawerOpen.set(false);
      }
    });

    effect(() => {
      if (this.saving() && !this.busy() && this.dirty()) {
        this.saving.set(false);
      }
    });
  }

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

  testButtonVariant(ref: string | null): ButtonVariant {
    const result = this.testOf(ref);
    if (!result) {
      return 'secondary';
    }
    if (result.status === 'ok') {
      return 'success';
    }
    if (result.status === 'error') {
      return 'danger';
    }
    return 'secondary';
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

  /**
   * Keyboard alternative to dragging a card.
   *
   * @param event the arrow key
   * @param offset -1 to move the card earlier, 1 later
   */
  onMoveKey(event: Event, offset: -1 | 1): void {
    event.preventDefault();
    this.moveRequested.emit(offset);
  }

  /** @param index backup number (1 or 2) */
  removeBackup(index: number): void {
    this.draft.update(draft => ({
      ...draft,
      backups: draft.backups.filter((_, i) => i !== index - 1),
    }));
  }

  /** The chain can be reordered while there are two models or more and nothing is saving. */
  readonly canReorder = computed(() => this.slots().length > 1 && !this.busy() && !this.saving());

  /**
   * Moves a model along the chain: the one on top is the principal, the next ones the backups in
   * order. The labels stay with the position, so a model dragged up becomes "Principal".
   *
   * @param from its position now (0 = principal)
   * @param to its new position
   */
  reorder(from: number, to: number): void {
    const draft = this.draft();
    const chain = [draft.principal, ...draft.backups];
    if (from === to || to < 0 || to >= chain.length) {
      return;
    }
    moveItemInArray(chain, from, to);
    this.draft.set({ principal: chain[0], backups: chain.slice(1) });
  }

  /** @param event a model dropped in the chain */
  dropSlot(event: CdkDragDrop<unknown>): void {
    this.reorder(event.previousIndex, event.currentIndex);
  }

  /**
   * Keyboard alternative to dragging: arrow up or down on the handle moves the model one place
   * and keeps the focus on it.
   *
   * @param event the arrow key
   * @param index its position now
   * @param offset -1 to move it up, 1 down
   */
  moveWithKeyboard(event: Event, index: number, offset: -1 | 1): void {
    event.preventDefault();
    const target = index + offset;
    this.reorder(index, target);
    // The slots are tracked by position, so the handle of the target place is already there.
    // Focusing it now (not after the next render) keeps a quick second arrow on the moved model.
    (this.dragHandles()[target]?.nativeElement as HTMLElement | undefined)?.focus();
  }

  private chatTrigger: HTMLElement | null = null;

  openDrawer(): void {
    this.drawerOpen.set(true);
  }

  /**
   * Opens the test chat of a model and remembers the button that opened it, so closing the chat
   * can give the keyboard back to that button instead of dropping the focus on the page.
   *
   * @param event the click that asked for the chat
   * @param ref selector value of the model
   */
  openChat(event: Event, ref: string): void {
    // The click bubbles from the kit's native button: that is the element that can take the focus.
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    this.chatTrigger = button instanceof HTMLElement ? button : null;
    this.chatRequested.emit(ref);
  }

  /** Closes the inline chat and returns the focus to its trigger, without closing the drawer. */
  closeChat(): void {
    this.endChat();
    // Only here: with the drawer closing, the focus belongs to the overlay that is going away.
    this.chatTrigger?.focus();
    this.chatTrigger = null;
  }

  /**
   * The drawer's X, Esc and backdrop, and "Descartar": closes it, or asks first when it holds
   * changes that were not saved, so they are never dropped without a word.
   */
  requestClose(): void {
    if (!this.busy() && !this.saving() && this.dirty()) {
      // The kit drawer closes itself on X, Esc and the backdrop: it stays for the question.
      this.drawerOpen.set(true);
      this.confirmingDiscard.set(true);
      return;
    }
    this.closeDrawer();
  }

  /** "Descartar" in the question: the changes go and the drawer closes. */
  confirmDiscard(): void {
    this.confirmingDiscard.set(false);
    this.closeDrawer();
  }

  /** Back to the drawer, with the changes kept. */
  keepEditing(): void {
    this.confirmingDiscard.set(false);
  }

  closeDrawer(): void {
    // While a save is in flight the drawer can refuse to close: the conversation must outlive the
    // attempt, or an answer still arriving would vanish from a panel that is still on screen.
    if (this.busy() || this.saving()) {
      if (!this.drawerOpen()) {
        // It closed anyway, so there is nothing left to show: the stream stops with it.
        this.endChat();
        this.chatTrigger = null;
      }
      return;
    }
    this.endChat();
    // The drawer is going away: the trigger cannot take the focus back.
    this.chatTrigger = null;
    this.discard();
    this.drawerOpen.set(false);
  }

  /** Ends the inline chat: the container drops the conversation and its stream. */
  private endChat(): void {
    if (this.chat()) {
      this.chatClosed.emit(this.key());
    }
  }

  discard(): void {
    this.draft.set(this.savedValue());
    this.customizing.set(false);
  }

  save(): void {
    if (!this.problem() && !this.busy() && !this.loading()) {
      this.saving.set(true);
      this.saveRequested.emit(this.draft());
    }
  }

  personalize(): void {
    this.customizing.set(true);
  }
}
