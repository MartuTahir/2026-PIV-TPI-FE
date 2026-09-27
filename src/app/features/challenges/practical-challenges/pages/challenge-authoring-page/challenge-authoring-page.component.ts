import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { PracticalChallengeCreateRequest } from '../../data-access/challenge-authoring.models';
import { ChallengeAuthoringService } from '../../data-access/challenge-authoring.service';
import {
  describeWriteHttpError,
  describeWriteHttpResponseError,
} from '../../data-access/write-http-error';
import {
  ChallengeType,
  DIFFICULTY_LABELS,
  Difficulty,
  PRACTICAL_MODALITY_LABELS,
  PROGRAMMING_LANGUAGE_LABELS,
  ProgrammingLanguage,
} from '../../data-access/practical-challenges.models';

/**
 * Container page for the professor authoring flow (G05): list the challenges
 * created by the caller and create a new one. After creating a challenge the
 * professor lands on its content page to load the statement and the template.
 */
@Component({
  selector: 'app-challenge-authoring-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
  ],
  template: `
    <section class="authoring">
      <header class="authoring__header">
        <h1>Mis desafíos prácticos</h1>
        <p>
          Creá un desafío y después cargá su contenido (starter y casos de prueba). El repositorio
          de contenido se crea solo.
        </p>
      </header>

      @if (challenges.isLoading()) {
        <generic-spinner label="Cargando tus desafíos..." />
      } @else if (challenges.error()) {
        <generic-callout tone="red" title="No se pudieron cargar tus desafíos">
          <p>Ocurrió un problema temporal. Volvé a intentarlo.</p>
          <generic-button variant="ghost" size="sm" (click)="challenges.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if ((challenges.value()?.length ?? 0) === 0) {
        <generic-empty-state
          title="Todavía no creaste desafíos"
          description="Creá el primero con el formulario de abajo."
        />
      } @else {
        <ul class="authoring__list">
          @for (challenge of challenges.value() ?? []; track challenge.id) {
            <li class="authoring__item">
              <div class="authoring__item-info">
                <strong>{{ challenge.title }}</strong>
                <span class="authoring__id">{{ challenge.id }}</span>
              </div>
              <a [routerLink]="['/challenges/practical/authoring', challenge.id]">
                <generic-button variant="ghost" size="sm">Editar contenido</generic-button>
              </a>
            </li>
          }
        </ul>
      }

      <section class="authoring__form">
        <h2>Nuevo desafío</h2>

        @if (createError(); as message) {
          <generic-callout tone="red" title="No se pudo crear">
            <p>{{ message }}</p>
          </generic-callout>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="field">
            <label for="title">Título</label>
            <input id="title" formControlName="title" />
          </div>

          <div class="field">
            <label for="statement">Consigna</label>
            <textarea id="statement" rows="4" formControlName="statement"></textarea>
          </div>

          <div class="field">
            <label for="difficulty">Dificultad</label>
            <select id="difficulty" formControlName="difficulty">
              @for (value of difficultyValues; track value) {
                <option [value]="value">{{ difficultyLabels[value] }}</option>
              }
            </select>
          </div>

          <div class="field">
            <label for="type">Modalidad</label>
            <select id="type" formControlName="type">
              @for (value of modalityValues; track value) {
                <option [value]="value">{{ modalityLabels[value] }}</option>
              }
            </select>
          </div>

          <div class="field">
            <label for="language">Lenguaje</label>
            <select id="language" formControlName="language">
              @for (value of languageValues; track value) {
                <option [value]="value">{{ languageLabels[value] }}</option>
              }
            </select>
          </div>

          <div class="field">
            <label for="courseId">Curso (courseId)</label>
            <input id="courseId" formControlName="courseId" />
          </div>

          <generic-button
            variant="gold"
            size="sm"
            type="submit"
            [disabled]="form.invalid || creating()"
          >
            {{ creating() ? 'Creando...' : 'Crear desafío' }}
          </generic-button>
        </form>
      </section>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .authoring {
        display: grid;
        gap: 1.5rem;
      }

      .authoring__list {
        display: grid;
        gap: 0.5rem;
        padding: 0;
        list-style: none;
      }

      .authoring__item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
      }

      .authoring__item-info {
        display: grid;
      }

      .authoring__id {
        color: var(--tpi-text-secondary, #6b7280);
        font-size: 0.75rem;
      }

      .authoring__form {
        display: grid;
        gap: 0.75rem;
        max-width: 32rem;
      }

      .field {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      label {
        font-weight: 500;
        font-size: 0.875rem;
      }

      input,
      select,
      textarea {
        padding: 0.5rem;
        border: 1px solid var(--tpi-border, #ccc);
        border-radius: 4px;
        font: inherit;
      }

      a {
        text-decoration: none;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeAuthoringPageComponent {
  private readonly service = inject(ChallengeAuthoringService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  /**
   * Challenge identifier carried by the opening redirect, when the professor
   * arrives here from Motor (Tema 03) instead of creating a challenge from
   * scratch. When present, it is used as-is instead of generating a new one.
   */
  readonly challengeId = input<string>();

  /**
   * Challenges of the calling professor.
   */
  readonly challenges = this.service.challenges;

  /**
   * Difficulty enum, exposed for the template.
   */
  readonly difficultyValues = Object.values(Difficulty);

  /**
   * Modality enum, exposed for the template.
   */
  readonly modalityValues = Object.values(ChallengeType);

  /**
   * Programming language enum, exposed for the template.
   */
  readonly languageValues = Object.values(ProgrammingLanguage);

  /**
   * End-user labels for the difficulty options.
   */
  readonly difficultyLabels = DIFFICULTY_LABELS;

  /**
   * End-user labels for the modality options.
   */
  readonly modalityLabels = PRACTICAL_MODALITY_LABELS;

  /**
   * End-user labels for the language options.
   */
  readonly languageLabels = PROGRAMMING_LANGUAGE_LABELS;

  /**
   * Whether a creation request is in flight.
   */
  readonly creating = signal(false);

  /**
   * Message of the last creation failure, or undefined once it succeeds.
   */
  readonly createError = signal<string | undefined>(undefined);

  /**
   * Creation form. The challenge id comes from the opening redirect
   * (`challengeId`) when present, or is generated on submit otherwise.
   */
  readonly form = this.fb.group({
    title: ['', [Validators.required]],
    statement: ['', [Validators.required]],
    difficulty: [Difficulty.Basic, [Validators.required]],
    type: [ChallengeType.AlgorithmsWithAutomaticTests, [Validators.required]],
    language: [ProgrammingLanguage.Java, [Validators.required]],
    courseId: ['', [Validators.required]],
  });

  /**
   * Creates a challenge and navigates to its content page on success.
   */
  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.creating.set(true);
    this.createError.set(undefined);

    const value = this.form.getRawValue();
    const request: PracticalChallengeCreateRequest = {
      challengeId: this.challengeId() ?? crypto.randomUUID(),
      title: value.title,
      statement: value.statement,
      difficulty: value.difficulty,
      type: value.type,
      language: value.language,
      courseId: value.courseId,
    };

    this.service.create(request).subscribe({
      next: created => {
        this.creating.set(false);
        this.form.reset();
        this.challenges.reload();
        void this.router.navigate(['/challenges/practical/authoring', created.id]);
      },
      error: (error: unknown) => {
        this.creating.set(false);
        this.createError.set(
          describeWriteHttpError(error, 'No se pudo crear el desafío') ??
            describeWriteHttpResponseError(error, 'crear el desafío') ??
            'No se pudo crear el desafío. Revisá tu conexión e intentá de nuevo.',
        );
      },
    });
  }
}
