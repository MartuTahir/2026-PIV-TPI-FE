import { revealAdvancedSettings, toggleAllSections } from '../../utils/advanced-settings.util';
import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericTextarea,
  GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { ChallengesService } from '../../data-access/challenges.service';
import { LeaveConfirmable } from '../../data-access/unsaved-changes.guard';
import { FieldHelpComponent } from '../../ui/field-help/field-help.component';
import {
  ChallengeSettings,
  CHALLENGE_SETTINGS_DEFAULTS,
  allowsSingleAttempt,
  changedSettings,
  withoutRetryOptions,
} from '../../types/challenge-settings';
import { ChallengeType, CreateChallengeRequest } from '../../types/challenge-response';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';
import { challengeErrorMessage } from '../../data-access/challenge-error-message';
import {
  ChallengeFormField,
  RefusedValues,
  challengeRefusal,
  refusalMessageKeys,
  refusedValues,
} from '../../data-access/challenge-refusal';
import {
  CHALLENGE_DESCRIPTION_MAX,
  dueDateProblem,
  opensAtProblem,
  settingsContext,
} from '../../utils/challenge-authoring.util';

/** Routed creation form with optional settings kept separate from the basic definition. */
@Component({
  selector: 'app-challenge-create-page',
  standalone: true,
  imports: [
    GenericBreadcrumb,
    GenericTitle,
    ChallengeSettingsFormComponent,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericButton,
    TPipe,
    GenericCallout,
    GenericCheckbox,
    GenericModal,
    OverlayFocusDirective,
    FieldHelpComponent,
  ],
  templateUrl: './challenge-create-page.component.html',
  styleUrl: './challenge-create-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCreatePageComponent implements LeaveConfirmable {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly challengesService = inject(ChallengesService);
  private readonly authoringParameters = inject(AuthoringParametersService);
  private readonly settingsForm = viewChild(ChallengeSettingsFormComponent);

  readonly isAdvancedMode = signal(false);
  /** What the advanced settings need to know of the basic fields right now. */
  readonly settingsContext = computed(() =>
    settingsContext(this.retries(), this.approvalThreshold(), this.mandatory()),
  );
  /** How many advanced values differ from the standard ones, for the note above the groups. */
  readonly customizedCount = computed(() => changedSettings(this.settings()).length);
  /** Whether every advanced settings group is open, for the expand/collapse control. */
  readonly allSectionsOpen = computed(() => this.settingsForm()?.allOpen() ?? false);
  readonly breadcrumbs = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'catalog', label: this.i18n.t('challengeLibrary.catalog') },
      { id: 'create', label: this.i18n.t('challengeForm.createTitle') },
    ];
  });
  readonly showResetModal = signal(false);
  /** Navigation held while the leave confirmation is open; confirming resumes it. */
  readonly pendingNavigation = signal<{ url: string } | { cancel: true } | null>(null);
  /** Lets one navigation through the leave guard, whatever its outcome. */
  private leaveConfirmed = false;

  /** Form field signals */
  readonly title = signal('');
  readonly descriptionMax = CHALLENGE_DESCRIPTION_MAX;
  readonly description = signal('');
  readonly type = signal<ChallengeType>('PRACTICAL');
  readonly difficulty = signal<'BASIC' | 'MEDIUM' | 'ADVANCED'>('MEDIUM');
  readonly mandatory = signal(true);
  readonly retries = signal('2');
  readonly approvalThreshold = signal('70');
  /** Required engine due date (HU33), split into the `date` and `time` inputs. */
  readonly deadlineDate = signal('');
  readonly deadlineTime = signal('');
  /** Local `YYYY-MM-DDTHH:mm`; a date without time closes at the end of that day. */
  readonly deadline = computed(() =>
    this.deadlineDate() ? `${this.deadlineDate()}T${this.deadlineTime() || '23:59'}` : '',
  );
  /** Optional opening date, split into the `date` and `time` inputs like the deadline. */
  readonly opensDate = signal('');
  readonly opensTime = signal('');
  /** Local `YYYY-MM-DDTHH:mm`; a date without time opens at the start of that day. */
  readonly opensAt = computed(() =>
    this.opensDate() ? `${this.opensDate()}T${this.opensTime() || '00:00'}` : '',
  );
  /** The opening has to come before the deadline; a past one just means "when published". */
  readonly opensAtError = computed(() => {
    this.i18n.lang();
    const problem = opensAtProblem(this.opensAt(), this.deadline());
    return problem ? this.i18n.t('challengeForm.validation.' + problem) : '';
  });

  /** Configurable behavior of the new challenge (G09-HU37). */
  readonly settings = signal<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });

  /** Submission state signals */
  readonly submitting = signal(false);
  readonly hasSubmitted = signal(false);
  readonly errorMessage = signal('');
  /** Values the engine refused on the last submit; each field shows it until it changes. */
  readonly refused = signal<RefusedValues>({});

  /** Score scale of the form: the threshold has to stay inside it. */
  readonly maximumThreshold = computed(() => this.settings().maxScore);

  /** Type select options */
  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['PRACTICAL', 'THEORETICAL'].map(value => ({
      value,
      label: this.i18n.t('teacherCatalog.types.' + value),
    }));
  });

  /** Difficulty select options matching backend enum (BASIC, MEDIUM, ADVANCED) */
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['BASIC', 'MEDIUM', 'ADVANCED'].map(value => ({
      value,
      label: this.i18n.t('teacherCatalog.difficulties.' + value),
    }));
  });

  /** Validation: Title */
  readonly titleError = computed(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.title().trim();
    if (!val) {
      return this.i18n.t('challengeForm.validation.titleRequired');
    }
    if (val.length > 100) {
      return this.i18n.t('challengeForm.validation.titleTooLong');
    }
    return this.refusal('title', this.title());
  });

  /** Validation: Description (optional, max 500 chars) */
  readonly descriptionError = computed(() => {
    this.i18n.lang();
    if (this.description().trim().length > CHALLENGE_DESCRIPTION_MAX) {
      return this.i18n.t('challengeForm.validation.descriptionTooLong');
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

  /**
   * Validation: due date (G09-HU33). The engine refuses a creation without one or with one that
   * already passed; a missing date is reported once the user tried to create.
   */
  readonly deadlineError = computed(() => {
    this.i18n.lang();
    const problem = dueDateProblem(this.deadline(), null);
    if (!problem) {
      return this.refusal('dueDate', this.deadline());
    }
    if (problem === 'deadlineRequired' && !this.hasSubmitted()) {
      return '';
    }
    return this.i18n.t('challengeForm.validation.' + problem);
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
  private sentValues(): Record<ChallengeFormField, string> {
    return {
      title: this.title(),
      description: this.description(),
      type: this.type(),
      difficulty: this.difficulty(),
      retries: this.retries(),
      approvalThreshold: this.approvalThreshold(),
      dueDate: this.deadline(),
    };
  }

  /** Keeps retries as a non-negative integer. */
  onRetriesInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const cleanDigits = target.value.replace(/[^0-9]/g, '');
    if (cleanDigits === '') {
      target.value = '';
      this.retries.set('');
      return;
    }
    const strVal = String(parseInt(cleanDigits, 10));
    target.value = strVal;
    this.retries.set(strVal);
  }

  /** Keeps the threshold as an integer inside the default score scale. */
  onApprovalThresholdInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const cleanDigits = target.value.replace(/[^0-9]/g, '');
    if (cleanDigits === '') {
      target.value = '';
      this.approvalThreshold.set('');
      return;
    }
    const maximum = this.maximumThreshold();
    const num = Math.min(parseInt(cleanDigits, 10), maximum);
    const strVal = String(num);
    target.value = strVal;
    this.approvalThreshold.set(strVal);
  }

  /** Whether the basic information panel holds values the engine accepts. */
  readonly basicFieldsValid = computed(() => {
    const t = this.title().trim();
    if (!t || t.length > 100) {
      return false;
    }
    if (this.description().trim().length > CHALLENGE_DESCRIPTION_MAX) {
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
    return (
      !dueDateProblem(this.deadline(), null) && !opensAtProblem(this.opensAt(), this.deadline())
    );
  });

  /** The advanced settings count only while that mode is on. */
  readonly settingsInvalid = computed(
    () => this.isAdvancedMode() && !!this.settingsForm()?.hasErrors(),
  );

  /** Checks overall form validity */
  readonly isFormValid = computed(() => this.basicFieldsValid() && !this.settingsInvalid());

  /** Hint shown while the form is invalid and nothing is submitting; Crear stays enabled so pressing it reveals the errors. */
  readonly showCreateBlocked = computed(() => !this.submitting() && !this.isFormValid());

  /** Points the blocked notice at the advanced settings when only they hold the problem. */
  readonly createBlockedKey = computed(() =>
    this.basicFieldsValid() ? 'challengeForm.createBlockedSettings' : 'challengeForm.createBlocked',
  );

  /**
   * Whether the form holds anything worth keeping: any basic field off its
   * initial value, or any advanced setting off the standard one. Untouched
   * defaults stay clean so a pristine form never asks before leaving.
   */
  readonly hasUnsavedChanges = computed(
    () =>
      this.title().trim() !== '' ||
      this.description().trim() !== '' ||
      this.type() !== 'PRACTICAL' ||
      this.difficulty() !== 'MEDIUM' ||
      !this.mandatory() ||
      this.retries().trim() !== '2' ||
      this.approvalThreshold().trim() !== '70' ||
      this.deadlineDate() !== '' ||
      this.deadlineTime() !== '' ||
      this.opensDate() !== '' ||
      this.opensTime() !== '' ||
      this.customizedCount() > 0,
  );

  constructor() {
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

  /**
   * Toggles advanced configuration mode.
   * If custom changes exist and user turns it off, asks for confirmation.
   */
  toggleAdvancedMode(checked: boolean): void {
    if (this.submitting()) {
      return;
    }
    if (checked) {
      this.isAdvancedMode.set(true);
      revealAdvancedSettings(this.host.nativeElement, this.injector);
    } else {
      if (this.hasCustomSettings()) {
        this.showResetModal.set(true);
      } else {
        this.isAdvancedMode.set(false);
      }
    }
  }

  /** Opens every advanced group, or closes them all when they already are open. */
  toggleAllSections(): void {
    toggleAllSections(this.settingsForm());
  }

  /**
   * Confirms discarding custom settings and resets to engine defaults.
   */
  confirmResetToStandard(): void {
    this.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS });
    this.isAdvancedMode.set(false);
    this.showResetModal.set(false);
  }

  /**
   * Cancels the reset modal and preserves advanced mode.
   */
  cancelResetModal(): void {
    this.showResetModal.set(false);
  }

  /**
   * Checks whether settings have differed from engine defaults.
   */
  hasCustomSettings(): boolean {
    return this.customizedCount() > 0;
  }

  /** Standard settings unless advanced mode is on; with one attempt, no retry-only options. */
  private settingsToSend(): ChallengeSettings {
    if (!this.isAdvancedMode()) {
      return { ...CHALLENGE_SETTINGS_DEFAULTS };
    }
    const settings = this.settings();
    return allowsSingleAttempt(this.settingsContext()) ? withoutRetryOptions(settings) : settings;
  }

  /**
   * Submits the creation form to the backend service.
   */
  onSubmit(): void {
    if (this.submitting()) return;
    this.hasSubmitted.set(true);
    this.errorMessage.set('');
    this.refused.set({});

    if (!this.isFormValid()) {
      this.focusFirstInvalidField();
      return;
    }

    const payload: CreateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      type: this.type(),
      difficulty: this.difficulty(),
      mandatory: this.mandatory(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      dueDate: this.deadline(),
      opensAt: this.opensAt() || null,
      settings: this.settingsToSend(),
    };

    const sent = this.sentValues();
    this.submitting.set(true);
    // The callout below the tabs shows every failure, so the global toast would only repeat it.
    const options = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
    this.challengesService.createChallenge(payload, options).subscribe({
      next: createdChallenge => {
        this.submitting.set(false);
        const authoringPath = createdChallenge.type === 'PRACTICAL' ? 'practical' : 'theoretical';
        // The draft just became a challenge: let this one navigation through the guard.
        this.leaveConfirmed = true;
        const screen = createdChallenge.type === 'PRACTICAL' ? 'setup' : 'authoring';
        void this.router
          .navigate(['/challenges', authoringPath, screen, createdChallenge.id])
          .finally(() => {
            this.leaveConfirmed = false;
          });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const refusal = challengeRefusal(err);
        const keys = refusalMessageKeys(refusal);
        this.refused.set(refusedValues(refusal, sent));
        this.errorMessage.set(
          keys.length
            ? keys.map(key => this.i18n.t(key)).join(' ')
            : challengeErrorMessage(err, this.i18n.t('challengeForm.errors.create')),
        );
        if (refusal?.fields.length) {
          this.focusFirstInvalidField();
        }
      },
    });
  }

  /**
   * Moves focus to the first marked field. The basic fields come first; when only the advanced
   * settings are wrong, their groups are opened first so none hides its invalid field.
   */
  private focusFirstInvalidField(): void {
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const basic = host.querySelector<HTMLElement>(
          '[data-form-view="basic"] [aria-invalid="true"]',
        );
        if (basic) {
          basic.focus();
          return;
        }
        const group = this.isAdvancedMode() ? this.settingsForm()?.revealErrors() : null;
        afterNextRender(
          () => {
            const scope = group ? '[data-settings-section="' + group + '"] ' : '';
            host.querySelector<HTMLElement>(scope + '[aria-invalid="true"]')?.focus();
          },
          { injector: this.injector },
        );
      },
      { injector: this.injector },
    );
  }

  /**
   * Cancels creation and returns to the catalog.
   */
  onCancel(): void {
    if (this.submitting()) {
      return;
    }
    this.resetForm();
    void this.router.navigate(['/challenges']);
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
    // Never stack the two confirmations: closing keeps every value and mode.
    this.cancelResetModal();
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
      // Never stack the two confirmations: closing keeps every value and mode.
      this.cancelResetModal();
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
    const navigation = isCancel
      ? this.router.navigate(['/challenges'])
      : this.router.navigateByUrl(pending.url);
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
    this.hasSubmitted.set(false);
    this.isAdvancedMode.set(false);
    this.showResetModal.set(false);
    this.errorMessage.set('');
    this.refused.set({});
    this.title.set('');
    this.description.set('');
    this.type.set('PRACTICAL');
    this.difficulty.set('MEDIUM');
    this.mandatory.set(true);
    this.retries.set('2');
    this.approvalThreshold.set('70');
    this.deadlineDate.set('');
    this.deadlineTime.set('');
    this.opensDate.set('');
    this.opensTime.set('');
    this.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS });
  }
}
