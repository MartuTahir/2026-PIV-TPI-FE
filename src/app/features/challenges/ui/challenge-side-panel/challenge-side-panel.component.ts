import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { DESCRIPTION_HTML_MAX_LENGTH } from '../../utils/challenge-html.util';
import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericDateTimeField,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe, RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  Challenge,
  ChallengeDifficulty,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { ChallengeSettings, resolveChallengeSettings } from '../../types/challenge-settings';
import { TeachingDestination, TeachingOptions } from '../../data-access/teaching-options.models';
import { poolBadgeOf } from '../../practical-challenges/data-access/challenge-pool-count.service';
import { ChallengeSettingsFormComponent } from '../challenge-settings-form/challenge-settings-form.component';
import { QuizEditActionComponent } from '../quiz-edit-action/quiz-edit-action.component';
import {
  canManageChallenge,
  challengeStatusTone,
  dueDateProblem,
  dueDateToSend,
  formatChallengeDate,
  toDateTimeLocal,
  baseXpFor,
  settingsContext,
  xpRangeFor,
} from '../../utils/challenge-authoring.util';

import { ChallengeDescriptionComponent } from '../challenge-description/challenge-description.component';
import { QuizEditAvailability } from '../../utils/quiz-edit-availability.util';

/**
 * Side panel for challenge details and version history, next to the catalog table.
 * Follows the Backoffice drawer pattern: fixed header, scrollable body, keyboard accessibility.
 */
@Component({
  selector: 'app-challenge-side-panel',
  standalone: true,
  imports: [
    ChallengeDescriptionComponent,
    LocalDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    ChallengeSettingsFormComponent,
    GenericDisclosure,
    GenericEmptyState,
    GenericDateTimeField,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericSpinner,
    QuizEditActionComponent,
    TPipe,
  ],
  templateUrl: './challenge-side-panel.component.html',
  styleUrl: './challenge-side-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class ChallengeSidePanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly challenge = input.required<Challenge>();
  /** Pool rows of the challenge, base included; undefined when the list has no row for it. */
  readonly variantCount = input<number | undefined>(undefined);
  readonly drawerMode = input(false);
  readonly readOnlyView = input(false);
  readonly activeTab = model<'details' | 'history'>('details');
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly publishing = input(false);

  /** Whether the attempt tracking entry is offered; the page owns the capability check. */
  readonly canViewTracking = input(false);
  /** The professor's own cohorts, the only ones whose attempts can be tracked. */
  readonly trackingOptions = input<TeachingOptions>({ courses: [], cohorts: [] });
  readonly trackingLoading = input(false);
  readonly trackingFailed = input(false);
  /** Opens the tracking entry while its disclosure stays collapsed by default. */
  readonly trackingOpen = model(false);
  readonly trackingSelection = model<TeachingDestination | undefined>(undefined);
  readonly openTracking = output<void>();
  readonly retryTracking = output<void>();

  readonly versions = input<readonly ChallengeVersion[] | undefined>(undefined);
  readonly versionsLoading = input(false);
  readonly versionsError = input<string | null>(null);

  readonly closed = output<void>();
  readonly retryVersions = output<void>();
  readonly publish = output<Challenge>();
  readonly content = output<Challenge>();
  readonly openFull = output<Challenge>();
  readonly remove = output<Challenge>();

  /**
   * State of the "Editar preguntas" action of a theoretical challenge, computed by the page; `null`
   * hides the whole section (a practical challenge, or a viewer who does not manage it).
   */
  readonly quizEdit = input<QuizEditAvailability | null>(null);
  /** The professor asked to edit the questions of the challenge's quiz. */
  readonly editQuestions = output<Challenge>();

  /** Quick edit of the basic definition; the page saves it and closes the mode on success. */
  readonly editing = model(false);
  readonly saving = input(false);
  /** The base XP could not be loaded: the settings form says so and offers a retry. */
  readonly xpUnavailable = input(false);
  /** Asks the page to read the XP values again. */
  readonly xpRetry = output<void>();
  readonly saveError = input<string | null>(null);
  readonly save = output<UpdateChallengeRequest>();

  readonly descriptionMax = DESCRIPTION_HTML_MAX_LENGTH;
  readonly title = signal('');
  readonly description = signal('');
  /** Backoffice experience by difficulty (PAR-01), so the settings can show experience in points. */
  readonly xpByDifficulty = input<Readonly<Record<string, number>> | null>(null);
  readonly difficulty = signal<ChallengeDifficulty>('MEDIUM');
  readonly retries = signal('');
  readonly approvalThreshold = signal('');
  readonly deadline = signal('');
  /** What the advanced settings need to know of the basic fields right now. */
  readonly settingsContext = computed(() =>
    settingsContext(
      this.retries(),
      this.approvalThreshold(),
      baseXpFor(this.xpByDifficulty(), this.difficulty()),
      xpRangeFor(this.xpByDifficulty(), this.difficulty()),
    ),
  );
  readonly settings = signal<ChallengeSettings>(resolveChallengeSettings(undefined));
  readonly previewVersion = computed(() => {
    const currentVersion = this.challenge().currentVersion;
    return (
      this.versions()?.find(version => version.versionNumber === currentVersion) ??
      this.sortedVersions()[0]
    );
  });
  readonly previewSettings = computed(() =>
    resolveChallengeSettings(this.previewVersion()?.settings ?? this.challenge().settings),
  );
  readonly previewSettingsContext = computed(() => {
    const version = this.previewVersion();
    return settingsContext(
      String(version?.retries ?? this.challenge().retries),
      String(version?.approvalThreshold ?? this.challenge().approvalThreshold),
      baseXpFor(this.xpByDifficulty(), version?.difficulty ?? this.challenge().difficulty),
      xpRangeFor(this.xpByDifficulty(), version?.difficulty ?? this.challenge().difficulty),
    );
  });
  private readonly settingsForm = viewChild(ChallengeSettingsFormComponent);
  /** Due date the form was filled from, as the engine sent it; keeping it is always allowed. */
  private readonly loadedDueDate = signal<string | null>(null);
  /** Version the form was filled from, so a reload mid-edit cannot skip the concurrency check. */
  private baseVersion = 0;

  /** Follows the edited score scale, so the threshold is checked against what will be saved. */
  readonly maxScore = computed(() =>
    this.editing()
      ? this.settings().maxScore
      : resolveChallengeSettings(this.challenge().settings).maxScore,
  );

  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['BASIC', 'MEDIUM', 'ADVANCED'].map(value => ({
      value,
      label: this.i18n.t('teacherCatalog.difficulties.' + value),
    }));
  });

  // Errors show as soon as a field is invalid: Save stays disabled until the form is complete.
  readonly titleError = computed(() => {
    const value = this.title().trim();
    if (!value) return this.i18n.t('challengeForm.validation.titleRequired');
    return value.length > 100 ? this.i18n.t('challengeForm.validation.titleTooLong') : '';
  });

  readonly descriptionError = computed(() =>
    this.description().trim().length > DESCRIPTION_HTML_MAX_LENGTH
      ? this.i18n.t('challengeCreate.ui.validation.descriptionHtmlTooLong')
      : '',
  );

  readonly retriesError = computed(() =>
    isWholeNumber(this.retries()) ? '' : this.i18n.t('challengeForm.validation.retriesInvalid'),
  );

  readonly thresholdError = computed(() => {
    const maximum = this.maxScore();
    return isWholeNumber(this.approvalThreshold()) &&
      Number(this.approvalThreshold().trim()) <= maximum
      ? ''
      : this.i18n.t('challengeForm.validation.thresholdInvalid', { maximum });
  });

  /** The engine refuses only a new or moved due date that already passed (G09-HU39). */
  readonly deadlineError = computed(() => {
    const problem = dueDateProblem(this.deadline(), this.loadedDueDate());
    return problem ? this.i18n.t('challengeForm.validation.' + problem) : '';
  });

  /** Save is enabled only once every field holds a value the engine accepts. */
  readonly canSave = computed(
    () =>
      !this.saving() &&
      !this.titleError() &&
      !this.descriptionError() &&
      !this.retriesError() &&
      !this.thresholdError() &&
      !this.deadlineError() &&
      !this.settingsForm()?.hasErrors(),
  );

  /** Explains a disabled Save while nothing is in flight. */
  readonly showSaveBlocked = computed(() => !this.canSave() && !this.saving());

  /** Only the id, so a reload that returns a new object for the same challenge keeps unsaved edits. */
  private readonly challengeId = computed(() => this.challenge().id);

  constructor() {
    // Fill the form whenever edit mode opens or another challenge is selected while it is open.
    effect(() => {
      // Reading the id first keeps it tracked even when edit mode stays open.
      if (this.challengeId() && this.editing()) untracked(() => this.fillForm());
    });
  }

  startEdit(): void {
    this.editing.set(true);
  }

  private fillForm(): void {
    const item = this.challenge();
    this.title.set(item.title);
    this.description.set(item.description ?? '');
    this.difficulty.set(item.difficulty);
    this.retries.set(String(item.retries));
    this.approvalThreshold.set(String(item.approvalThreshold));
    this.deadline.set(toDateTimeLocal(item.dueDate));
    this.loadedDueDate.set(item.dueDate ?? null);
    this.settings.set(resolveChallengeSettings(item.settings));
    this.baseVersion = item.currentVersion;
  }

  setDifficulty(value: string): void {
    if (value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') {
      this.difficulty.set(value);
    }
  }

  submitEdit(): void {
    if (!this.canSave()) {
      return;
    }
    this.save.emit({
      title: this.title().trim(),
      description: this.description().trim(),
      difficulty: this.difficulty(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      dueDate: dueDateToSend(this.deadline(), this.loadedDueDate()),
      settings: this.settings(),
      baseVersion: this.baseVersion,
    });
  }

  readonly statusTone = computed(() => challengeStatusTone(this.challenge().status));

  /** Pool badge of the challenge, or null when it is not a pool. */
  readonly pool = computed(() => poolBadgeOf(this.variantCount()));

  readonly sortedVersions = computed<readonly ChallengeVersion[]>(() => {
    const list = this.versions();
    if (!list) return [];
    return [...list].sort((a, b) => b.versionNumber - a.versionNumber);
  });

  onEscape(event: Event): void {
    // Closing mid-edit would drop unsaved changes; Cancel is the way out of edit mode.
    if (event.defaultPrevented || this.editing()) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, generic-search-field, [role="searchbox"]')) {
      return;
    }
    if (document.querySelector('[role="dialog"], dialog[open]')) {
      return;
    }
    this.closed.emit();
  }

  canManage(item: Challenge): boolean {
    return canManageChallenge(item, this.currentUserId(), this.isAdmin());
  }

  /** Label of the chosen cohort; the confirmation names what will be opened. */
  readonly trackingLabel = computed(
    () =>
      this.trackingOptions().cohorts.find(
        cohort => cohort.value === this.trackingSelection()?.cohortId,
      )?.label ?? '',
  );

  /** A draft cannot have attempts yet, so the entry is offered only once it is published. */
  readonly trackingAvailable = computed(
    () => this.canViewTracking() && this.challenge().status !== 'DRAFT',
  );

  /** The confirmation requires a selection the authoritative options still offer. */
  readonly trackingConfirmable = computed(() => {
    const chosen = this.trackingSelection()?.cohortId;
    return (
      this.trackingAvailable() &&
      !!chosen &&
      this.trackingOptions().cohorts.some(cohort => cohort.value === chosen)
    );
  });

  chooseCohort(cohortId: string): void {
    const cohort = this.trackingOptions().cohorts.find(option => option.value === cohortId);
    this.trackingSelection.set(
      cohort ? { courseId: cohort.courseId, cohortId: cohort.value } : undefined,
    );
  }

  /** A selection is always confirmed by the user; opening tracking never happens on change. */
  confirmTracking(): void {
    if (this.trackingConfirmable()) {
      this.openTracking.emit();
    }
  }

  versionSummary(version: ChallengeVersion): string {
    if (version.changedFields && version.changedFields.length > 0) {
      return this.i18n.t('challengeHistory.updated', {
        fields: version.changedFields
          .map(field => this.i18n.t('challengeHistory.fields.' + field))
          .join(', '),
      });
    }
    return this.i18n.t(
      version.versionNumber === 1 ? 'challengeHistory.initial' : 'challengeHistory.noChanges',
    );
  }

  dateTimeLabel(value: string | null | undefined): string {
    return formatChallengeDate(
      value,
      this.i18n.t('teacherCatalog.unavailableDate'),
      this.i18n.t('teacherCatalog.unavailableDate'),
      this.regionalFormat,
    );
  }
}

/** Plain digits only: `Number()` alone would accept `1e1`, `0x10` or `1.0`. */
function isWholeNumber(value: string): boolean {
  return /^\d+$/.test(value.trim());
}
