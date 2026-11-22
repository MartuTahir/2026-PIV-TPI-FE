import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericTitle,
  GenericCallout,
  GenericEmptyState,
  GenericDateTimeField,
  GenericInput,
  GenericConfirmModal,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { skipErrorToast } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { ToastService } from '../../../../core/services/toast.service';
import { inlineErrors } from '../../data-access/challenge-error-message';
import {
  challengeMutationErrorKey,
  challengePublicationErrorKey,
} from '../../data-access/challenge-page-errors';
import { watchChallengeResourceRetries } from '../../data-access/challenge-resource-retries';

import { FieldHelpComponent } from '../../ui/field-help/field-help.component';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { ChallengesService } from '../../data-access/challenges.service';
import {
  ChallengeDifficulty,
  ChallengeStatus,
  UpdateChallengeRequest,
  ChallengeOpeningMode,
} from '../../types/challenge-response';
import {
  ChallengeSettings,
  CHALLENGE_SETTINGS_DEFAULTS,
  allowsSingleAttempt,
  resolveChallengeSettings,
  withoutRetryOptions,
} from '../../types/challenge-settings';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';
import { DESCRIPTION_HTML_MAX_LENGTH } from '../../utils/challenge-html.util';
import {
  ChallengeFormField,
  RefusedValues,
  challengeRefusal,
  refusalMessageKeys,
  refusedValues,
} from '../../data-access/challenge-refusal';
import {
  dueDateProblem,
  dueDateToSend,
  isFutureOpening,
  opensAtProblem,
  opensAtToSend,
  toDateTimeLocal,
  baseXpFor,
  settingsContext,
  xpRangeFor,
} from '../../utils/challenge-authoring.util';

/**
 * Challenge detail and edition page.
 * Loads the current challenge definition and sends PUT /api/engine-challenge/challenges/{id} with baseVersion.
 */
@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [
    FieldHelpComponent,
    ChallengeSettingsFormComponent,
    GenericBadge,
    GenericButton,
    GenericTitle,
    TPipe,
    GenericCallout,
    GenericEmptyState,
    GenericDateTimeField,
    GenericInput,
    GenericConfirmModal,
    GenericSelect,
    GenericSkeleton,
    GenericTextarea,
  ],
  templateUrl: './challenge-detail-page.component.html',
  styleUrls: ['./challenge-detail-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent implements LeaveConfirmable {
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(ChallengesService);
  private readonly authoringParameters = inject(AuthoringParametersService);

  private readonly router = inject(Router);
  /** Success is announced here; the callouts above the form are for persistent errors. */
  private readonly toast = inject(ToastService);
  private readonly settingsForm = viewChild(ChallengeSettingsFormComponent);

  /** Route input parameter binding */
  readonly challengeId = input<string>();
  /** Keeps the existing `?tab=publish` catalog link focused on the publication section. */
  readonly tab = input<string>();

  /** Background resources */
  // The page shows a failed read of the challenge and of its versions itself.
  readonly catalogResource = this.service.getChallengeResource(
    () => this.challengeId(),
    inlineErrors(),
  );
  readonly versionsResource = this.service.getChallengeVersionsResource(
    () => this.challengeId(),
    inlineErrors(),
  );

  /** Form field signals */
  readonly title = signal<string>('');
  readonly descriptionMax = DESCRIPTION_HTML_MAX_LENGTH;
  readonly description = signal<string>('');
  readonly difficulty = signal<ChallengeDifficulty>('MEDIUM');
  readonly retries = signal<string>('2');
  readonly approvalThreshold = signal<string>('70');
  readonly baseVersion = signal<number>(1);
  /** Engine due date (G09-HU39), as the local value a datetime-local input handles. */
  readonly deadline = signal<string>('');
  /** Due date of the loaded version as the engine sent it; keeping it is always allowed. */
  private readonly loadedDueDate = signal<string | null>(null);
  /** Opening date, as the local value a datetime-local input handles; empty opens on publish. */
  readonly opensAt = signal<string>('');
  /** Opening date as the engine sent it; an edit replaces it, so it is always sent back. */
  private readonly loadedOpensAt = signal<string | null>(null);
  /** The opening date comes from its own read; without it an edit would erase it. */
  readonly openingResource = this.service.getChallengeOpeningResource(() => this.challengeId());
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
  });
  /** Whether the saved opening date still lies ahead: publishing then asks how to open. */
  readonly scheduledOpening = computed(() => isFutureOpening(this.loadedOpensAt()));
  /** Opening date shown in the publish choice. */
  readonly scheduledOpeningLabel = computed(() => {
    const opensAt = this.loadedOpensAt();
    return opensAt ? this.regionalFormat.dateTime(opensAt) : '';
  });
  readonly opensAtError = computed(() => {
    this.i18n.lang();
    const problem = opensAtProblem(this.opensAt(), this.deadline());
    return problem ? this.i18n.t('challengeForm.validation.' + problem) : '';
  });
  /** Saving is held while the opening date could not be read, so it is never erased by accident. */
  readonly openingUnknown = computed(
    () =>
      !!this.challengeId() && (this.openingResource.isLoading() || !!this.openingResource.error()),
  );
  /** Configurable behavior of the loaded version (G09-HU37). */
  readonly settings = signal<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });
  /** What the settings need to know of the basic fields right now. */
  readonly settingsContext = computed(() =>
    settingsContext(
      this.retries(),
      this.approvalThreshold(),
      baseXpFor(this.authoringParameters.parameters()?.xpByDifficulty, this.difficulty()),
      xpRangeFor(this.authoringParameters.parameters()?.xpByDifficulty, this.difficulty()),
    ),
  );

  /** Form status and UX signals */
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  /** Values the engine refused on the last save; each field shows it until it changes. */
  readonly refused = signal<RefusedValues>({});
  readonly isFormInitialized = signal<boolean>(false);
  /** Navigation held while the leave confirmation is open; confirming resumes it. */
  readonly pendingNavigation = signal<{ url: string } | { cancel: true } | null>(null);
  /** Lets one navigation through the leave guard, whatever its outcome. */
  private leaveConfirmed = false;
  /**
   * Values the draft had when it was last clean: what the engine sent on load,
   * then what it answered on save. The leave guard compares against this, not
   * against library defaults the loaded version may legitimately differ from.
   */
  private readonly loadedSnapshot = signal<{
    title: string;
    description: string;
    difficulty: ChallengeDifficulty;
    retries: string;
    approvalThreshold: string;
    deadline: string;
    opensAt: string;
    settings: string;
  } | null>(null);

  /** Difficulty dropdown options */
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['BASIC', 'MEDIUM', 'ADVANCED'].map(value => ({
      value,
      label: this.i18n.t('teacherCatalog.difficulties.' + value),
    }));
  });

  /** Resolves the initial challenge data from available resources */
  readonly resolvedChallenge = computed<
    | {
        title: string;
        description: string;
        difficulty: ChallengeDifficulty;
        retries: number;
        approvalThreshold: number;
        settings: ChallengeSettings;
        deadline: string | null;
        opensAt: string | null;
        currentVersion: number;
        /** Lifecycle from the identity lookup; the version history does not carry it. */
        status?: ChallengeStatus;
      }
    | undefined
  >(() => {
    const latestVersion = this.versionsResource.error()
      ? undefined
      : this.versionsResource.value()?.[0];
    if (!latestVersion || this.openingResource.isLoading()) {
      return undefined;
    }
    const catalog = this.catalogResource.error() ? undefined : this.catalogResource.value();
    return {
      title: latestVersion.title,
      description: latestVersion.description ?? '',
      difficulty: latestVersion.difficulty,
      retries: latestVersion.retries,
      approvalThreshold: latestVersion.approvalThreshold,
      settings: resolveChallengeSettings(latestVersion.settings),
      deadline: latestVersion.dueDate ?? null,
      opensAt: this.openingResource.error()
        ? null
        : (this.openingResource.value()?.opensAt ?? null),
      // The token of the version that filled these fields, never the catalogue's: if another
      // editor saved in between, that is a stale edit and the engine has to reject it.
      currentVersion: latestVersion.versionNumber,
      status: catalog?.status,
    };
  });

  readonly publishing = signal(false);
  readonly publishError = signal<string | null>(null);
  /** The publication waits for the bug-fixing or refactoring baseline of this challenge (#2951). */
  readonly validatingBaseline = computed(() => {
    const id = this.challengeId();
    return this.publishing() && !!id && this.service.baselinesWaiting().has(id);
  });

  readonly showPublishSection = computed(() => this.resolvedChallenge()?.status === 'DRAFT');

  /** The engine refuses every edit of an archived challenge, so its page is read-only. */
  readonly isArchived = computed(() => this.resolvedChallenge()?.status === 'ARCHIVED');

  /** Fields stay read-only while a save is in flight and for an archived challenge. */
  readonly fieldsLocked = computed(() => this.isSubmitting() || this.isArchived());

  readonly canPublish = computed(
    () =>
      this.showPublishSection() &&
      !!this.challengeId() &&
      !this.catalogResource.isLoading() &&
      !this.hasUnsavedChanges() &&
      !this.publishing() &&
      !this.isSubmitting(),
  );

  /**
   * Publication waiting for the author's confirmation, with the opening choice that
   * triggered it. Publishing is a one-way transition, so every publish button asks first.
   */
  readonly pendingPublish = signal<{ opening?: ChallengeOpeningMode } | null>(null);
  readonly isPublishConfirmOpen = computed(() => this.pendingPublish() !== null);

  /** Consequence shown in the confirmation: a kept future opening names its date. */
  readonly publishConfirmMessage = computed(() => {
    this.i18n.lang();
    return this.pendingPublish()?.opening === 'SCHEDULED'
      ? this.i18n.t('challengeForm.publishConfirm.messageScheduled', {
          date: this.scheduledOpeningLabel(),
        })
      : this.i18n.t('challengeForm.publishConfirm.message');
  });

  /** Opens the publication confirmation; it never opens while a publication is running. */
  requestPublish(opening?: ChallengeOpeningMode): void {
    if (!this.canPublish()) {
      return;
    }
    this.pendingPublish.set({ opening });
  }

  /** Runs the publication the author just confirmed. */
  confirmPublish(): void {
    const pending = this.pendingPublish();
    this.dismissPublish();
    if (pending) {
      this.onPublishChallenge(pending.opening);
    }
  }

  /** Drops the pending publication; the challenge stays a draft. */
  dismissPublish(): void {
    this.pendingPublish.set(null);
  }

  /**
   * Publishes the saved definition in Motor without notifying students.
   * The template reaches it only through `requestPublish` and its confirmation.
   */
  onPublishChallenge(opening?: ChallengeOpeningMode): void {
    const id = this.challengeId();
    if (!id || !this.canPublish()) {
      return;
    }

    this.publishing.set(true);
    this.publishError.set(null);

    // With a future opening date the author chooses: open now (default) or keep the date.
    const mode = this.scheduledOpening() ? (opening ?? 'NOW') : undefined;
    // The type lets a theoretical challenge skip the freeze the engine refuses for it (#2431).
    const type = this.catalogResource.error() ? undefined : this.catalogResource.value()?.type;
    this.service
      .updateChallengeStatus(id, 'PUBLISHED', mode, { context: inlineErrors() }, type)
      .subscribe({
        next: published => {
          if (mode === 'NOW') {
            // The engine moved the opening date to now: the form must not send the old one back.
            this.opensAt.set('');
            this.loadedOpensAt.set(null);
            this.snapshotDraft();
          }
          // Hide the action using the PATCH response, without waiting for a fresh GET.
          this.catalogResource.value.update(catalog =>
            catalog
              ? { ...catalog, status: published.status, currentVersion: published.currentVersion }
              : catalog,
          );
          // Success travels as a toast; only a persistent error earns a callout.
          this.toast.success(this.i18n.t('challengeForm.publishSuccess'));
          this.publishing.set(false);
          this.versionsResource.reload();
          this.catalogResource.reload();
        },
        error: (err: unknown) => {
          this.publishing.set(false);
          this.publishError.set(this.i18n.t(challengePublicationErrorKey(err)));
          afterNextRender(
            () => {
              this.host.nativeElement
                .querySelector<HTMLElement>('section[data-form-view="publish"] [role="alert"]')
                ?.focus();
            },
            { injector: this.injector },
          );
        },
      });
  }

  /** Title of the challenge as saved in the backend (does not mutate while editing in the form) */
  readonly savedChallengeTitle = signal<string>('');

  /** Display title for the header */
  readonly challengeTitle = computed<string>(() => {
    const challenge = this.resolvedChallenge();
    return challenge ? this.savedChallengeTitle() || challenge.title : '';
  });

  /**
   * Validation computed errors. They show as soon as a field is invalid: Save stays disabled
   * until the form is complete, so the reason must be visible before any submit.
   */
  readonly titleError = computed<string>(() => {
    this.i18n.lang();
    const val = this.title().trim();
    if (!val) {
      return this.i18n.t('challengeForm.validation.titleRequired');
    }
    if (val.length > 100) {
      return this.i18n.t('challengeForm.validation.titleTooLong');
    }
    return this.refusal('title', this.title());
  });

  readonly descriptionError = computed<string>(() => {
    this.i18n.lang();
    const val = this.description().trim();
    if (val.length > DESCRIPTION_HTML_MAX_LENGTH) {
      return this.i18n.t('challengeCreate.ui.validation.descriptionHtmlTooLong');
    }
    return this.refusal('description', this.description());
  });

  /** The select only offers valid values, so only an engine refusal can mark it. */
  readonly difficultyError = computed<string>(() => {
    this.i18n.lang();
    return this.refusal('difficulty', this.difficulty());
  });

  readonly retriesError = computed<string>(() => {
    this.i18n.lang();
    const val = this.retries().trim();
    if (val === '') {
      return this.i18n.t('challengeForm.validation.retriesRequired');
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0) {
      return this.i18n.t('challengeForm.validation.retriesInvalid');
    }
    const ceiling = this.authoringParameters.maxRetries();
    if (ceiling !== null && num > ceiling) {
      return this.i18n.t('challengeForm.validation.retriesAboveMax', { max: ceiling });
    }
    return this.refusal('retries', this.retries());
  });

  /** Score scale of the form (G09-HU37): the engine rejects a threshold above it. */
  readonly maximumThreshold = computed(() => this.settings().maxScore);

  readonly approvalThresholdError = computed<string>(() => {
    this.i18n.lang();
    const val = this.approvalThreshold().trim();
    if (val === '') {
      return this.i18n.t('challengeForm.validation.thresholdRequired');
    }
    const maximum = this.maximumThreshold();
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0 || num > maximum) {
      return this.i18n.t('challengeForm.validation.thresholdInvalid', { maximum });
    }
    return this.refusal('approvalThreshold', this.approvalThreshold());
  });

  /** The engine refuses only a new or moved due date that already passed (G09-HU39). */
  readonly deadlineError = computed<string>(() => {
    this.i18n.lang();
    const problem = dueDateProblem(this.deadline(), this.loadedDueDate());
    return problem
      ? this.i18n.t('challengeForm.validation.' + problem)
      : this.refusal('dueDate', this.deadline());
  });

  /** The engine's refusal of a field, while it still holds the value that was sent. */
  private refusal(field: ChallengeFormField, current: string): string {
    return this.refused()[field] === current ? this.i18n.t('challengeForm.refused.' + field) : '';
  }

  /** Form values as the refusal compares them; the type cannot change once created. */
  private sentValues(): Record<ChallengeFormField, string> {
    return {
      title: this.title(),
      description: this.description(),
      type: '',
      difficulty: this.difficulty(),
      retries: this.retries(),
      approvalThreshold: this.approvalThreshold(),
      dueDate: this.deadline(),
    };
  }

  /** Whether the basic information panel holds values the engine accepts. */
  readonly basicFieldsValid = computed(
    () =>
      !this.titleError() &&
      !this.descriptionError() &&
      !this.difficultyError() &&
      !this.retriesError() &&
      !this.approvalThresholdError() &&
      !this.deadlineError(),
  );

  /** Save is enabled only once every field holds a value the engine accepts. */
  readonly canSave = computed(
    () =>
      !this.isSubmitting() &&
      !this.publishing() &&
      !this.isArchived() &&
      this.basicFieldsValid() &&
      !this.opensAtError() &&
      !this.openingUnknown() &&
      !this.settingsForm()?.hasErrors(),
  );

  /** Explains a disabled Save while nothing is in flight. */
  readonly showSaveBlocked = computed(
    () => !this.canSave() && !this.isSubmitting() && !this.publishing() && !this.isArchived(),
  );

  /** Points the blocked notice at the advanced settings when only they hold the problem. */
  readonly saveBlockedKey = computed(() => {
    if (this.openingUnknown()) {
      return this.openingResource.isLoading()
        ? 'challengeForm.openingLoading'
        : 'challengeForm.saveBlockedOpening';
    }
    return this.basicFieldsValid()
      ? 'challengeForm.saveBlockedSettings'
      : 'challengeForm.saveBlocked';
  });

  /**
   * Whether the draft differs from the loaded version: any basic field or
   * advanced setting changed since load (or since the last save). Clean while
   * the form is still loading and for archived challenges, which are read-only.
   */
  readonly hasUnsavedChanges = computed(() => {
    if (!this.isFormInitialized() || this.isArchived()) {
      return false;
    }
    const baseline = this.loadedSnapshot();
    if (!baseline) {
      return false;
    }
    return (
      this.title() !== baseline.title ||
      this.description() !== baseline.description ||
      this.difficulty() !== baseline.difficulty ||
      this.retries() !== baseline.retries ||
      this.approvalThreshold() !== baseline.approvalThreshold ||
      this.deadline() !== baseline.deadline ||
      this.opensAt() !== baseline.opensAt ||
      JSON.stringify(this.settings()) !== baseline.settings
    );
  });

  /** Captures the current draft as the clean baseline for the leave guard. */
  private snapshotDraft(): void {
    this.loadedSnapshot.set({
      title: this.title(),
      description: this.description(),
      difficulty: this.difficulty(),
      retries: this.retries(),
      approvalThreshold: this.approvalThreshold(),
      deadline: this.deadline(),
      opensAt: this.opensAt(),
      settings: JSON.stringify(this.settings()),
    });
  }

  private readonly loadedChallengeId = signal<string | null>(null);

  constructor() {
    // Warns before the tab is closed or reloaded with unsaved edits. In-app
    // navigation is covered by the leave guard; the browser shows its own
    // confirmation text for this event.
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
    effect(() => {
      const id = this.challengeId();
      const challenge = this.resolvedChallenge();
      if (challenge && this.loadedChallengeId() !== id) {
        this.title.set(challenge.title);
        this.savedChallengeTitle.set(challenge.title);
        this.description.set(challenge.description);
        this.difficulty.set(challenge.difficulty);
        this.retries.set(String(challenge.retries));
        this.approvalThreshold.set(String(challenge.approvalThreshold));
        this.deadline.set(toDateTimeLocal(challenge.deadline));
        this.loadedDueDate.set(challenge.deadline);
        this.opensAt.set(toDateTimeLocal(challenge.opensAt));
        this.loadedOpensAt.set(challenge.opensAt);
        this.settings.set(challenge.settings);
        this.baseVersion.set(challenge.currentVersion || 1);
        this.loadedChallengeId.set(id ?? null);
        this.isFormInitialized.set(true);
        this.snapshotDraft();
        if (this.tab() === 'publish' && this.showPublishSection()) {
          afterNextRender(
            () =>
              this.host.nativeElement
                .querySelector<HTMLElement>('#challenge-publish-title')
                ?.focus(),
            { injector: this.injector },
          );
        }
      }
    });
  }

  /** Retries initial challenge reads after a transient network or server failure. */
  retryInitialLoad(): void {
    this.resourceRetries.retryAll();
  }

  /** Retries only the opening-date read, which must succeed before a safe save. */
  retryOpeningDate(): void {
    this.resourceRetries.retry('opening');
  }

  private settingsToSend(): ChallengeSettings {
    const current = this.settings();
    return allowsSingleAttempt(this.settingsContext()) ? withoutRetryOptions(current) : current;
  }

  /**
   * Navigates back to the courses.
   */
  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  /**
   * Leaves for the courses, asking first when the draft differs from the
   * loaded version. Wired to the back actions; section changes stay in-page.
   */
  requestGoBack(): void {
    if (this.isSubmitting() || this.publishing()) {
      return;
    }
    if (!this.hasUnsavedChanges()) {
      this.goBack();
      return;
    }
    this.pendingNavigation.set({ cancel: true });
  }

  /**
   * Asked by the route guard before any navigation leaves the page. Unsaved
   * edits hold the navigation back and open the same confirmation the back
   * actions use; confirming resumes it.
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
   * Leaves through the held navigation. There is nothing to reset: the draft
   * dies with the page on departure, and a failed navigation keeps it as is.
   */
  confirmLeave(): void {
    const pending = this.pendingNavigation();
    this.pendingNavigation.set(null);
    if (!pending) {
      return;
    }
    // The flag clears once the resumed navigation settles, so a second guard
    // run inside the same navigation still sees it, without leaking it open.
    this.leaveConfirmed = true;
    const navigation =
      'cancel' in pending
        ? this.router.navigate(['/courses'])
        : this.router.navigateByUrl(pending.url);
    void navigation.finally(() => {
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
   * Submits the updated challenge definition.
   */
  onSubmit(): void {
    if (
      !this.resolvedChallenge() ||
      this.isSubmitting() ||
      this.publishing() ||
      this.isArchived()
    ) {
      return;
    }
    if (!this.canSave()) {
      this.focusFirstInvalidField();
      return;
    }

    const id = this.challengeId();
    if (!id) {
      this.errorMessage.set(this.i18n.t('challengeForm.errors.invalidId'));
      return;
    }

    const payload: UpdateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      difficulty: this.difficulty(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      dueDate: dueDateToSend(this.deadline(), this.loadedDueDate()),
      opensAt: opensAtToSend(this.opensAt(), this.loadedOpensAt()),
      settings: this.settingsToSend(),
      baseVersion: this.baseVersion(),
    };

    const sent = this.sentValues();
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.refused.set({});

    // The callout above the form shows every failure, so the global toast would only repeat it.
    const options = { context: skipErrorToast() };
    this.service.updateChallenge(id, payload, options).subscribe({
      next: updated => {
        this.isSubmitting.set(false);
        // Success travels as a toast; only a persistent error earns a callout.
        this.toast.success(this.i18n.t('challengeForm.saveSuccess'));
        this.baseVersion.set(updated.currentVersion);
        this.title.set(updated.title);
        this.savedChallengeTitle.set(updated.title);
        this.description.set(updated.description ?? '');
        this.difficulty.set(updated.difficulty);
        this.retries.set(String(updated.retries));
        this.approvalThreshold.set(String(updated.approvalThreshold));
        this.deadline.set(toDateTimeLocal(updated.dueDate));
        this.loadedDueDate.set(updated.dueDate ?? null);
        this.opensAt.set(toDateTimeLocal(updated.opensAt));
        this.loadedOpensAt.set(updated.opensAt ?? null);
        const updatedSettings = resolveChallengeSettings(updated.settings);
        this.settings.set(updatedSettings);
        this.snapshotDraft();
        this.versionsResource.reload();
        this.catalogResource.reload();
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        const refusal = challengeRefusal(err);
        const keys = refusalMessageKeys(refusal);
        this.refused.set(refusedValues(refusal, sent));
        this.errorMessage.set(
          keys.length
            ? keys.map(key => this.i18n.t(key)).join(' ')
            : this.i18n.t(challengeMutationErrorKey(err, 'challengeForm.errors.update')),
        );
        if (refusal?.fields.length) {
          this.focusFirstInvalidField();
          return;
        }
        afterNextRender(
          () => {
            this.host.nativeElement
              .querySelector<HTMLElement>('.edit-challenge-form > generic-callout[role="alert"]')
              ?.focus();
          },
          { injector: this.injector },
        );
      },
    });
  }

  /** Moves focus to the first marked field. */
  private focusFirstInvalidField(): void {
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Keeps retries as a non-negative integer. */
  onRetriesInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const clean = target.value.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.retries.set('');
      return;
    }
    target.value = String(parseInt(clean, 10));
    this.retries.set(target.value);
  }

  /** Keeps the threshold as an integer inside the loaded score scale. */
  onApprovalThresholdInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const clean = target.value.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.approvalThreshold.set('');
      return;
    }
    const maximum = this.maximumThreshold();
    target.value = String(Math.min(parseInt(clean, 10), maximum));
    this.approvalThreshold.set(target.value);
  }
}
