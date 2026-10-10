import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericTitle,
  GenericCallout,
  GenericInput,
  GenericDrawer,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeSettings, CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { Challenge, ChallengeType, CreateChallengeRequest } from '../../types/challenge-response';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';
import { challengeErrorMessage } from '../../data-access/challenge-error-message';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/**
 * Modal form component for creating a new challenge.
 * Sends creation request to the engine-challenge service via ChallengesService.
 */
@Component({
  selector: 'app-challenge-create-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    ChallengeSettingsFormComponent,
    GenericDrawer,
    GenericInput,
    GenericTextarea,
    GenericSelect,
    GenericSwitch,
    GenericButton,
    GenericTitle,
    TPipe,
    GenericCallout,
  ],
  templateUrl: './challenge-create-modal.component.html',
  styleUrl: './challenge-create-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCreateModalComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly challengesService = inject(ChallengesService);
  private readonly settingsForm = viewChild(ChallengeSettingsFormComponent);

  /** Two-way signal model controlling modal visibility */
  readonly open = model(false);

  /** Emitted upon successful challenge creation */
  readonly created = output<Challenge>();

  /** Emitted when modal creation is cancelled */
  readonly cancelled = output<void>();

  /** Form field signals */
  readonly title = signal('');
  readonly description = signal('');
  readonly type = signal<ChallengeType>('PRACTICAL');
  readonly difficulty = signal<'BASIC' | 'MEDIUM' | 'ADVANCED'>('MEDIUM');
  readonly mandatory = signal(true);
  readonly retries = signal('2');
  readonly approvalThreshold = signal('70');
  /** Engine due date (HU33), as the local value a datetime-local input handles. */
  readonly deadline = signal('');

  /** Configurable behavior of the new challenge (G09-HU37). */
  readonly settings = signal<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });

  /** Submission state signals */
  readonly submitting = signal(false);
  readonly hasSubmitted = signal(false);
  readonly errorMessage = signal('');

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
    return '';
  });

  /** Validation: Description (optional, max 100 chars) */
  readonly descriptionError = computed(() => {
    this.i18n.lang();
    if (this.description().trim().length > 100) {
      return this.i18n.t('challengeForm.validation.descriptionTooLong');
    }
    return '';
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
    return '';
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
    return '';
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
    return '';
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
    return '';
  });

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

  /** Checks overall form validity */
  readonly isFormValid = computed(() => {
    const t = this.title().trim();
    if (!t || t.length > 100) {
      return false;
    }
    if (this.description().trim().length > 100) {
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
    if (this.settingsForm()?.hasErrors()) {
      return false;
    }
    return true;
  });

  /**
   * Submits the creation form to the backend service.
   */
  onSubmit(): void {
    this.hasSubmitted.set(true);
    this.errorMessage.set('');

    if (!this.isFormValid()) {
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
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
      dueDate: this.deadline() || null,
      settings: this.settings(),
    };

    this.submitting.set(true);
    this.challengesService.createChallenge(payload).subscribe({
      next: createdChallenge => {
        this.submitting.set(false);
        this.open.set(false);
        this.created.emit(createdChallenge);
        this.resetForm();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.errorMessage.set(
          challengeErrorMessage(err, this.i18n.t('challengeForm.errors.create')),
        );
      },
    });
  }

  /**
   * Closes the modal and cancels the operation.
   */
  onCancel(): void {
    if (this.submitting()) {
      return;
    }
    this.open.set(false);
    this.cancelled.emit();
    this.resetForm();
  }

  /**
   * Resets form values and errors to their initial states.
   */
  private resetForm(): void {
    this.hasSubmitted.set(false);
    this.errorMessage.set('');
    this.title.set('');
    this.description.set('');
    this.type.set('PRACTICAL');
    this.difficulty.set('MEDIUM');
    this.mandatory.set(true);
    this.retries.set('2');
    this.approvalThreshold.set('70');
    this.deadline.set('');
    this.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS });
  }
}
