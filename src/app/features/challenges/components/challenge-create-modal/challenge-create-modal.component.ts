import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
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
import { Challenge, ChallengeType, CreateChallengeRequest } from '../../types/challenge-response';

/**
 * Modal form component for creating a new challenge.
 * Sends creation request to the engine-challenge service via ChallengesService.
 */
@Component({
  selector: 'app-challenge-create-modal',
  standalone: true,
  imports: [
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
  private readonly router = inject(Router);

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

  /** Submission state signals */
  readonly submitting = signal(false);
  readonly hasSubmitted = signal(false);
  readonly errorMessage = signal('');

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

  /** Validation: Retries (0 to 3 inclusive) */
  readonly retriesError = computed(() => {
    const raw = this.retries().trim();
    if (raw === '') {
      return this.hasSubmitted() ? 'Los reintentos son obligatorios.' : '';
    }
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0 || num > 3) {
      return 'Los reintentos deben ser un número entero entre 0 y 3 inclusive.';
    }
    return '';
  });

  /** Validation: Approval Threshold (0 to 100 inclusive) */
  readonly approvalThresholdError = computed(() => {
    const raw = this.approvalThreshold().trim();
    if (raw === '') {
      return this.hasSubmitted() ? 'El porcentaje de aprobación es obligatorio.' : '';
    }
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num) || num < 0 || num > 100) {
      return 'El porcentaje de aprobación debe ser un número entero entre 0 y 100.';
    }
    return '';
  });

  /**
   * Restricts keyboard input for retries to strictly 0, 1, 2, or 3.
   */
  onRetriesKeydown(event: KeyboardEvent): void {
    const allowedControlKeys = [
      'Backspace',
      'Tab',
      'Delete',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
    ];

    if (allowedControlKeys.includes(event.key)) {
      return;
    }

    const target = event.target as HTMLInputElement | null;
    const currentVal = target ? Number(target.value) : Number(this.retries());

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextVal = Math.min(3, Math.max(0, (isNaN(currentVal) ? 0 : currentVal) + 1));
      if (target) {
        target.value = nextVal.toString();
      }
      this.retries.set(nextVal.toString());
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextVal = Math.max(0, Math.min(3, (isNaN(currentVal) ? 0 : currentVal) - 1));
      if (target) {
        target.value = nextVal.toString();
      }
      this.retries.set(nextVal.toString());
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      return;
    }

    if (!['0', '1', '2', '3'].includes(event.key)) {
      event.preventDefault();
      return;
    }

    if (target) {
      let start = 0;
      let end = 0;
      try {
        start = target.selectionStart ?? 0;
        end = target.selectionEnd ?? 0;
      } catch {
        // Fallback
      }
      const selectionLength = end - start;
      if (target.value.length >= 1 && selectionLength === 0) {
        event.preventDefault();
      }
    }
  }

  /**
   * Handles and clamps retries input to ensure it stays strictly within [0, 3].
   */
  onRetriesInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }

    const raw = target.value.trim();
    if (raw.startsWith('-')) {
      target.value = '0';
      this.retries.set('0');
      return;
    }

    const cleanDigits = raw.replace(/[^0-9]/g, '');
    if (cleanDigits === '') {
      target.value = '';
      this.retries.set('');
      return;
    }

    let num = parseInt(cleanDigits, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 3) {
      num = 3;
    }

    const strVal = num.toString();
    target.value = strVal;
    this.retries.set(strVal);
  }

  /**
   * Validates pasted data for retries, accepting only a single digit between 0 and 3.
   */
  onRetriesPaste(event: ClipboardEvent): void {
    const pasteData = event.clipboardData?.getData('text')?.trim() ?? '';
    if (!['0', '1', '2', '3'].includes(pasteData)) {
      event.preventDefault();
    }
  }

  /**
   * Restricts keyboard input for approval threshold to digits 0-9 and range [0, 100].
   */
  onApprovalThresholdKeydown(event: KeyboardEvent): void {
    const allowedControlKeys = [
      'Backspace',
      'Tab',
      'Delete',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
    ];

    if (allowedControlKeys.includes(event.key)) {
      return;
    }

    const target = event.target as HTMLInputElement | null;
    const currentVal = target ? Number(target.value) : Number(this.approvalThreshold());

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextVal = Math.min(100, Math.max(0, (isNaN(currentVal) ? 0 : currentVal) + 1));
      if (target) {
        target.value = nextVal.toString();
      }
      this.approvalThreshold.set(nextVal.toString());
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextVal = Math.max(0, Math.min(100, (isNaN(currentVal) ? 0 : currentVal) - 1));
      if (target) {
        target.value = nextVal.toString();
      }
      this.approvalThreshold.set(nextVal.toString());
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      return;
    }

    // Only allow digits 0-9
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      return;
    }

    // Predict next value and block if it exceeds 100
    if (target) {
      let start = 0;
      let end = 0;
      try {
        start = target.selectionStart ?? 0;
        end = target.selectionEnd ?? 0;
      } catch {
        // Fallback
      }
      const currentText = target.value;
      const nextText = currentText.slice(0, start) + event.key + currentText.slice(end);
      const nextNum = Number(nextText);
      if (!isNaN(nextNum) && (nextNum < 0 || nextNum > 100)) {
        event.preventDefault();
      }
    }
  }

  /**
   * Validates pasted data for approval threshold, accepting only integer between 0 and 100.
   */
  onApprovalThresholdPaste(event: ClipboardEvent): void {
    const pasteData = event.clipboardData?.getData('text')?.trim() ?? '';
    const num = Number(pasteData);
    if (pasteData === '' || isNaN(num) || !Number.isInteger(num) || num < 0 || num > 100) {
      event.preventDefault();
    }
  }

  /**
   * Handles and clamps approval threshold to ensure integer between 0 and 100.
   */
  onApprovalThresholdInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }

    const raw = target.value.trim();
    if (raw.startsWith('-') || raw === '') {
      const cleanDigits = raw.replace(/[^0-9]/g, '');
      if (cleanDigits === '') {
        target.value = '';
        this.approvalThreshold.set('');
        return;
      }
      target.value = '0';
      this.approvalThreshold.set('0');
      return;
    }

    const cleanDigits = raw.replace(/[^0-9]/g, '');
    let num = parseInt(cleanDigits, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 100) {
      num = 100;
    }

    const strVal = num.toString();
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
    if (this.retries().trim() === '' || isNaN(r) || !Number.isInteger(r) || r < 0 || r > 3) {
      return false;
    }
    const a = Number(this.approvalThreshold().trim());
    if (
      this.approvalThreshold().trim() === '' ||
      isNaN(a) ||
      !Number.isInteger(a) ||
      a < 0 ||
      a > 100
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
    };

    this.submitting.set(true);
    this.challengesService.createChallenge(payload).subscribe({
      next: createdChallenge => {
        this.submitting.set(false);
        this.open.set(false);
        this.created.emit(createdChallenge);
        this.resetForm();
        this.handOffPracticalAuthoring(createdChallenge);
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
   * Hands a newly created practical challenge over to the T05 authoring page,
   * reusing the id Motor generated so both services share it. Theoretical
   * challenges keep their own flow: only PRACTICAL is redirected, and the
   * `difficulty` Motor decided travels as a query parameter so the authoring
   * form locks the field.
   * @param createdChallenge the challenge returned by the engine service
   */
  private handOffPracticalAuthoring(createdChallenge: Challenge): void {
    if (createdChallenge.type !== 'PRACTICAL') {
      return;
    }
    void this.router.navigate(['/challenges/practical/authoring'], {
      queryParams: {
        challengeId: createdChallenge.id,
        difficulty: createdChallenge.difficulty,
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
  }
}
