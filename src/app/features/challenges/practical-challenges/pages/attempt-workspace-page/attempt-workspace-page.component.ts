import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import {
  httpStatus,
  isWellFormedIdentifier,
  resolveWorkspaceState,
} from '../../data-access/attempt-workspace.state';
import { ViewportService } from '../../data-access/viewport.service';
import {
  AttemptStatus,
  PROGRAMMING_LANGUAGE_MONACO_IDS,
} from '../../data-access/practical-challenges.models';
import { AttemptContextPanelComponent } from '../../ui/attempt-context-panel/attempt-context-panel.component';
import { AttemptStatusBadgeComponent } from '../../ui/attempt-status-badge/attempt-status-badge.component';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';
import { ResolutionSpaceComponent } from '../../ui/resolution-space/resolution-space.component';

/**
 * Container page for HU04: opening a valid practical attempt.
 *
 * It validates the opening identifiers (`desafioId`, `alumnoId`, `intentoId`),
 * recovers or registers the attempt context idempotently (G05), retrieves the
 * challenge resource, and drives the workspace states. The integrated IDE is
 * mounted inside the resolution space, whose draft is persisted on demand.
 */
@Component({
  selector: 'app-attempt-workspace-page',
  imports: [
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

      @case ('error') {
        <generic-callout tone="red" title="No se pudo cargar el intento">
          <p>Ocurrió un problema temporal al recuperar el intento. Volvé a intentarlo.</p>
          <generic-button variant="ghost" size="sm" (click)="retry()">Reintentar</generic-button>
        </generic-callout>
      }

      @case ('ready') {
        @if (attempt.value(); as attemptDetail) {
          @if (challenge.value(); as challengeDetail) {
            <section class="workspace">
              <header class="workspace__header">
                <h1 class="workspace__title">{{ attemptDetail.challengeTitle }}</h1>
                <app-attempt-status-badge [status]="attemptDetail.status" />
              </header>

              <app-attempt-context-panel
                [statement]="attemptDetail.statement"
                [modality]="challengeDetail.type"
                [language]="challengeDetail.language"
                [difficulty]="challengeDetail.difficulty"
                [challengeRepositoryUrl]="attemptDetail.challengeRepositoryUrl"
                [challengeVersionCommitSha]="attemptDetail.challengeVersionCommitSha"
                [attemptRepositoryUrl]="attemptDetail.attemptRepositoryUrl"
              />

              <!-- DRAFT OFF: backend dropped draft. Restore on Git integration.
              <app-resolution-space
                [draftCode]="draftOverride() ?? attemptDetail.draftCode"
                [readOnly]="attemptDetail.status === AttemptStatus.Submitted"
                [saving]="saving()"
                [saveError]="saveError()"
                (saveRequest)="saveDraft($event)"
              />
              -->
              <app-resolution-space
                [language]="monacoLanguageIds[challengeDetail.language]"
                [readOnly]="attemptDetail.status === AttemptStatus.Submitted"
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
   * Attempt status enum, exposed for the template.
   */
  readonly AttemptStatus = AttemptStatus;

  /**
   * Monaco language identifiers, exposed for the template.
   */
  readonly monacoLanguageIds = PROGRAMMING_LANGUAGE_MONACO_IDS;

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // /**
  //  * Whether a draft save request is currently in flight.
  //  */
  // readonly saving = signal(false);
  //
  // /**
  //  * Message of the last failed draft save, when it happened.
  //  */
  // readonly saveError = signal<string | null>(null);
  //
  // /**
  //  * Draft content confirmed by the backend after the last successful save,
  //  * used as the save baseline until the attempt resource reloads.
  //  */
  // readonly draftOverride = signal<string | null>(null);

  /**
   * Attempt id for which the context was already ensured, to keep the
   * registration retry-safe against repeated attempts.
   */
  private readonly contextEnsuredFor = signal<string | undefined>(undefined);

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
   * State the workspace must present, resolved from the current inputs.
   */
  readonly state = computed(() =>
    resolveWorkspaceState({
      hasValidNotice: this.hasValidNotice(),
      isDesktop: this.viewport.isDesktop(),
      attemptLoading: this.attempt.isLoading(),
      challengeLoading: this.challenge.isLoading(),
      attemptStatus: httpStatus(this.attempt.error()),
      challengeStatus: httpStatus(this.challenge.error()),
      attemptPresent: this.attempt.hasValue(),
      challengePresent: this.challenge.hasValue(),
      statement: this.attempt.value()?.statement,
      modalityDefined: Boolean(this.challenge.value()?.type),
      languageDefined: Boolean(this.challenge.value()?.language),
      challengeMatches: this.attempt.value()?.practicalChallengeId === this.desafioId(),
    }),
  );

  constructor() {
    // STUB PARCIAL: el corte definitivo va en el front del Tema 03, donde no se
    // ofrece el botón de resolver desde móvil. Acá gateamos con isDesktop() como red
    // de seguridad: desde un dispositivo móvil no se consulta ni se registra nada y
    // solo se renderiza el aviso. Cuando el Tema 03 bloquee el inicio, se puede
    // revisar si este gate sigue siendo necesario.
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

    effect(() => {
      const intentoId = this.intentoId();
      const desafioId = this.desafioId();
      if (
        isWellFormedIdentifier(intentoId) &&
        isWellFormedIdentifier(desafioId) &&
        isWellFormedIdentifier(this.alumnoId()) &&
        this.viewport.isDesktop() &&
        httpStatus(this.attempt.error()) === 404 &&
        this.contextEnsuredFor() !== intentoId
      ) {
        this.contextEnsuredFor.set(intentoId);
        this.service
          .ensureContext({ intentoId, desafioId, alumnoId: this.alumnoId() ?? '' })
          .subscribe({ next: () => this.service.reload() });
      }
    });
  }

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // /**
  //  * Persists the current code draft of the attempt.
  //  * @param content draft content to persist
  //  */
  // saveDraft(content: string): void {
  //   const intentoId = this.intentoId();
  //   if (!isWellFormedIdentifier(intentoId) || this.saving()) {
  //     return;
  //   }
  //   this.saving.set(true);
  //   this.saveError.set(null);
  //   this.service.saveDraft(intentoId, content).subscribe({
  //     next: updated => {
  //       this.draftOverride.set(updated.draftCode);
  //       this.saving.set(false);
  //     },
  //     error: () => {
  //       this.saveError.set('Volvé a intentarlo en unos instantes.');
  //       this.saving.set(false);
  //     },
  //   });
  // }

  /**
   * Retries the retrieval after a transient failure.
   */
  retry(): void {
    this.service.reload();
  }
}
