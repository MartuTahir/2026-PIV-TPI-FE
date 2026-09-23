import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import {
  PracticalChallengesService,
  WorkspaceWriteError,
} from '../../data-access/practical-challenges.service';
import {
  httpStatus,
  isWellFormedIdentifier,
  resolveWorkspaceState,
} from '../../data-access/attempt-workspace.state';
import { ViewportService } from '../../data-access/viewport.service';
import {
  AttemptStatus,
  PROGRAMMING_LANGUAGE_MONACO_IDS,
  WorkspaceFileDto,
  isSupportedModality,
} from '../../data-access/practical-challenges.models';
import { AttemptContextPanelComponent } from '../../ui/attempt-context-panel/attempt-context-panel.component';
import { AttemptStatusBadgeComponent } from '../../ui/attempt-status-badge/attempt-status-badge.component';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';
import { ResolutionSpaceComponent } from '../../ui/resolution-space/resolution-space.component';

/**
 * Container page for HU04: opening a valid practical attempt.
 *
 * It validates the opening identifiers (`desafioId`, `alumnoId`, `intentoId`),
 * retrieves the attempt context (created upstream by Tema 03), the challenge
 * resource and the editor files of the attempt Git workspace, and drives the
 * workspace states. The integrated IDE is mounted inside the resolution space.
 */
@Component({
  selector: 'app-attempt-workspace-page',
  imports: [
    DatePipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    AttemptContextPanelComponent,
    AttemptStatusBadgeComponent,
    DesktopOnlyNoticeComponent,
    ResolutionSpaceComponent,
  ],
  template: `
    @switch (state()) {
      @case ('invalid-notice') {
        <generic-callout tone="red" title="Aviso de apertura inválido">
          <p>
            No pudimos abrir el intento porque falta información del aviso. Abrí el desafío práctico
            desde la plataforma para generar un aviso válido.
          </p>
        </generic-callout>
      }

      @case ('mobile') {
        <app-desktop-only-notice />
      }

      @case ('loading') {
        <generic-spinner label="Cargando el intento..." />
      }

      @case ('attempt-not-found') {
        <generic-empty-state
          title="No se pudo recuperar la resolución"
          description="El intento no existe o ya no está disponible."
        />
      }

      @case ('challenge-not-found') {
        <generic-empty-state
          title="No se pudo iniciar la resolución"
          description="El desafío asociado a este intento no está disponible."
        />
      }

      @case ('incomplete') {
        <generic-callout tone="red" title="Contenido incompleto">
          <p>El desafío no tiene la información necesaria para iniciar la resolución.</p>
        </generic-callout>
      }

      @case ('unsupported-modality') {
        <generic-callout tone="gold" title="Modalidad no disponible">
          <p>
            Esta modalidad de desafío práctico todavía no está disponible para resolverse en la
            plataforma.
          </p>
        </generic-callout>
      }

      @case ('error') {
        <generic-callout tone="red" title="No se pudo cargar el intento">
          <p>Ocurrió un problema temporal al recuperar el intento. Volvé a intentarlo.</p>
          <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
        </generic-callout>
      }

      @case ('ready') {
        @if (attemptDetail(); as attemptData) {
          @if (challengeDetail(); as challengeData) {
            <section class="workspace">
              <header class="workspace__header">
                <h1 class="workspace__title">{{ attemptData.challengeTitle }}</h1>
                <app-attempt-status-badge [status]="attemptData.status" />
              </header>

              <app-attempt-context-panel
                [statement]="attemptData.statement"
                [modality]="challengeData.type"
                [language]="challengeData.language"
                [difficulty]="challengeData.difficulty"
                [resources]="resourcePaths()"
              />

              @if (saveError(); as message) {
                <generic-callout tone="red" title="No se pudo guardar">
                  <p>{{ message }}</p>
                </generic-callout>
              }
              @if (submitError(); as message) {
                <generic-callout tone="red" title="No se pudo entregar">
                  <p>{{ message }}</p>
                </generic-callout>
              }
              @if (lastSavedAt(); as savedAt) {
                <generic-callout tone="gold" title="Guardado">
                  <p>Último guardado: {{ savedAt | date: 'HH:mm:ss' }}</p>
                </generic-callout>
              }

              <app-resolution-space
                [files]="workspaceFiles()"
                [language]="monacoLanguageIds[challengeData.language]"
                [readOnly]="attemptData.status === AttemptStatus.Submitted"
                [saving]="saving()"
                [submitting]="submitting()"
                (saveRequested)="onSave($event)"
                (submitRequested)="onSubmit($event)"
              />
            </section>
          }
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .workspace {
        display: grid;
        gap: 1rem;
      }

      .workspace__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }

      .workspace__title {
        margin: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptWorkspacePageComponent {
  private readonly service = inject(PracticalChallengesService);
  private readonly viewport = inject(ViewportService);

  /**
   * Attempt identifier carried by the opening notice.
   */
  readonly intentoId = input<string>();

  /**
   * Challenge identifier carried by the opening notice.
   */
  readonly desafioId = input<string>();

  /**
   * Student identifier carried by the opening notice.
   */
  readonly alumnoId = input<string>();

  /**
   * Attempt context resource, exposed for the template.
   */
  readonly attempt = this.service.attempt;

  /**
   * Challenge resource, exposed for the template.
   */
  readonly challenge = this.service.challenge;

  /**
   * Editor files of the attempt Git workspace, exposed for the template.
   */
  readonly files = this.service.files;

  /**
   * Attempt status enum, exposed for the template.
   */
  readonly AttemptStatus = AttemptStatus;

  /**
   * Monaco language identifiers, exposed for the template.
   */
  readonly monacoLanguageIds = PROGRAMMING_LANGUAGE_MONACO_IDS;

  /**
   * Whether all three opening identifiers are present and well-formed.
   */
  readonly hasValidNotice = computed(
    () =>
      isWellFormedIdentifier(this.intentoId()) &&
      isWellFormedIdentifier(this.desafioId()) &&
      isWellFormedIdentifier(this.alumnoId()),
  );

  /**
   * Attempt detail, or undefined while the attempt resource has no value. It
   * never reads a resource in an error state, because `resource.value()` throws
   * when the resource is in error.
   */
  protected readonly attemptDetail = computed(() =>
    this.attempt.hasValue() ? this.attempt.value() : undefined,
  );

  /**
   * Challenge detail, or undefined while the challenge resource has no value.
   */
  protected readonly challengeDetail = computed(() =>
    this.challenge.hasValue() ? this.challenge.value() : undefined,
  );

  /**
   * Workspace files, empty while the files resource has no value.
   */
  readonly workspaceFiles = computed(() =>
    this.files.hasValue() ? (this.files.value() ?? []) : [],
  );

  /**
   * Whether the challenge modality is one the workspace can currently host.
   */
  readonly modalitySupported = computed(() => isSupportedModality(this.challengeDetail()?.type));

  /**
   * Paths of the workspace files enabled for the student, listed by the context
   * panel. The challenge repository references are never passed to the panel.
   */
  readonly resourcePaths = computed(() => this.workspaceFiles().map(file => file.path));

  /**
   * State the workspace must present, resolved from the current inputs.
   */
  readonly state = computed(() =>
    resolveWorkspaceState({
      hasValidNotice: this.hasValidNotice(),
      isDesktop: this.viewport.isDesktop(),
      attemptLoading: this.attempt.isLoading(),
      challengeLoading: this.challenge.isLoading(),
      filesLoading: this.files.isLoading(),
      attemptStatus: httpStatus(this.attempt.error()),
      challengeStatus: httpStatus(this.challenge.error()),
      filesStatus: httpStatus(this.files.error()),
      attemptPresent: this.attempt.hasValue(),
      challengePresent: this.challenge.hasValue(),
      filesPresent: this.files.hasValue(),
      statement: this.attemptDetail()?.statement,
      modalityDefined: Boolean(this.challengeDetail()?.type),
      modalitySupported: this.modalitySupported(),
      languageDefined: Boolean(this.challengeDetail()?.language),
      challengeMatches: this.attemptDetail()?.practicalChallengeId === this.desafioId(),
    }),
  );

  /**
   * Whether a save is currently in flight.
   */
  readonly saving = signal(false);

  /**
   * Message of the last save failure, or undefined once a save succeeds.
   */
  readonly saveError = signal<string | undefined>(undefined);

  /**
   * Instant of the last successful save, shown as a transient confirmation.
   */
  readonly lastSavedAt = signal<Date | undefined>(undefined);

  /**
   * Whether a submit is currently in flight.
   */
  readonly submitting = signal(false);

  /**
   * Message of the last submit failure, or undefined once it succeeds.
   */
  readonly submitError = signal<string | undefined>(undefined);

  constructor() {
    // STUB PARCIAL: el corte definitivo va en el front del Tema 03, donde no se
    // ofrece el botón de resolver desde móvil. Acá gateamos con isDesktop() como red
    // de seguridad: desde un dispositivo móvil no se consulta nada y solo se
    // renderiza el aviso. Cuando el Tema 03 bloquee el inicio, se puede revisar
    // si este gate sigue siendo necesario.
    effect(() => {
      const intentoId = this.intentoId();
      const desafioId = this.desafioId();
      if (
        isWellFormedIdentifier(intentoId) &&
        isWellFormedIdentifier(desafioId) &&
        this.viewport.isDesktop()
      ) {
        this.service.select({ intentoId, desafioId, alumnoId: this.alumnoId() ?? '' });
      }
    });
  }

  /**
   * Retries the retrieval after a transient failure.
   */
  retry(): void {
    this.service.reload();
  }

  /**
   * Persists a manual save of the files the resolution space emitted.
   * @param files current content of every file in the resolution space
   */
  onSave(files: WorkspaceFileDto[]): void {
    this.saving.set(true);
    this.saveError.set(undefined);
    this.service.sync(files).subscribe({
      next: () => {
        this.saving.set(false);
        this.lastSavedAt.set(new Date());
        this.files.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(
          error instanceof WorkspaceWriteError && error.status === 409
            ? 'Otro guardado está en curso. Esperá unos segundos y volvé a intentar.'
            : 'No se pudo guardar. Revisá tu conexión e intentá de nuevo.',
        );
      },
    });
  }

  /**
   * Persists the entrega of the files the resolution space emitted after the
   * student confirmed it in the modal.
   * @param files final content of every file in the resolution space
   */
  onSubmit(files: WorkspaceFileDto[]): void {
    this.submitting.set(true);
    this.submitError.set(undefined);
    this.service.submit(files).subscribe({
      next: () => {
        this.submitting.set(false);
        this.attempt.reload();
        this.files.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.submitError.set(
          error instanceof WorkspaceWriteError && error.status === 409
            ? 'El intento ya fue entregado.'
            : 'No se pudo entregar. Revisá tu conexión e intentá de nuevo.',
        );
      },
    });
  }
}
