import { Location } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { EMPTY } from 'rxjs';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericConfirmModal,
  GenericSelectOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { CourseCohortDetail } from '../../../courses/data-access/cohort-detail.models';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { GRADING_PLAN_ENABLED } from '../../practical-challenges/data-access/grading-plan.flag';
import { GradingPlanService } from '../../practical-challenges/data-access/grading-plan.service';
import { challengeEndpoint } from '../../practical-challenges/data-access/practical-challenges.service';
import { CourseAiPermission, courseAiPermission } from '../../utils/course-ai-permission';

import {
  compositionFailureKey,
  languageFailureKey,
  WriteHttpError,
} from '../../practical-challenges/data-access/write-http-error';
import { LanguageCatalogService } from '../../practical-challenges/data-access/language-catalog.service';
import {
  ChallengeComposition,
  publishedChallengeTypes,
} from '../../practical-challenges/data-access/technology-selection.models';
import { TechnologySelectionStore } from '../../practical-challenges/data-access/technology-selection.store';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { TeachingOptionsService } from '../../data-access/teaching-options.service';
import { TeachingDestination } from '../../data-access/teaching-options.models';
import { TeachingDestinationPickerComponent } from '../../practical-challenges/ui/teaching-destination-picker/teaching-destination-picker.component';
import { ChallengeAuthoringService } from '../../practical-challenges/data-access/challenge-authoring.service';
import {
  ChallengeType as PracticalChallengeType,
  ProgrammingLanguage,
  CREATABLE_WORKSPACE_TYPES,
  FORM_PRACTICAL_TYPES,
  fixedLanguageOf,
} from '../../practical-challenges/data-access/practical-challenges.models';
import { isKeyAuthoredType } from '../../practical-challenges/data-access/inline-attempt.models';
import { ChallengesService } from '../../data-access/challenges.service';
import { inlineErrors } from '../../data-access/challenge-error-message';
import { watchChallengeResourceRetries } from '../../data-access/challenge-resource-retries';
import { LeaveConfirmable } from '../../data-access/unsaved-changes.guard';
import {
  ChallengeSettings,
  CHALLENGE_ITEM_EFFECTS,
  CHALLENGE_SETTINGS_DEFAULTS,
  allowsSingleAttempt,
  changedSettings,
  resolveChallengeSettings,
  withoutRetryOptions,
  withXp,
} from '../../types/challenge-settings';
import {
  Challenge,
  ChallengeDifficulty,
  ChallengeType,
  CreateChallengeRequest,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import {
  challengeGitAuthoringErrorKey,
  challengeMutationErrorKey,
} from '../../data-access/challenge-page-errors';
import { ChallengeDefinitionCardComponent } from '../../ui/challenge-definition-card/challenge-definition-card.component';
import { ChallengeRulesCardComponent } from '../../ui/challenge-rules-card/challenge-rules-card.component';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { ChallengeImportExportDrawerComponent } from '../../ui/challenge-import-export-drawer/challenge-import-export-drawer.component';
import { ChallengeCreateFormValues } from '../../utils/challenge-import-export.util';
import { DESCRIPTION_HTML_MAX_LENGTH, normalizeDescription } from '../../utils/challenge-html.util';
import { readChallengeFromState } from '../../utils/challenge-navigation.util';
import {
  ChallengeFormField,
  RefusedValues,
  challengeRefusal,
  refusalMessageKeys,
  refusedValues,
} from '../../data-access/challenge-refusal';
import { baseXpFor, settingsContext, xpRangeFor } from '../../utils/challenge-authoring.util';
import {
  nodeHandBackState,
  readChallengeAuthoringContext,
  type ChallengeAuthoringContext,
} from '../../utils/challenge-authoring-context.util';

/** Settings a new challenge starts with: the engine standard, but 50 coins for passing it. */
const CREATE_SETTINGS: ChallengeSettings = {
  ...CHALLENGE_SETTINGS_DEFAULTS,
  coins: 50,
  llmAllowed: false,
};

/** Routed creation form with optional settings kept separate from the basic definition. */
/** Workspace modalities (a repository the student works in): the ones that can use the AI evaluator. */
const isWorkspaceType = (value: string): boolean =>
  (CREATABLE_WORKSPACE_TYPES as readonly string[]).includes(value);

@Component({
  selector: 'app-challenge-create-page',
  standalone: true,
  imports: [
    GenericButtonStyle,
    ChallengeDefinitionCardComponent,
    ChallengeRulesCardComponent,
    CdkScrollable,
    ChallengeImportExportDrawerComponent,
    GenericButton,
    TPipe,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    TeachingDestinationPickerComponent,
  ],
  providers: [TechnologySelectionStore],
  templateUrl: './challenge-create-page.component.html',
  // Split in cascade order so each sheet stays under the per-stylesheet budget.
  styleUrls: [
    './challenge-create-page.component.css',
    './challenge-create-page.layout.css',
    './challenge-create-page.cards.css',
    './challenge-create-page.overrides.css',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCreatePageComponent implements LeaveConfirmable {
  private readonly activatedRoute = inject(ActivatedRoute, { optional: true });
  private readonly location = inject(Location, { optional: true });
  /** Query params, kept live so a reused create page follows the entry context. */
  private readonly queryParamMap = toSignal(this.activatedRoute?.queryParamMap ?? EMPTY);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly challengesService = inject(ChallengesService);
  private readonly authoringParameters = inject(AuthoringParametersService);
  readonly teaching = inject(TeachingOptionsService);
  private readonly practicalAuthoring = inject(ChallengeAuthoringService);
  private readonly destroyRef = inject(DestroyRef);
  readonly createdChallenge = signal<Challenge | null>(null);
  private createdContext: ChallengeAuthoringContext | null = null;
  readonly preparingPractical = signal(false);
  readonly practicalType = signal<string>(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  readonly programmingLanguage = signal<string>(ProgrammingLanguage.Java);
  readonly frontendKind = signal<string>('none');
  readonly languageCatalog = inject(LanguageCatalogService);
  /** The technologies picked and the backend's answer; the language and frontend follow it. */
  readonly selection = inject(TechnologySelectionStore);
  /** Modality the resolved technologies offer instead of the current one, until the author confirms. */
  readonly pendingType = signal<string | null>(null);
  readonly languageOptions = computed<GenericSelectOption[]>(() =>
    this.languageCatalog
      .languages()
      .map(language => ({ value: language.code, label: language.name })),
  );
  /**
   * Types the form has a flow for that the technology catalog publishes for the resolved language
   * (`challenge_types`); which language accepts which type is never decided here.
   */
  readonly creatableTypes = computed<readonly PracticalChallengeType[]>(() => {
    const published = publishedChallengeTypes(this.selection.options(), this.programmingLanguage());
    return FORM_PRACTICAL_TYPES.filter(type => published.has(type));
  });
  readonly practicalTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.creatableTypes().map(type => ({
      value: type,
      label: this.i18n.t('contentPage.type.' + type),
    }));
  });
  /** What the chosen type asks of the professor beyond the general flow; empty when nothing. */
  readonly practicalTypeHint = computed(() => {
    this.i18n.lang();
    const type = this.practicalType();
    if (type === String(PracticalChallengeType.BugFixing)) {
      return this.i18n.t('challengeForm.practical.bugFixingHint');
    }
    if (type === String(PracticalChallengeType.Refactoring)) {
      return this.i18n.t('challengeForm.practical.refactoringHint');
    }
    return type === String(PracticalChallengeType.SqlQuery)
      ? this.i18n.t('challengeForm.practical.sqlHint')
      : '';
  });
  private readonly createdDestination = signal<TeachingDestination | undefined>(undefined);
  readonly hasCourseDestinationContext = computed(
    () => this.queryParamMap()?.get('courseCohortId') != null,
  );
  readonly needsPracticalPreparation = computed(
    () => !this.isEditing() && this.type() === 'PRACTICAL',
  );
  /** Label of the primary button: its state machine lives here, not in a nested template ternary. */
  readonly submitLabelKey = computed(() => {
    if (this.submitting()) {
      if (this.preparingPractical()) return 'challengeForm.practical.preparing';
      return this.isEditing() ? 'challengeForm.saving' : 'challengeForm.creating';
    }
    if (this.createdChallenge()) return 'challengeForm.practical.retry';
    if (!this.isEditing()) return 'challengeCreate.ui.page.continue';
    return this.canContinueToContent() ? 'challengeForm.saveAndContinue' : 'challengeForm.save';
  });
  /** Cohort chosen without a course origin; undefined until the professor picks one. */
  readonly manualDestination = signal<TeachingDestination | undefined>(undefined);
  /** URL context identifies the cohort, not its parent course. Resolve both from writable assignments. */
  readonly practicalDestination = computed<TeachingDestination | undefined>(() => {
    if (this.createdDestination()) return this.createdDestination();
    if (this.teaching.loading() || this.teaching.error() || !this.teaching.enabled())
      return undefined;
    const options = this.teaching.options();
    const cohortId = this.queryParamMap()?.get('courseCohortId')?.trim();
    if (this.hasCourseDestinationContext()) {
      const cohort = options.cohorts.find(option => option.value === cohortId);
      return cohort ? { courseId: cohort.courseId, cohortId: cohort.value } : undefined;
    }
    // A single cohort is unambiguous and still picked as before; several are never chosen for the
    // professor: the picker asks which one, so no challenge lands on the wrong commission.
    if (options.cohorts.length === 1) {
      const only = options.cohorts[0];
      return { courseId: only.courseId, cohortId: only.value };
    }
    const chosen = options.cohorts.find(
      option => option.value === this.manualDestination()?.cohortId,
    );
    return chosen ? { courseId: chosen.courseId, cohortId: chosen.value } : undefined;
  });
  /**
   * Several cohorts and no course origin: the professor has to choose the destination, so the
   * picker replaces the "no cohort available" note while the options are usable.
   */
  readonly cohortPickerVisible = computed(
    () =>
      this.needsPracticalPreparation() &&
      !this.teaching.loading() &&
      !this.teaching.error() &&
      this.teaching.enabled() &&
      !this.hasCourseDestinationContext() &&
      !this.createdDestination() &&
      this.teaching.options().cohorts.length > 1,
  );
  /** The composition the backend resolved, sent back at creation; undefined while unresolved. */
  readonly composition = computed<ChallengeComposition | undefined>(() => {
    const answer = this.selection.result();
    return this.selection.resolved() && answer
      ? {
          technologies: answer.selection,
          compositionVersion: answer.compositionVersion,
          executionFunction: answer.executionFunction,
          persistenceKind: answer.persistenceKind,
        }
      : undefined;
  });
  readonly practicalConfigurationValid = computed(
    () =>
      !!this.practicalDestination() &&
      this.selection.resolved() &&
      this.languageCatalog
        .languages()
        .some(language => language.code === this.programmingLanguage()) &&
      this.isCreatableType(this.practicalType()),
  );
  /** Inline notice shown while creation is blocked; present exactly when that notice is on screen. */
  private readonly destinationNotice = viewChild<ElementRef<HTMLElement>>('destinationNotice');
  /** Controls visibility of the import/export drawer. */
  readonly importExportOpen = signal(false);
  /** Receives the rules card's engine validation without duplicating its rules here. */
  private readonly rulesCard = viewChild(ChallengeRulesCardComponent);

  readonly challengeId = input<string>();
  /** Route snapshot fallback keeps edit/view loading even if input binding is unavailable. */
  private readonly routeChallengeId =
    this.activatedRoute?.snapshot.paramMap.get('challengeId') ?? null;
  readonly activeChallengeId = computed(
    () => this.challengeId() ?? this.routeChallengeId ?? undefined,
  );
  readonly navigationChallenge = computed(() =>
    readChallengeFromState(this.location?.getState() ?? null, this.activeChallengeId()),
  );
  readonly readOnly = input(false);
  readonly isEditing = computed(() => !!this.activeChallengeId());
  readonly catalogResource = this.challengesService.getChallengeResource(() =>
    this.activeChallengeId(),
  );
  readonly versionsResource = this.challengesService.getChallengeVersionsResource(() =>
    this.activeChallengeId(),
  );
  readonly openingResource = this.challengesService.getChallengeOpeningResource(() =>
    this.activeChallengeId(),
  );
  readonly ownChallengesResource = this.challengesService.getCatalogResource(
    () =>
      this.isEditing() || this.createdChallenge() || this.readOnly() ? undefined : { size: 100 },
    () => !this.isEditing() && !this.createdChallenge() && !this.readOnly(),
    inlineErrors(),
  );
  private readonly resourceRetries = watchChallengeResourceRetries({
    catalog: {
      error: () => this.catalogResource.error(),
      isLoading: () => this.catalogResource.isLoading(),
      hasValue: () => this.catalogResource.hasValue?.() ?? false,
      reload: () => this.catalogResource.reload(),
    },
    versions: {
      error: () => this.versionsResource.error(),
      isLoading: () => this.versionsResource.isLoading(),
      hasValue: () => this.versionsResource.hasValue?.() ?? false,
      reload: () => this.versionsResource.reload(),
    },
    opening: {
      error: () => this.openingResource.error(),
      isLoading: () => this.openingResource.isLoading(),
      hasValue: () => this.openingResource.hasValue?.() ?? false,
      reload: () => this.openingResource.reload(),
    },
    ownChallenges: {
      error: () => this.ownChallengesResource.error(),
      isLoading: () => this.ownChallengesResource.isLoading(),
      hasValue: () => this.ownChallengesResource.hasValue(),
      reload: () => this.ownChallengesResource.reload(),
    },
  });
  readonly isFormInitialized = signal(false);
  readonly loadingFailed = computed(
    () => !!this.catalogResource.error() || !!this.versionsResource.error(),
  );
  readonly openingDateUnavailable = computed(
    () =>
      this.isEditing() &&
      (this.openingResource.isLoading() || !!this.openingResource.error()) &&
      !hasOpeningDate(this.navigationChallenge()),
  );
  readonly openingDateBlockedKey = computed(() =>
    this.openingResource.isLoading()
      ? 'challengeForm.openingLoading'
      : 'challengeForm.saveBlockedOpening',
  );
  readonly latestVersion = computed(() => {
    const catalog = this.catalogResource.value();
    const versions = this.versionsResource.value() ?? [];
    return (
      versions.find(version => version.versionNumber === catalog?.currentVersion) ??
      [...versions].sort((left, right) => right.versionNumber - left.versionNumber)[0]
    );
  });
  /** The read-only view of a challenge dado de baja: its data is no longer shown. */
  readonly archivedView = computed(
    () =>
      (this.readOnly() || this.activatedRoute?.snapshot.data['readOnly'] === true) &&
      this.catalogResource.value()?.status === 'ARCHIVED',
  );

  readonly isReadOnly = computed(
    () =>
      this.readOnly() ||
      this.activatedRoute?.snapshot.data['readOnly'] === true ||
      this.catalogResource.value()?.status === 'ARCHIVED',
  );
  readonly fieldsDisabled = computed(
    () => this.submitting() || this.isReadOnly() || !!this.createdChallenge(),
  );
  readonly cancelButtonKey = computed(() => {
    return this.isReadOnly() ? 'challengeForm.backToCourse' : 'challengeForm.cancel';
  });
  /** Course-section context carried by the entry URL, propagated to the next authoring screen. */
  readonly authoringContext = computed(() =>
    readChallengeAuthoringContext(this.queryParamMap() ?? null),
  );
  readonly courseCohortId = computed(() => this.authoringContext().courseCohortId ?? null);
  /**
   * Course of a challenge being edited when the URL carries none: the practical-challenge service
   * knows it. Without it an edit could not tell whether the course allows AI, and a challenge
   * created without AI could never get it later.
   */
  private readonly editedPracticalChallenge = inject(HttpGenericService).resource<
    Record<string, unknown>
  >(() => {
    const id = this.activeChallengeId();
    if (!id) return undefined;
    return {
      url: challengeEndpoint(id),
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    };
  });
  readonly aiCohortId = computed(() => {
    const fromUrl = this.authoringContext().courseCohortId ?? null;
    if (!this.isEditing() || fromUrl) return fromUrl;
    const own = this.editedPracticalChallenge.hasValue()
      ? this.editedPracticalChallenge.value()
      : undefined;
    const id = own?.['courseCohortId'] ?? own?.['course_cohort_id'];
    return typeof id === 'string' && id ? id : null;
  });
  /** Fresh read of the origin cohort on every visit: used for breadcrumbs and AI permission. */
  readonly aiCohortResource = inject(HttpGenericService).resource<CourseCohortDetail>(() => {
    const id = this.aiCohortId();
    if (!id) return undefined;
    return {
      url: `/course/course-cohorts/${encodeURIComponent(id)}`,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    };
  });
  readonly aiPermission = computed<CourseAiPermission>(() => {
    const requestedId = this.aiCohortId();
    const loading = this.aiCohortResource.isLoading();
    const error = this.aiCohortResource.error();
    const value =
      error != null || !this.aiCohortResource.hasValue()
        ? undefined
        : this.aiCohortResource.value();
    return courseAiPermission(requestedId, { loading, error, value });
  });

  /** What the roadmap node said about AI; absent when the page was not opened from a node. */
  readonly nodeUsesAi = computed(() => this.authoringContext().usesAi);
  /**
   * AI is not offered at all when the node was not configured with it or the course has none.
   * Nothing is shown to choose, so nothing can be saved by mistake.
   */
  readonly aiHidden = computed(
    () => this.nodeUsesAi() === false || ['none', 'denied'].includes(this.aiPermission()),
  );

  readonly aiEvaluator = signal(false);

  private readonly gradingPlanEnabled = inject(GRADING_PLAN_ENABLED);
  /** The saved plan of a challenge being edited: its AI criteria say whether the Evaluator is in use. */
  private readonly savedPlan = inject(GradingPlanService).state(() =>
    this.gradingPlanEnabled && this.isEditing() ? this.activeChallengeId() : undefined,
  );
  private evaluatorSeeded = false;

  readonly evaluatorAvailable = computed(
    () =>
      this.type() === 'PRACTICAL' &&
      isWorkspaceType(this.practicalType()) &&
      this.settings().gradingMode !== 'MANUAL',
  );

  readonly evaluatorReason = computed(() => {
    if (this.type() !== 'PRACTICAL') {
      return 'challengeCreate.rules.aiEvaluatorReason.theoretical';
    }
    if (!isWorkspaceType(this.practicalType())) {
      return 'challengeCreate.rules.aiEvaluatorReason.inlinePractical';
    }
    if (this.settings().gradingMode === 'MANUAL') {
      return 'challengeCreate.rules.aiEvaluatorReason.manual';
    }
    return '';
  });

  retryAiPermission(): void {
    this.aiCohortResource.reload();
  }
  /** Modality the entry URL fixes, only when it carries a platform value. */
  private readonly requestedType = computed<ChallengeType | null>(() => {
    const raw = this.queryParamMap()?.get('type')?.trim();
    return raw === 'PRACTICAL' || raw === 'THEORETICAL' ? raw : null;
  });
  /** Type the create form starts from, and the baseline a reset returns to. */
  readonly initialType = computed<ChallengeType>(() => this.requestedType() ?? 'PRACTICAL');
  /** Whether the course section already fixed the modality, so the select stays locked. */
  readonly isTypeLocked = computed(() => !this.isEditing() && this.requestedType() !== null);
  /** Last modality the entry URL fixed, to tell it apart from a manual selection. */
  private urlFixedType: ChallengeType | null = null;
  readonly resolvedChallenge = computed(() => {
    const version = this.latestVersion();
    const id = this.activeChallengeId();
    const catalog = this.catalogResource.value();
    const currentCatalog = catalog?.id === id ? catalog : undefined;
    const navigationChallenge = this.navigationChallenge();
    const apiVersionReady =
      !!version &&
      !!currentCatalog &&
      !this.catalogResource.isLoading() &&
      !this.versionsResource.isLoading();
    const apiResourcesSettled =
      !this.catalogResource.isLoading() && !this.versionsResource.isLoading();
    const source = apiVersionReady
      ? version
      : apiResourcesSettled
        ? navigationChallenge
        : undefined;
    const openingReady = !this.openingResource.isLoading();
    if (!id || !source || (!apiVersionReady && !apiResourcesSettled) || !openingReady) {
      return undefined;
    }
    return {
      title: source.title,
      description: source.description ?? '',
      type: currentCatalog?.type ?? navigationChallenge?.type ?? 'PRACTICAL',
      difficulty: source.difficulty,
      retries: source.retries,
      approvalThreshold: source.approvalThreshold,
      dueDate: source.dueDate ?? null,
      opensAt: this.openingResource.error()
        ? (navigationChallenge?.opensAt ?? null)
        : (this.openingResource.value()?.opensAt ?? null),
      settings: resolveChallengeSettings(source.settings),
      currentVersion:
        currentCatalog?.currentVersion ??
        navigationChallenge?.currentVersion ??
        version?.versionNumber ??
        1,
    };
  });
  private readonly loadedChallengeId = signal<string | null>(null);
  /** Dates of the loaded challenge: no longer editable here, resent untouched so an edit keeps them. */
  private readonly loadedDueDate = signal<string | null>(null);
  private readonly loadedOpensAt = signal<string | null>(null);
  private readonly baseVersion = signal(1);
  private readonly loadedSnapshot = signal<string | null>(null);

  /** Catalogs required to validate imported values against the current authoring options. */
  readonly importCatalogs = computed(() => ({
    modalities: this.practicalTypeOptions().map(option => option.value),
    languages: this.languageOptions().map(option => option.value),
    frontendKindsByLanguage: Object.fromEntries(
      this.languageCatalog
        .languages()
        .map(language => [language.code, language.availableFrontendKinds]),
    ),
    xpByDifficulty: this.authoringParameters.parameters()?.xpByDifficulty ?? {},
  }));
  /** Current visible form values passed to the import/export drawer. */
  readonly importFormValue = computed<ChallengeCreateFormValues>(() => ({
    title: this.title(),
    description: this.description(),
    type: this.type(),
    difficulty: this.difficulty(),
    retries: Number(this.retries()) || 0,
    approvalThreshold: Number(this.approvalThreshold()) || 0,
    practicalType: this.practicalType(),
    language: this.programmingLanguage(),
    frontendKind: this.frontendKind(),
    timeLimitMinutes: this.settings().timeLimitMinutes,
    onTimeLimit: this.settings().onTimeLimit,
    gradingMode: this.settings().gradingMode,
    itemsAllowed: this.settings().itemsAllowed,
    scoreRounding: this.settings().scoreRounding,
    coins: this.settings().coins,
    xp: this.settings().xp,
    xpSemantics: this.settings().xpSemantics ?? 'FLAT',
    tutorEnabled: false,
    evaluatorEnabled: false,
  }));

  readonly settingsContext = computed(() =>
    settingsContext(
      this.retries(),
      this.approvalThreshold(),
      baseXpFor(this.authoringParameters.parameters()?.xpByDifficulty, this.difficulty()),
      xpRangeFor(this.authoringParameters.parameters()?.xpByDifficulty, this.difficulty()),
    ),
  );
  readonly pageHeadingKey = computed(() => {
    const mode = this.isReadOnly() ? 'view' : this.isEditing() ? 'edit' : 'new';
    return `challengeCreate.ui.page.heading.${mode}.${this.type().toLowerCase()}`;
  });
  /** Navigation held while the leave confirmation is open; confirming resumes it. */
  readonly pendingNavigation = signal<{ url: string } | { cancel: true } | null>(null);
  /** Lets one navigation through the leave guard, whatever its outcome. */
  private leaveConfirmed = false;

  /** Basic values the entry URL filled in: leaving them untouched is not an unsaved change. */
  private entryValues: { title: string; description: string; difficulty: ChallengeDifficulty } = {
    title: '',
    description: '',
    difficulty: 'MEDIUM',
  };

  /** Form field signals */
  readonly title = signal('');
  readonly description = signal('');
  readonly type = signal<ChallengeType>('PRACTICAL');
  readonly difficulty = signal<ChallengeDifficulty>('MEDIUM');
  readonly retries = signal('2');
  readonly approvalThreshold = signal('60');
  /** Configurable behavior of the new challenge (G09-HU37). */
  readonly settings = signal<ChallengeSettings>({ ...CREATE_SETTINGS });

  /** Submission state signals */
  readonly submitting = signal(false);
  readonly hasSubmitted = signal(false);
  readonly errorMessage = signal('');
  /** Whether the failure is a Git-authoring prerequisite the professor can fix from the profile. */
  readonly gitAuthoringError = signal(false);
  /** Values the engine refused on the last submit; each field shows it until it changes. */
  readonly refused = signal<RefusedValues>({});
  /** Settings fields the engine refused, with the settings they were refused for. */
  private readonly refusedSettings = signal<{
    fields: string[];
    settings: ChallengeSettings;
  } | null>(null);
  /** Settings fields the form marks as refused, until the settings change. */
  readonly refusedSettingsFields = computed(() => {
    const refused = this.refusedSettings();
    return refused?.settings === this.settings() ? refused.fields : [];
  });

  /** The engine's item refusal stays next to the switch until the submitted settings change. */
  readonly itemsRefusalMessage = computed(() => {
    this.i18n.lang();
    return this.refusedSettingsFields().some(
      field => field === 'itemsAllowed' || field === 'allowedItemEffects',
    )
      ? this.i18n.t('challengeSettings.validation.effectsRefused')
      : '';
  });

  /** Score scale of the form: the threshold has to stay inside it. */
  readonly maximumThreshold = computed(() => this.settings().maxScore);

  /** Normalize the catalog only when its contents or the edited challenge change. */
  private readonly otherChallengeTitles = computed(() => {
    const currentId = this.activeChallengeId() ?? this.createdChallenge()?.id;
    return new Set(
      (this.ownChallengesResource.value()?.content ?? [])
        .filter(challenge => challenge.id !== currentId)
        .map(challenge => challenge.title.trim().toLowerCase()),
    );
  });

  /** Whether the typed title collides with another challenge of the teacher. */
  readonly isTitleDuplicate = computed(() => {
    if (this.isEditing() || this.createdChallenge()) return false;
    const title = this.title().trim().toLowerCase();
    return !!title && this.otherChallengeTitles().has(title);
  });

  /**
   * A new challenge waits for the whole catalog of the teacher: a list still loading or failed
   * proves nothing about duplicates. Editing, or continuing one already created, does not wait.
   */
  readonly titleCheckPending = computed(
    () =>
      !this.isEditing() &&
      !this.createdChallenge() &&
      (!this.ownChallengesResource.hasValue() ||
        this.ownChallengesResource.isLoading() ||
        !!this.ownChallengesResource.error()),
  );

  /** Whether the title keeps a new challenge from being created. */
  readonly titleBlocksCreate = computed(
    () =>
      !this.createdChallenge() &&
      !this.isEditing() &&
      (this.isTitleDuplicate() || this.titleCheckPending()),
  );
  /** Validation: Title */
  readonly titleError = computed(() => {
    this.i18n.lang();
    if (this.isTitleDuplicate()) {
      return this.i18n.t('challengeForm.validation.titleDuplicate');
    }
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.title().trim();
    if (!val) {
      return this.i18n.t('challengeCreate.ui.validation.titleRequired');
    }
    if (val.length > 100) {
      return this.i18n.t('challengeForm.validation.titleTooLong');
    }
    return this.refusal('title', this.title());
  });

  /** Validation: Description (optional, max 500 chars) */
  readonly descriptionError = computed(() => {
    this.i18n.lang();
    if (this.description().trim().length > DESCRIPTION_HTML_MAX_LENGTH) {
      return this.i18n.t('challengeCreate.ui.validation.descriptionHtmlTooLong');
    }
    return this.refusal('description', this.description());
  });

  /** Validation: Type */
  readonly typeError = computed(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.type();
    if (val !== 'PRACTICAL' && val !== 'THEORETICAL') {
      return this.i18n.t('challengeForm.validation.typeRequired');
    }
    return this.refusal('type', val);
  });

  /** Validation: Difficulty */
  readonly difficultyError = computed(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.difficulty();
    if (!['BASIC', 'MEDIUM', 'ADVANCED'].includes(val)) {
      return this.i18n.t('challengeForm.validation.difficultyRequired');
    }
    return this.refusal('difficulty', val);
  });

  /** Validation: Retries (non-negative integer; the engine caps them with PAR-13) */
  readonly retriesError = computed(() => {
    this.i18n.lang();
    const raw = this.retries().trim();
    if (raw === '') {
      return this.hasSubmitted() ? this.i18n.t('challengeForm.validation.retriesRequired') : '';
    }
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0) {
      return this.i18n.t('challengeForm.validation.retriesInvalid');
    }
    const ceiling = this.authoringParameters.maxRetries();
    if (ceiling !== null && num > ceiling) {
      return this.i18n.t('challengeForm.validation.retriesAboveMax', { max: ceiling });
    }
    return this.refusal('retries', this.retries());
  });

  /** Validation: Approval Threshold (inside the score scale) */
  readonly approvalThresholdError = computed(() => {
    this.i18n.lang();
    const raw = this.approvalThreshold().trim();
    if (raw === '') {
      return this.hasSubmitted() ? this.i18n.t('challengeForm.validation.thresholdRequired') : '';
    }
    const maximum = this.maximumThreshold();
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0 || num > maximum) {
      return this.i18n.t('challengeForm.validation.thresholdInvalid', { maximum });
    }
    return this.refusal('approvalThreshold', this.approvalThreshold());
  });

  /** The engine's refusal of a field, while it still holds the value that was sent. */
  private refusal(field: ChallengeFormField, current: string): string {
    return this.refused()[field] === current ? this.i18n.t('challengeForm.refused.' + field) : '';
  }

  /** Form values as the refusal compares them: what each field showed when it was sent. */
  private sentValues(): Partial<Record<ChallengeFormField, string>> {
    return {
      title: this.title(),
      description: this.description(),
      type: this.type(),
      difficulty: this.difficulty(),
      retries: this.retries(),
      approvalThreshold: this.approvalThreshold(),
    };
  }

  /** Whether the basic information panel holds values the engine accepts. */
  readonly basicFieldsValid = computed(() => {
    const t = this.title().trim();
    if (!t || t.length > 100 || this.titleBlocksCreate()) {
      return false;
    }
    if (this.description().trim().length > DESCRIPTION_HTML_MAX_LENGTH) {
      return false;
    }
    if (this.type() !== 'PRACTICAL' && this.type() !== 'THEORETICAL') {
      return false;
    }
    if (!['BASIC', 'MEDIUM', 'ADVANCED'].includes(this.difficulty())) {
      return false;
    }
    const r = Number(this.retries().trim());
    if (this.retries().trim() === '' || isNaN(r) || !Number.isInteger(r) || r < 0) {
      return false;
    }
    const ceiling = this.authoringParameters.maxRetries();
    if (ceiling !== null && r > ceiling) {
      return false;
    }
    const a = Number(this.approvalThreshold().trim());
    if (
      this.approvalThreshold().trim() === '' ||
      isNaN(a) ||
      !Number.isInteger(a) ||
      a < 0 ||
      a > this.maximumThreshold()
    ) {
      return false;
    }
    return true;
  });

  readonly settingsInvalid = computed(() => !!this.rulesCard()?.hasErrors());

  /** Checks overall form validity */
  readonly isFormValid = computed(() => this.basicFieldsValid() && !this.settingsInvalid());

  /**
   * Whether the form holds anything worth keeping: any basic field off its
   * initial value, or any advanced setting off the standard one. Untouched
   * defaults stay clean so a pristine form never asks before leaving.
   */
  readonly hasUnsavedChanges = computed(() => {
    if (this.isReadOnly()) return false;
    if (this.createdChallenge()) return true;
    if (this.isEditing()) {
      return (
        this.isFormInitialized() &&
        this.loadedSnapshot() !== null &&
        this.loadedSnapshot() !== this.formSnapshot()
      );
    }
    const entry = this.entryValues;
    return (
      this.title().trim() !== entry.title ||
      this.description() !== entry.description ||
      this.type() !== this.initialType() ||
      this.difficulty() !== entry.difficulty ||
      this.retries().trim() !== '2' ||
      this.approvalThreshold().trim() !== '60' ||
      (this.needsPracticalPreparation() &&
        (this.programmingLanguage() !== String(ProgrammingLanguage.Java) ||
          this.practicalType() !== String(PracticalChallengeType.AlgorithmsWithAutomaticTests))) ||
      changedSettings(this.settings(), CREATE_SETTINGS).length > 0
    );
  });

  private formSnapshot(): string {
    return JSON.stringify({
      title: this.title(),
      description: this.description(),
      type: this.type(),
      difficulty: this.difficulty(),
      retries: this.retries(),
      approvalThreshold: this.approvalThreshold(),
      settings: this.settings(),
    });
  }

  /** Applies all drawer values after its catalog and range validation succeeds. */
  applyImportedValues(values: ChallengeCreateFormValues): void {
    // Values are fully validated by the drawer before this point; only then update page state.
    this.title.set(values.title);
    this.description.set(values.description);
    this.type.set(values.type);
    this.difficulty.set(values.difficulty);
    this.retries.set(String(values.retries));
    this.approvalThreshold.set(String(values.approvalThreshold));
    if (values.practicalType) this.practicalType.set(values.practicalType);
    // The imported language and frontend only name technologies: the backend resolves them.
    if (values.language) {
      this.selection.replace(this.technologiesFor(values.language, values.frontendKind));
    }
    this.settings.update(current => ({
      ...withXp(current, values.xp),
      xpSemantics: values.xpSemantics,
      timeLimitMinutes: values.timeLimitMinutes,
      onTimeLimit: values.onTimeLimit,
      gradingMode: values.gradingMode,
      itemsAllowed: values.itemsAllowed,
      // The file carries no effects; the engine refuses items without one, so they all stay on.
      ...(values.itemsAllowed
        ? current.allowedItemEffects.length
          ? {}
          : { allowedItemEffects: CHALLENGE_ITEM_EFFECTS.map(effect => effect.alias) }
        : { allowedItemEffects: [], maxItemsPerAttempt: null }),
      scoreRounding: values.scoreRounding,
      coins: values.coins,
    }));
  }

  /** Catalog technologies an imported language and frontend kind name; the resolver judges them. */
  private technologiesFor(language: string, frontendKind: string | null | undefined): string[] {
    const options = this.selection.options();
    const base = options.find(option => option.language === language);
    const frontend =
      frontendKind && frontendKind !== 'none'
        ? options.find(option => option.id === frontendKind)
        : undefined;
    return [base, frontend].flatMap(option => (option ? [option.id] : []));
  }

  /** Applies the modality the resolved technologies offer, after the author agreed to it. */
  confirmTypeReplacement(): void {
    const next = this.pendingType();
    if (!next) return;
    this.practicalType.set(next);
    this.pendingType.set(null);
  }

  cancelTypeReplacement(): void {
    this.pendingType.set(null);
  }

  /** Name of a modality, as the selector shows it. */
  typeLabel(type: string): string {
    return this.i18n.t('contentPage.type.' + type);
  }

  reloadChallenge(): void {
    this.resourceRetries.retryAll();
  }

  retryOpeningDate(): void {
    this.resourceRetries.retry('opening');
  }

  retryTitleCheck(): void {
    this.resourceRetries.retry('ownChallenges');
  }

  constructor() {
    this.prefillFromEntryUrl();
    // The way back is the course the challenge belongs to, not the catalog: the entry link's own
    // return URL when it carried one, else the course home. Until the course answers (or when the
    // challenge has none) the route's "Desafíos" crumb stays.
    inject(BreadcrumbService).bindParentCrumb(() => {
      const context = this.authoringContext();
      if (context.origin !== 'course') return null;
      const courseId = this.courseCohortId();
      if (!courseId) return null;
      const course = this.aiCohortResource.hasValue() ? this.aiCohortResource.value() : undefined;
      const returnPath = context.returnUrl ?? `/courses/${courseId}/general`;
      if (course?.id === courseId) {
        return [
          {
            label: this.i18n.t('navbar.items.courses'),
            path: '/courses',
          },
          {
            label: cohortDisplayName(course),
            path: returnPath,
          },
        ];
      }
      if (this.aiCohortResource.error()) {
        return [
          {
            label: this.i18n.t('navbar.items.courses'),
            path: '/courses',
          },
          {
            label: this.i18n.t('challengeForm.courseCrumb'),
            path: returnPath,
          },
        ];
      }
      return null;
    });
    afterNextRender(
      () => {
        setTimeout(() => {
          if (!this.isEditing() && !this.isReadOnly()) {
            this.host.nativeElement.querySelector<HTMLElement>('#rtEditor')?.focus();
          }
        });
      },
      { injector: this.injector },
    );
    effect(() => {
      if (this.needsPracticalPreparation()) this.teaching.load();
    });
    // The resolved technologies are the source of the language and the frontend; the backend judges
    // them for the chosen modality, so a modality change asks again.
    effect(() => {
      const answer = this.selection.result();
      if (!this.selection.resolved() || !answer) return;
      untracked(() => {
        this.programmingLanguage.set(answer.language ?? '');
        this.frontendKind.set((answer.frontendKind ?? 'none').toLowerCase());
      });
    });
    effect(() => {
      const type = this.practicalType();
      untracked(() => this.selection.challengeType.set(type));
    });
    // Picking a technology the chosen modality does not accept (SQL under algorithms) moves the
    // modality to one it accepts, so the pick and the modality are never a circular restriction.
    effect(() => {
      const type = this.selection.challengeType();
      if (!type || !(FORM_PRACTICAL_TYPES as readonly string[]).includes(type)) return;
      untracked(() => {
        if (this.practicalType() !== type) this.practicalType.set(type);
      });
    });
    // A resolved language that does not offer the chosen modality (a query technology only offers
    // the query) never swaps it silently: the author confirms the replacement or changes the pick.
    effect(() => {
      const creatable = this.creatableTypes();
      const type = this.practicalType();
      const resolved = this.selection.resolved();
      untracked(() => {
        this.pendingType.set(
          resolved && !(creatable as readonly string[]).includes(type)
            ? (creatable[0] ?? null)
            : null,
        );
      });
    });

    // The entry URL fixes the modality; a reused page follows it and restores the
    // fallback once the URL no longer carries one, unless the user chose another.
    effect(() => {
      if (this.isEditing()) return;
      const requested = this.requestedType();
      if (requested !== null) {
        this.urlFixedType = requested;
        if (this.type() !== requested) {
          this.type.set(requested);
        }
        return;
      }
      const previouslyFixed = this.urlFixedType;
      this.urlFixedType = null;
      if (previouslyFixed !== null && this.type() === previouslyFixed) {
        this.type.set(this.initialType());
      }
    });

    effect(() => {
      const id = this.activeChallengeId();
      const challenge = this.resolvedChallenge();
      if (!id) {
        if (this.loadedChallengeId() !== null) {
          this.resetForm();
          this.loadedDueDate.set(null);
          this.loadedOpensAt.set(null);
          this.baseVersion.set(1);
          this.loadedSnapshot.set(null);
        }
        this.isFormInitialized.set(true);
        this.loadedChallengeId.set(null);
        return;
      }
      if (this.loadedChallengeId() !== id) {
        this.isFormInitialized.set(false);
        this.loadedSnapshot.set(null);
      }
      if (!challenge || this.loadedChallengeId() === id) return;

      this.title.set(challenge.title);
      this.description.set(normalizeDescription(challenge.description));
      this.type.set(challenge.type);
      this.difficulty.set(challenge.difficulty);
      this.retries.set(String(challenge.retries));
      this.approvalThreshold.set(String(challenge.approvalThreshold));
      this.loadedDueDate.set(challenge.dueDate);
      this.loadedOpensAt.set(challenge.opensAt);
      this.baseVersion.set(challenge.currentVersion);
      this.settings.set(challenge.settings);
      this.loadedChallengeId.set(id);
      this.isFormInitialized.set(true);
      this.loadedSnapshot.set(this.formSnapshot());
    });

    effect(() => {
      if (this.isEditing()) return;
      const permission = this.aiPermission();
      const llmAllowed = this.settings().llmAllowed;
      const aiEvaluator = this.aiEvaluator();
      if (permission !== 'allowed' || this.nodeUsesAi() === false) {
        untracked(() => {
          if (llmAllowed) {
            this.settings.update(s => ({ ...s, llmAllowed: false }));
          }
          if (aiEvaluator) {
            this.aiEvaluator.set(false);
          }
        });
      }
    });

    effect(() => {
      if (this.isEditing()) return;
      if (!this.evaluatorAvailable()) {
        untracked(() => {
          if (this.aiEvaluator()) {
            this.aiEvaluator.set(false);
          }
        });
      }
    });

    // Editing starts the Evaluator from the saved plan, once: AI criteria already there mean it is on.
    effect(() => {
      if (this.evaluatorSeeded || !this.savedPlan.hasValue()) return;
      this.evaluatorSeeded = true;
      const plan = this.savedPlan.value();
      const version = plan?.candidate ?? plan?.active;
      const usesAi = version?.document.items.some(item => item.source === 'NON_DETERMINISTIC');
      if (usesAi) untracked(() => this.aiEvaluator.set(true));
    });

    // An edit takes the kind of the challenge from the service that owns it: the Evaluator only
    // applies to workspace challenges, never to an inline one.
    effect(() => {
      if (!this.isEditing() || !this.editedPracticalChallenge.hasValue()) return;
      const kind = this.editedPracticalChallenge.value()?.['type'];
      if (typeof kind === 'string' && kind) untracked(() => this.practicalType.set(kind));
    });

    // Warns before the tab is closed or reloaded with an unsaved draft.
    // In-app navigation is covered by the leave guard; the browser shows its
    // own confirmation text for this event.
    effect(onCleanup => {
      if (!this.hasUnsavedChanges() || typeof window === 'undefined') {
        return;
      }
      const handler = (event: BeforeUnloadEvent): void => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      onCleanup(() => window.removeEventListener('beforeunload', handler));
    });
  }

  /** The chosen settings; with one attempt, no retry-only options. */
  private settingsToSend(): ChallengeSettings {
    const raw = this.settings();
    const llmAllowed = this.isEditing()
      ? Boolean(raw.llmAllowed)
      : Boolean(raw.llmAllowed && this.aiPermission() === 'allowed');
    const settings: ChallengeSettings = {
      ...raw,
      llmAllowed,
    };
    return allowsSingleAttempt(this.settingsContext()) ? withoutRetryOptions(settings) : settings;
  }

  /**
   * Submits the creation form to the backend service.
   */
  /** Enter on a single-line field submits, the way every other form of the app answers it. */
  submitOnEnter(event: Event): void {
    const target = event.target;
    // Text inputs only: the description and every editor keep Enter as a newline.
    if (!(target instanceof HTMLInputElement) || target.type !== 'text') return;
    if (this.importExportOpen()) return;
    event.preventDefault();
    this.onSubmit();
  }

  onSubmit(): void {
    if (this.submitting() || this.isReadOnly() || this.loadingFailed()) return;
    const created = this.createdChallenge();
    if (!created && this.titleBlocksCreate()) return;
    if (created) {
      this.continueCreatedChallenge(created);
      return;
    }
    if (this.openingDateUnavailable()) {
      this.errorMessage.set(this.i18n.t(this.openingDateBlockedKey()));
      return;
    }
    this.hasSubmitted.set(true);
    this.errorMessage.set('');
    this.gitAuthoringError.set(false);
    this.refused.set({});
    this.refusedSettings.set(null);

    if (!this.isFormValid()) {
      this.focusFirstInvalidField();
      return;
    }
    if (this.needsPracticalPreparation() && !this.languageCatalog.ready()) {
      this.errorMessage.set(this.i18n.t('languageCatalog.notReady'));
      return;
    }
    if (this.needsPracticalPreparation() && !this.selection.resolved()) {
      this.errorMessage.set(this.i18n.t('technologySelector.notResolved'));
      return;
    }
    if (this.needsPracticalPreparation() && !this.practicalConfigurationValid()) {
      // The notice under the definition card already explains an unusable cohort: focusing it
      // gives the feedback of the click as a single message, instead of a second callout
      // worded differently (error sheet: "one message only").
      const notice = this.destinationNotice();
      if (!this.practicalDestination() && notice) {
        notice.nativeElement.focus();
        return;
      }
      // A cohort that resolved but a modality the language does not offer is the author's to fix.
      const modalityOnly =
        !!this.practicalDestination() && !this.isCreatableType(this.practicalType());
      this.errorMessage.set(
        this.i18n.t(
          modalityOnly
            ? 'challengeForm.practical.modalityUnavailable'
            : this.cohortPickerVisible() && !this.practicalDestination()
              ? 'challengeForm.practical.chooseCohort'
              : 'challengeForm.practical.destinationRequired',
        ),
      );
      return;
    }

    const payload: CreateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      type: this.type(),
      difficulty: this.difficulty(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      settings: this.settingsToSend(),
    };

    const sent = this.sentValues();
    const challengeId = this.activeChallengeId();
    if (challengeId) {
      this.saveExistingChallenge(challengeId, sent);
      return;
    }

    this.submitting.set(true);
    const destination = this.practicalDestination();
    const context = this.authoringContext();
    // The callout below the tabs shows every failure, so the global toast would only repeat it.
    const options = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
    this.challengesService
      .createChallenge(payload, options)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: createdChallenge => {
          this.createdDestination.set(destination);
          this.createdContext = context;
          this.createdChallenge.set(createdChallenge);
          this.continueCreatedChallenge(createdChallenge);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          const refusal = challengeRefusal(err);
          const keys = refusalMessageKeys(refusal);
          const gitKey = challengeGitAuthoringErrorKey(err);
          this.gitAuthoringError.set(gitKey === 'challengeForm.errors.gitNotConfigured');
          this.refused.set(refusedValues(refusal, sent));
          this.refusedSettings.set({
            fields: refusal?.settingsFields ?? [],
            settings: this.settings(),
          });
          this.errorMessage.set(
            gitKey
              ? this.i18n.t(gitKey)
              : keys.length
                ? keys.map(key => this.i18n.t(key)).join(' ')
                : this.i18n.t(challengeMutationErrorKey(err, 'challengeForm.errors.create')),
          );
          if (refusal?.fields.length) {
            this.focusFirstInvalidField();
          }
        },
      });
  }

  /**
   * Fills the basic fields a course node editor already chose (an optional inherited challenge
   * title, description, difficulty),
   * so the author does not type them twice. Only a new challenge reads them.
   */
  private prefillFromEntryUrl(): void {
    const params = this.activatedRoute?.snapshot.queryParamMap;
    if (!params || this.activeChallengeId()) return;
    const difficulty = params.get('difficulty');
    this.entryValues = {
      title: this.authoringContext().title ?? '',
      description: normalizeDescription((params.get('description') ?? '').trim()).slice(
        0,
        DESCRIPTION_HTML_MAX_LENGTH,
      ),
      difficulty:
        difficulty === 'BASIC' || difficulty === 'MEDIUM' || difficulty === 'ADVANCED'
          ? difficulty
          : 'MEDIUM',
    };
    this.title.set(this.entryValues.title);
    this.description.set(this.entryValues.description);
    this.difficulty.set(this.entryValues.difficulty);
  }

  /**
   * Continues the created challenge on its authoring screen, carrying the course
   * context in the query string so it can offer the way back.
   */
  private openAuthoring(createdChallenge: Challenge): Promise<boolean> {
    // Inline and SQL challenges are authored with their answer key editor,
    // which lives on the setup page; the template editor would only redirect it there.
    const practicalScreen = isKeyAuthoredType(this.practicalType()) ? 'setup' : 'edit';
    const path =
      createdChallenge.type === 'PRACTICAL'
        ? ['/challenges', 'practical', practicalScreen, createdChallenge.id]
        : ['/challenges', 'theoretical', 'authoring', createdChallenge.id];
    const destination = this.practicalDestination();
    const queryParams: Record<string, string | boolean> = {
      ...(this.createdContext ?? this.authoringContext()),
      ...(createdChallenge.type === 'PRACTICAL' && destination
        ? { courseCohortId: destination.cohortId }
        : {}),
      // The language travels with the hand-off so a later materialization never falls back to Java.
      ...(createdChallenge.type === 'PRACTICAL' &&
      this.programmingLanguage() !== String(ProgrammingLanguage.Java)
        ? { language: this.programmingLanguage() }
        : {}),
      // The choice is explicit both ways: an unchecked Evaluator must not leave AI criteria on offer.
      ...(createdChallenge.type === 'PRACTICAL' &&
      this.aiPermission() === 'allowed' &&
      !this.aiHidden()
        ? { aiEvaluator: this.aiEvaluator() ? 'LLM' : 'INTERNAL' }
        : {}),
    };
    // The hand-over carries the challenge itself so the authoring screen can name it right away.
    return Object.keys(queryParams).length > 0
      ? this.router.navigate(path, { queryParams, state: { challenge: createdChallenge } })
      : this.router.navigate(path, { state: { challenge: createdChallenge } });
  }

  /** Retain the created id on failure: retry preparation/navigation, never the Motor POST. */
  private continueCreatedChallenge(created: Challenge): void {
    this.errorMessage.set('');
    this.gitAuthoringError.set(false);
    this.submitting.set(true);
    if (created.type !== 'PRACTICAL') {
      void this.navigateToAuthoring(created);
      return;
    }
    const destination = this.practicalDestination();
    const practicalType = this.practicalType();
    if (
      !destination ||
      !this.practicalConfigurationValid() ||
      !this.isCreatableType(practicalType)
    ) {
      this.submitting.set(false);
      this.errorMessage.set(this.i18n.t('challengeForm.practical.destinationRequired'));
      return;
    }
    this.preparingPractical.set(true);
    this.practicalAuthoring
      .ensureFromMotor(
        created.id,
        destination.courseId,
        practicalType,
        destination.cohortId,
        ...this.creationArguments(practicalType),
        this.composition(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: prepared => {
          this.preparingPractical.set(false);
          if (prepared.courseCohortId !== destination.cohortId) {
            this.submitting.set(false);
            this.errorMessage.set(this.i18n.t('teachingDestination.conflict'));
            return;
          }
          void this.navigateToAuthoring(created);
        },
        error: (error: unknown) => {
          this.preparingPractical.set(false);
          this.submitting.set(false);
          this.gitAuthoringError.set(
            challengeGitAuthoringErrorKey(error) === 'challengeForm.errors.gitNotConfigured',
          );
          this.errorMessage.set(
            this.i18n.t(
              error instanceof WriteHttpError
                ? (compositionFailureKey(error.code ?? error.type) ??
                    languageFailureKey(error.code ?? error.type) ??
                    'challengeForm.practical.prepareFailed')
                : 'challengeForm.practical.prepareFailed',
            ),
          );
        },
      });
  }

  private async navigateToAuthoring(created: Challenge): Promise<void> {
    this.leaveConfirmed = true;
    try {
      if (!(await this.openAuthoring(created))) {
        this.errorMessage.set(this.i18n.t('challengeForm.openFailed'));
      }
    } catch {
      this.errorMessage.set(this.i18n.t('challengeForm.openFailed'));
    } finally {
      this.leaveConfirmed = false;
      this.submitting.set(false);
    }
  }

  /**
   * Language and frontend that travel with the hand-off. Java without a frontend preserves the
   * legacy request shape; a Java frontend keeps the optional language position empty.
   * @param type challenge type of the hand-off
   * @returns optional language and frontend arguments of the request
   */
  /** Whether the catalog publishes the type for the resolved language and the form has its flow. */
  private isCreatableType(type: string): type is PracticalChallengeType {
    return (this.creatableTypes() as readonly string[]).includes(type);
  }

  private creationArguments(
    type: PracticalChallengeType,
  ): [language: string | undefined, frontendKind: string | undefined] {
    const language = fixedLanguageOf(type) ?? this.programmingLanguage();
    // Refactoring is a single-project challenge: it never carries a frontend.
    if (
      type === PracticalChallengeType.Refactoring ||
      language !== String(ProgrammingLanguage.Java)
    ) {
      return [language, undefined];
    }
    const frontendKind = this.frontendKind();
    return [undefined, frontendKind === 'none' ? undefined : frontendKind];
  }

  /** The edit was opened from a roadmap node: it can continue to the content or go back to the node. */
  readonly canContinueToContent = computed(
    () => this.isEditing() && this.type() === 'PRACTICAL' && !!this.authoringContext().nodeUnitId,
  );
  /** Set by the "save and continue" action: the next save goes on to the content editor. */
  private readonly continueToContent = signal(false);

  /**
   * Saves an edit and then goes on to the content editor (`true`) or back to where it came from.
   * @param toContent whether to continue to the content of the challenge
   */
  submitEdit(toContent: boolean): void {
    this.continueToContent.set(toContent);
    this.onSubmit();
  }

  /**
   * Where an edit goes once saved. Continuing, or choosing the AI Evaluator while editing, opens the
   * content editor with the same course context (the plan keeps the AI criteria written there).
   * From a node the edit goes back to it, handing the challenge back; otherwise to the list.
   */
  private afterEditNavigation(id: string): Promise<boolean> {
    const context = this.authoringContext();
    const practical = this.type() === 'PRACTICAL';
    const aiOffered = practical && this.aiPermission() === 'allowed' && !this.aiHidden();
    const toContent = this.continueToContent();
    this.continueToContent.set(false);
    if (practical && (toContent || (aiOffered && this.aiEvaluator()))) {
      const cohortId = this.aiCohortId();
      return this.router.navigate(['/challenges', 'practical', 'edit', id], {
        queryParams: {
          ...context,
          ...(cohortId && !context.courseCohortId ? { courseCohortId: cohortId } : {}),
          ...(aiOffered ? { aiEvaluator: this.aiEvaluator() ? 'LLM' : 'INTERNAL' } : {}),
        },
      });
    }
    if (context.returnUrl) {
      return this.router.navigateByUrl(context.returnUrl, {
        state: nodeHandBackState(context, id),
      });
    }
    return this.leaveAuthoring();
  }

  private saveExistingChallenge(
    id: string,
    sent: Partial<Record<ChallengeFormField, string>>,
  ): void {
    const payload: UpdateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      difficulty: this.difficulty(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      dueDate: this.loadedDueDate(),
      opensAt: this.loadedOpensAt(),
      settings: this.settingsToSend(),
      baseVersion: this.baseVersion(),
    };
    this.submitting.set(true);
    const options = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
    this.challengesService.updateChallenge(id, payload, options).subscribe({
      next: () => {
        this.submitting.set(false);
        this.leaveConfirmed = true;
        void this.afterEditNavigation(id).finally(() => {
          this.leaveConfirmed = false;
        });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const refusal = challengeRefusal(err);
        const keys = refusalMessageKeys(refusal);
        this.refused.set(refusedValues(refusal, sent));
        this.refusedSettings.set({
          fields: refusal?.settingsFields ?? [],
          settings: this.settings(),
        });
        this.errorMessage.set(
          keys.length
            ? keys.map(key => this.i18n.t(key)).join(' ')
            : this.i18n.t(challengeMutationErrorKey(err, 'challengeForm.errors.update')),
        );
        if (refusal?.fields.length) this.focusFirstInvalidField();
      },
    });
  }

  /** Moves focus to the first marked field, basic fields first. */
  private focusFirstInvalidField(): void {
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Cancels creation and returns to where the author came from.
   */
  onCancel(): void {
    if (this.submitting()) {
      return;
    }
    this.resetForm();
    void this.leaveAuthoring();
  }

  /**
   * Leaves for the course section that opened the page, or for the course itself when the entry
   * carried no safe return path.
   */
  private leaveAuthoring(): Promise<boolean> {
    const { returnUrl, courseCohortId } = this.authoringContext();
    return this.router.navigateByUrl(
      returnUrl ??
        (courseCohortId ? `/courses/${encodeURIComponent(courseCohortId)}/general` : '/courses'),
    );
  }

  /**
   * Leaves for the catalog, asking first when the form holds a draft.
   * Wired to the Cancel action and the catalog breadcrumb.
   */
  requestCancel(): void {
    if (this.submitting()) {
      return;
    }
    if (!this.hasUnsavedChanges()) {
      this.onCancel();
      return;
    }
    this.pendingNavigation.set({ cancel: true });
  }

  /**
   * Asked by the route guard before any navigation leaves the page. A draft
   * holds the navigation back and opens the same confirmation the page's own
   * Cancel action uses; confirming resumes it.
   * @param targetUrl the URL the router was heading to
   */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || !this.hasUnsavedChanges()) {
      return true;
    }
    if (!this.pendingNavigation()) {
      this.pendingNavigation.set({ url: targetUrl });
    }
    return false;
  }

  /**
   * Leaves through the held navigation, dropping the draft only once the
   * departure succeeds: a failed or vetoed navigation keeps the draft.
   */
  confirmLeave(): void {
    const pending = this.pendingNavigation();
    this.pendingNavigation.set(null);
    if (!pending) {
      return;
    }
    const isCancel = 'cancel' in pending;
    // The flag clears once the resumed navigation settles, so a second guard
    // run inside the same navigation still sees it, without leaking it open.
    this.leaveConfirmed = true;
    const navigation = isCancel ? this.leaveAuthoring() : this.router.navigateByUrl(pending.url);
    void navigation
      .then(departed => {
        if (departed && isCancel) {
          this.resetForm();
        }
      })
      .finally(() => {
        this.leaveConfirmed = false;
      });
  }

  /**
   * Stays on the page; the draft is untouched and focus returns to the trigger.
   */
  cancelLeave(): void {
    this.pendingNavigation.set(null);
  }

  /**
   * Resets form values and errors to their initial states.
   */
  private resetForm(): void {
    this.createdContext = null;
    this.createdChallenge.set(null);
    this.createdDestination.set(undefined);
    this.manualDestination.set(undefined);
    this.practicalType.set(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    this.programmingLanguage.set(ProgrammingLanguage.Java);
    this.frontendKind.set('none');
    this.hasSubmitted.set(false);
    this.errorMessage.set('');
    this.refused.set({});
    this.refusedSettings.set(null);
    this.title.set('');
    this.description.set('');
    this.type.set(this.initialType());
    this.difficulty.set('MEDIUM');
    this.retries.set('2');
    this.approvalThreshold.set('60');
    this.settings.set({ ...CREATE_SETTINGS });
    this.aiEvaluator.set(false);
  }
}

function hasOpeningDate(challenge: Challenge | undefined): boolean {
  return (
    challenge !== undefined && (challenge.opensAt === null || typeof challenge.opensAt === 'string')
  );
}
