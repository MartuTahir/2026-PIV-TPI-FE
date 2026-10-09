import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeSettings, CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { Challenge, ChallengeType, CreateChallengeRequest } from '../../types/challenge-response';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';

/**
 * Modal form component for creating a new challenge.
 * Sends creation request to the engine-challenge service via ChallengesService.
 */
@Component({
  selector: 'app-challenge-create-modal',
  standalone: true,
  imports: [
    ChallengeSettingsFormComponent,
    GenericModal,
    GenericInput,
    GenericTextarea,
    GenericSelect,
    GenericSwitch,
    GenericButton,
    GenericCallout,
  ],
  templateUrl: './challenge-create-modal.component.html',
  styleUrl: './challenge-create-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCreateModalComponent {
  private readonly challengesService = inject(ChallengesService);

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
  readonly typeOptions: GenericSelectOption[] = [
    { value: 'PRACTICAL', label: 'Práctico' },
    { value: 'THEORETICAL', label: 'Teórico' },
  ];

  /** Difficulty select options matching backend enum (BASIC, MEDIUM, ADVANCED) */
  readonly difficultyOptions: GenericSelectOption[] = [
    { value: 'BASIC', label: 'Básico' },
    { value: 'MEDIUM', label: 'Intermedio' },
    { value: 'ADVANCED', label: 'Avanzado' },
  ];

  /** Validation: Title */
  readonly titleError = computed(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.title().trim();
    if (!val) {
      return 'El título es requerido y no puede estar vacío.';
    }
    if (val.length > 100) {
      return 'El título no puede superar los 100 caracteres.';
    }
    return '';
  });

  /** Validation: Description (optional, max 100 chars) */
  readonly descriptionError = computed(() => {
    if (this.description().trim().length > 100) {
      return 'La descripción no puede superar los 100 caracteres.';
    }
    return '';
  });

  /** Validation: Type */
  readonly typeError = computed(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.type();
    if (val !== 'PRACTICAL' && val !== 'THEORETICAL') {
      return 'El tipo debe ser THEORETICAL o PRACTICAL.';
    }
    return '';
  });

  /** Validation: Difficulty */
  readonly difficultyError = computed(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.difficulty();
    if (!['BASIC', 'MEDIUM', 'ADVANCED'].includes(val)) {
      return 'La dificultad debe ser BASIC, MEDIUM o ADVANCED.';
    }
    return '';
  });

  /** Validation: Retries (non-negative integer; the engine caps them with PAR-13) */
  readonly retriesError = computed(() => {
    const raw = this.retries().trim();
    if (raw === '') {
      return this.hasSubmitted() ? 'Los reintentos son obligatorios.' : '';
    }
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0) {
      return 'Los reintentos deben ser un número entero mayor o igual a 0.';
    }
    return '';
  });

  /** Validation: Approval Threshold (inside the score scale) */
  readonly approvalThresholdError = computed(() => {
    const raw = this.approvalThreshold().trim();
    if (raw === '') {
      return this.hasSubmitted() ? 'El puntaje de aprobación es obligatorio.' : '';
    }
    const maximum = this.maximumThreshold();
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0 || num > maximum) {
      return `El puntaje de aprobación debe ser un número entero entre 0 y ${maximum}.`;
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
    return true;
  });

  /**
   * Submits the creation form to the backend service.
   */
  onSubmit(): void {
    this.hasSubmitted.set(true);
    this.errorMessage.set('');

    if (!this.isFormValid()) {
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
        let detail = 'Ocurrió un error al intentar crear el desafío en el servidor.';
        if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
          const body = err.error as Record<string, unknown>;
          if (typeof body['detail'] === 'string') {
            detail = body['detail'];
          } else if (typeof body['message'] === 'string') {
            detail = body['message'];
          }
        }
        this.errorMessage.set(detail);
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
