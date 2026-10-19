import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { AppealCardComponent } from '../../ui/appeal-card/appeal-card.component';
import { AppealResolutionModalComponent } from '../../ui/appeal-resolution-modal/appeal-resolution-modal.component';

/**
 * Smart container component displaying the teacher's pending moderation appeals queue
 * with adjacent message context and resolution controls (HU 4/7 - T05 & T06).
 */
@Component({
  selector: 'app-professor-appeals-inbox',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    AppealCardComponent,
    AppealResolutionModalComponent,
  ],
  template: `
    <section
      class="appeals-inbox"
      [class.appeals-inbox--compact]="compact()"
      aria-labelledby="inbox-title"
    >
      <!-- Section Header -->
      <header class="appeals-inbox__header">
        <div>
          <h2 id="inbox-title" class="appeals-inbox__title">
            Bandeja de Apelaciones de Moderación
          </h2>
          @if (!compact()) {
            <p class="appeals-inbox__subtitle">
              Revise los mensajes bloqueados por la IA, el descargo de los estudiantes y el contexto
              inmediato para dictaminar si habilita el mensaje o confirma la sanción.
            </p>
          }
        </div>

        @if (showsCourseField()) {
          <!-- Course Selector / Filter bar -->
          <div class="appeals-inbox__course-bar">
            <label for="course-id-input" class="appeals-inbox__course-label">
              ID del Curso / Comisión:
            </label>
            <div class="appeals-inbox__course-input-row">
              <input
                id="course-id-input"
                type="text"
                class="appeals-inbox__native-input"
                [value]="activeCourseId()"
                (change)="onCourseIdChange($event)"
                placeholder="UUID de la comisión (ej. 3fa85f64...)"
              />
              <generic-button
                variant="secondary"
                size="sm"
                type="button"
                (click)="refreshAppeals()"
              >
                Actualizar
              </generic-button>
            </div>
          </div>
        }
      </header>

      <!-- RBAC Security Check (BR-01) -->
      @if (!isAuthorized()) {
        <div class="appeals-inbox__state-container">
          <generic-callout tone="danger" title="Acceso Denegado (BR-01)">
            <p>
              Esta pantalla está restringida exclusivamente a usuarios con rol Docente asignado al
              curso o Administradores de la plataforma.
            </p>
          </generic-callout>
        </div>
      } @else if (!activeCourseId()) {
        <!-- Prompt to enter a course ID if not present in route -->
        <div class="appeals-inbox__state-container">
          <generic-empty-state
            title="Seleccione una comisión"
            description="Ingrese el identificador del curso arriba para consultar su cola de apelaciones pendientes."
          />
        </div>
      } @else if (appealsResource.isLoading()) {
        <!-- Loading State -->
        <div class="appeals-inbox__state-container">
          <generic-spinner label="Cargando apelaciones de moderación..." />
        </div>
      } @else if (appealsResource.error()) {
        <!-- Error State -->
        <div class="appeals-inbox__state-container">
          <generic-callout tone="danger" title="Error al cargar la cola de apelaciones">
            <p>
              No se pudo obtener la lista de apelaciones para el curso indicado. Verifique que el
              servicio de chat esté disponible y que posea permisos de docente sobre la comisión.
            </p>
            @if (appealErrorDetail(); as detail) {
              <p>{{ detail }}</p>
            }
            <div class="appeals-inbox__retry-row">
              <generic-button variant="ghost" size="sm" type="button" (click)="refreshAppeals()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (pendingAppeals().length === 0) {
        <!-- Empty State -->
        <div class="appeals-inbox__state-container">
          <generic-empty-state
            title="Sin apelaciones pendientes"
            description="¡Al día! No hay mensajes bloqueados que requieran dictamen pedagógico en esta comisión."
          />
        </div>
      } @else {
        <!-- Appeals List -->
        <div class="appeals-inbox__stats-bar">
          <span class="appeals-inbox__badge-count">
            <strong>{{ pendingAppeals().length }}</strong>
            {{ pendingAppeals().length === 1 ? 'apelación pendiente' : 'apelaciones pendientes' }}
          </span>
        </div>

        <ul class="appeals-inbox__list" role="list">
          @for (item of pendingAppeals(); track item.appealId) {
            <li class="appeals-inbox__item">
              <app-appeal-card
                [appeal]="item"
                (accept)="onAcceptAppeal(item)"
                (reject)="onRejectAppeal(item)"
              />
            </li>
          }
        </ul>
      }

      <!-- Appeal Resolution Modal (T06) -->
      <app-appeal-resolution-modal
        [(open)]="isResolutionModalOpen"
        [appeal]="selectedAppeal()"
        [action]="selectedAction()"
        (resolved)="onAppealResolved($event)"
        (cancelled)="onResolutionModalCancelled()"
      />
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      width: 100%;
      min-height: 100%;
    }

    .appeals-inbox {
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 1.25rem;
      width: 100%;
      min-height: 100%;
      padding: 1.5rem;
      text-align: center;
    }

    .appeals-inbox__header,
    .appeals-inbox__list,
    .appeals-inbox__state-container,
    .appeals-inbox__stats-bar,
    .appeals-inbox__course-bar {
      width: 100%;
    }

    .appeals-inbox__header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, var(--tpi-border));
    }

    .appeals-inbox__title {
      margin: 0 0 0.5rem;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--text-primary, var(--tpi-text));
    }

    .appeals-inbox__subtitle {
      margin: 0;
      font-size: 0.95rem;
      line-height: 1.5;
      color: var(--text-muted, var(--tpi-text-secondary));
    }

    .appeals-inbox__course-bar {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-radius: var(--radius-control, 0.375rem);
      background: var(--bg-surface-alt, var(--tpi-surface));
    }

    .appeals-inbox__course-label {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text-muted, var(--tpi-text-secondary));
    }

    .appeals-inbox__course-input-row {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .appeals-inbox__native-input {
      flex: 1;
      padding: 0.45rem 0.75rem;
      border: 1px solid var(--border-control, var(--tpi-border));
      border-radius: var(--radius-control, 0.375rem);
      background: var(--bg-surface, var(--tpi-surface));
      color: var(--text-primary, var(--tpi-text));
      font-size: 0.9rem;
      outline: none;
    }

    .appeals-inbox__native-input:focus {
      border-color: var(--tpi-primary, #6366f1);
    }

    .appeals-inbox__state-container {
      padding: 2rem 0;
    }

    .appeals-inbox__retry-row {
      margin-top: 0.75rem;
    }

    .appeals-inbox__stats-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0;
    }

    .appeals-inbox__badge-count {
      font-size: 0.9rem;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .appeals-inbox__list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .appeals-inbox__item {
      min-width: 0;
      margin: 0;
      padding: 0;
    }

    .appeals-inbox--compact {
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      justify-items: stretch;
      min-height: 0;
      padding: 0.75rem;
    }

    .appeals-inbox--compact .appeals-inbox__title {
      font-size: var(--fs-body);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorAppealsInboxComponent {
  private readonly appealsService = inject(AppealsService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly route = inject(ActivatedRoute);

  /** Optional input when embedding component with predefined course. */
  readonly courseIdInput = input<string | null>(null);
  /**
   * Fits the floating chat panel: shorter header, and the course field stays
   * hidden when the panel already chose a course. An admin has no course, so
   * the field stays visible and the queue can load.
   */
  readonly compact = input(false);

  /** The manual course field is the only way to pick a course when none is bound. */
  readonly showsCourseField = computed(() => !this.compact() || !this.courseIdInput());

  /** Internal signal tracking the currently selected course UUID. */
  private readonly selectedCourseId = signal<string | null>(null);

  /** Resolved course identifier from input, route param or internal selection. */
  readonly activeCourseId = computed(() => {
    if (this.courseIdInput()) {
      return this.courseIdInput();
    }
    if (this.selectedCourseId()) {
      return this.selectedCourseId();
    }
    const paramId = this.route.snapshot.paramMap.get('courseId');
    if (paramId) {
      return paramId;
    }
    const queryId = this.route.snapshot.queryParamMap.get('courseId');
    return queryId ?? null;
  });

  /** RBAC Authority check enforcing BR-01: requires PROFESSOR or ADMIN. */
  readonly isAuthorized = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  /** Declarative reactive resource fetching appeals via httpResource. */
  readonly appealsResource = this.appealsService.getAppealsResource(this.activeCourseId);

  /** Filtered list of pending appeals. */
  readonly pendingAppeals = computed(() => {
    if (this.appealsResource.error()) return [];
    const value = this.appealsResource.value();
    return Array.isArray(value) ? value : [];
  });

  /** Status the server returned when the queue could not be loaded. */
  readonly appealErrorDetail = computed(() => {
    const error = this.appealsResource.error();
    if (!error) return '';
    if (error instanceof HttpErrorResponse) {
      const body = typeof error.error === 'string' ? error.error : error.message;
      return `${error.status} ${body}`.trim();
    }
    return error instanceof Error ? error.message : '';
  });

  /** Controls visibility of the resolution modal (T06). */
  readonly isResolutionModalOpen = signal<boolean>(false);

  /** Currently selected appeal item to be resolved in the modal. */
  readonly selectedAppeal = signal<AppealQueueItem | null>(null);

  /** Currently selected verdict action for the modal. */
  readonly selectedAction = signal<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Updates the selected course id from user input. */
  onCourseIdChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.selectedCourseId.set(target.value.trim() || null);
  }

  /** Reloads the appeals queue resource. */
  refreshAppeals(): void {
    this.appealsResource.reload();
  }

  /**
   * Action triggered when teacher selects "Aceptar (Habilitar)".
   * Opens the resolution modal with ACCEPTED verdict.
   */
  onAcceptAppeal(appeal: AppealQueueItem): void {
    this.selectedAppeal.set(appeal);
    this.selectedAction.set('ACCEPTED');
    this.isResolutionModalOpen.set(true);
  }

  /**
   * Action triggered when teacher selects "Rechazar (Mantener bloqueo)".
   * Opens the resolution modal with REJECTED verdict.
   */
  onRejectAppeal(appeal: AppealQueueItem): void {
    this.selectedAppeal.set(appeal);
    this.selectedAction.set('REJECTED');
    this.isResolutionModalOpen.set(true);
  }

  /** Callback when appeal is successfully resolved. */
  onAppealResolved(_result: AppealResolutionResult): void {
    this.selectedAppeal.set(null);
    this.selectedAction.set(null);
    this.refreshAppeals();
  }

  /** Callback when modal is cancelled or closed. */
  onResolutionModalCancelled(): void {
    this.selectedAppeal.set(null);
    this.selectedAction.set(null);
  }
}
