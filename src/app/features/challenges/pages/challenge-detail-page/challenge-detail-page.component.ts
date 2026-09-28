import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericSpinner,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { MOCK_CHALLENGES } from '../../data-access/challenges.mock';
import { ChallengeDifficulty, UpdateChallengeRequest } from '../../types/challenge-response';

/**
 * Challenge detail and edition page.
 * Loads the current challenge definition and sends PUT /api/engine-challenge/challenges/{id} with baseVersion.
 */
@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericSwitch,
    GenericTextarea,
  ],
  templateUrl: './challenge-detail-page.component.html',
  styleUrls: ['./challenge-detail-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);

  /** Route input parameter binding */
  readonly challengeId = input<string>();

  /** Background resources */
  readonly itemsResource = this.service.items;
  readonly versionsResource = this.service.getChallengeVersionsResource(() => this.challengeId());

  /** Form field signals */
  readonly title = signal<string>('');
  readonly description = signal<string>('');
  readonly difficulty = signal<ChallengeDifficulty>('MEDIUM');
  readonly mandatory = signal<boolean>(true);
  readonly retries = signal<string>('2');
  readonly approvalThreshold = signal<string>('70');
  readonly baseVersion = signal<number>(1);

  /** Form status and UX signals */
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly isFormInitialized = signal<boolean>(false);
  readonly hasSubmitted = signal<boolean>(false);

  /** Difficulty dropdown options */
  readonly difficultyOptions: { label: string; value: ChallengeDifficulty }[] = [
    { label: 'Básico', value: 'BASIC' },
    { label: 'Intermedio', value: 'MEDIUM' },
    { label: 'Avanzado', value: 'ADVANCED' },
  ];

  /** Resolves the initial challenge data from available resources */
  readonly resolvedChallenge = computed<
    | {
        title: string;
        description: string;
        difficulty: ChallengeDifficulty;
        mandatory: boolean;
        retries: number;
        approvalThreshold: number;
        currentVersion: number;
      }
    | undefined
  >(() => {
    const latestVersion = this.versionsResource.value()?.[0];
    if (latestVersion) {
      return {
        title: latestVersion.title,
        description: latestVersion.description ?? '',
        difficulty: latestVersion.difficulty,
        mandatory: latestVersion.mandatory,
        retries: latestVersion.retries,
        approvalThreshold: latestVersion.approvalThreshold,
        currentVersion: latestVersion.versionNumber,
      };
    }

    const id = this.challengeId();
    if (id) {
      const fromList = this.itemsResource.value()?.content?.find(c => c.id === id);
      if (fromList) {
        return {
          title: fromList.title,
          description: fromList.description ?? '',
          difficulty: fromList.difficulty,
          mandatory: fromList.mandatory,
          retries: fromList.retries,
          approvalThreshold: fromList.approvalThreshold,
          currentVersion: fromList.currentVersion,
        };
      }

      const fromMock = MOCK_CHALLENGES.find(c => c.id === id);
      if (fromMock) {
        return {
          title: fromMock.title,
          description: fromMock.description ?? '',
          difficulty: fromMock.difficulty,
          mandatory: fromMock.mandatory,
          retries: fromMock.retries,
          approvalThreshold: fromMock.approvalThreshold,
          currentVersion: fromMock.currentVersion,
        };
      }
    }

    return undefined;
  });

  /** Title of the challenge as saved in the backend (does not mutate while editing in the form) */
  readonly savedChallengeTitle = signal<string>('');

  /** Display title for the header */
  readonly challengeTitle = computed<string>(() => {
    if (this.savedChallengeTitle()) {
      return this.savedChallengeTitle();
    }
    return this.resolvedChallenge()?.title ?? '';
  });

  /** Validation computed errors */
  readonly titleError = computed<string>(() => {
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

  readonly descriptionError = computed<string>(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.description().trim();
    if (val.length > 100) {
      return 'La descripción no puede superar los 100 caracteres.';
    }
    return '';
  });

  readonly retriesError = computed<string>(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.retries().trim();
    if (val === '') {
      return 'La cantidad de reintentos es requerida.';
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0 || num > 3) {
      return 'Los reintentos deben ser un número entero entre 0 y 3 inclusive.';
    }
    return '';
  });

  readonly approvalThresholdError = computed<string>(() => {
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.approvalThreshold().trim();
    if (val === '') {
      return 'El puntaje de aprobación es requerido.';
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0 || num > 100) {
      return 'El puntaje debe ser un número entero entre 0 y 100 inclusive.';
    }
    return '';
  });

  private readonly loadedChallengeId = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.challengeId();
      const challenge = this.resolvedChallenge();
      if (challenge && this.loadedChallengeId() !== id) {
        this.title.set(challenge.title);
        this.savedChallengeTitle.set(challenge.title);
        this.description.set(challenge.description);
        this.difficulty.set(challenge.difficulty);
        this.mandatory.set(challenge.mandatory);
        this.retries.set(String(challenge.retries));
        this.approvalThreshold.set(String(challenge.approvalThreshold));
        this.baseVersion.set(challenge.currentVersion || 1);
        this.loadedChallengeId.set(id ?? null);
        this.isFormInitialized.set(true);
      }
    });
  }

  /**
   * Navigates back to the challenges catalog.
   */
  goBack(): void {
    void this.router.navigate(['/challenges']);
  }

  /**
   * Submits the updated challenge definition.
   */
  onSubmit(): void {
    this.hasSubmitted.set(true);

    if (
      this.titleError() ||
      this.descriptionError() ||
      this.retriesError() ||
      this.approvalThresholdError()
    ) {
      return;
    }

    const id = this.challengeId();
    if (!id) {
      this.errorMessage.set('Identificador de desafío no válido.');
      return;
    }

    const payload: UpdateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      difficulty: this.difficulty(),
      mandatory: this.mandatory(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      baseVersion: this.baseVersion(),
    };

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.service.updateChallenge(id, payload).subscribe({
      next: updated => {
        this.isSubmitting.set(false);
        this.successMessage.set('Los cambios se guardaron exitosamente.');
        this.baseVersion.set(updated.currentVersion);
        this.title.set(updated.title);
        this.savedChallengeTitle.set(updated.title);
        this.description.set(updated.description ?? '');
        this.difficulty.set(updated.difficulty);
        this.mandatory.set(updated.mandatory);
        this.retries.set(String(updated.retries));
        this.approvalThreshold.set(String(updated.approvalThreshold));
        this.hasSubmitted.set(false);
        this.versionsResource.reload();
        this.itemsResource.reload();
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        let detail = 'Ocurrió un error al intentar actualizar el desafío.';
        if (err && typeof err === 'object' && 'error' in err) {
          const httpError = err as { error?: unknown; status?: number };
          if (httpError.status === 409) {
            detail =
              'Conflicto de edición: la versión base no coincide con la versión vigente en el servidor. Por favor recargá la página.';
          } else if (httpError.error && typeof httpError.error === 'object') {
            const body = httpError.error as Record<string, unknown>;
            if (typeof body['detail'] === 'string') {
              detail = body['detail'];
            } else if (typeof body['message'] === 'string') {
              detail = body['message'];
            }
          }
        }
        this.errorMessage.set(detail);
      },
    });
  }

  onRetriesKeydown(event: KeyboardEvent): void {
    if (
      event.key === 'Backspace' ||
      event.key === 'Delete' ||
      event.key === 'Tab' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      (event.ctrlKey && (event.key === 'a' || event.key === 'c' || event.key === 'v'))
    ) {
      return;
    }
    if (!/^[0-3]$/.test(event.key)) {
      event.preventDefault();
      return;
    }
    const target = event.target as HTMLInputElement | null;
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
    const clean = raw.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.retries.set('');
      return;
    }
    let num = parseInt(clean, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 3) {
      num = 3;
    }
    target.value = String(num);
    this.retries.set(String(num));
  }

  onRetriesPaste(event: ClipboardEvent): void {
    const paste = event.clipboardData?.getData('text') ?? '';
    const clean = paste.replace(/[^0-9]/g, '');
    if (!clean) {
      event.preventDefault();
      return;
    }
    let num = parseInt(clean, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 3) {
      num = 3;
    }
    event.preventDefault();
    this.retries.set(String(num));
  }

  onApprovalThresholdKeydown(event: KeyboardEvent): void {
    if (
      event.key === 'Backspace' ||
      event.key === 'Delete' ||
      event.key === 'Tab' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      (event.ctrlKey && (event.key === 'a' || event.key === 'c' || event.key === 'v'))
    ) {
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      return;
    }
    const target = event.target as HTMLInputElement | null;
    if (target) {
      let start = 0;
      let end = 0;
      try {
        start = target.selectionStart ?? 0;
        end = target.selectionEnd ?? 0;
      } catch {
        // Fallback
      }
      const val = target.value;
      const nextVal = val.slice(0, start) + event.key + val.slice(end);
      const num = parseInt(nextVal, 10);
      if (!isNaN(num) && num > 100) {
        event.preventDefault();
      }
    }
  }

  onApprovalThresholdInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const raw = target.value.trim();
    if (raw.startsWith('-')) {
      target.value = '0';
      this.approvalThreshold.set('0');
      return;
    }
    const clean = raw.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.approvalThreshold.set('');
      return;
    }
    let num = parseInt(clean, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 100) {
      num = 100;
    }
    target.value = String(num);
    this.approvalThreshold.set(String(num));
  }

  onApprovalThresholdPaste(event: ClipboardEvent): void {
    const paste = event.clipboardData?.getData('text') ?? '';
    const clean = paste.replace(/[^0-9]/g, '');
    if (!clean) {
      event.preventDefault();
      return;
    }
    let num = parseInt(clean, 10);
    if (isNaN(num) || num < 0) {
      num = 0;
    } else if (num > 100) {
      num = 100;
    }
    event.preventDefault();
    this.approvalThreshold.set(String(num));
  }
}
