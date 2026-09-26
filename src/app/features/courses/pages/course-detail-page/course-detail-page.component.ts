import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, forkJoin, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortFacade } from '../../data-access/cohort.facade';
import { CohortMembershipService } from '../../data-access/cohort-membership.service';
import {
  CourseBaseResponse,
  CreateCourseCohortRequest,
} from '../../data-access/course-base.models';
import { CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  CourseCohortFormModalComponent,
  DEFAULT_PROFESSORS,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

interface StatusConfig {
  label: string;
  tone: 'green' | 'gold' | 'neutral';
  icon: 'check' | 'clock' | 'folder';
  ariaLabel: string;
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: {
    label: 'Activa',
    tone: 'green',
    icon: 'check',
    ariaLabel: 'Estado de la cohorte: Activa',
  },
  DRAFT: {
    label: 'Borrador',
    tone: 'gold',
    icon: 'clock',
    ariaLabel: 'Estado de la cohorte: Borrador',
  },
  ARCHIVED: {
    label: 'Archivada',
    tone: 'neutral',
    icon: 'folder',
    ariaLabel: 'Estado de la cohorte: Archivada',
  },
};

function backendErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('message' in body)) return fallback;
  return typeof body.message === 'string' ? body.message : fallback;
}

@Component({
  selector: 'app-course-detail-page',
  standalone: true,
  imports: [
    CourseCohortFormModalComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
  ],
  template: `
    <section class="detail-page">
      <!-- Barra superior de navegación y acciones -->
      <header class="detail-header">
        <div class="header-nav">
          <generic-button
            variant="ghost"
            size="sm"
            aria-label="Volver a la lista de mis cursos"
            (click)="goBack()"
          >
            ← Volver a Mis Cursos
          </generic-button>
        </div>

        <div class="header-main">
          <div class="title-group">
            <h1 class="course-title">{{ cohortTitle() }}</h1>
            @if (cohort(); as c) {
              <div class="status-badge-wrap">
                <generic-badge
                  [tone]="statusInfo().tone"
                  appearance="solid"
                  size="sm"
                  [attr.aria-label]="statusInfo().ariaLabel"
                >
                  <span class="badge-content">
                    <generic-icon
                      [name]="statusInfo().icon"
                      [size]="14"
                      [label]="statusInfo().label"
                    />
                    <span>{{ statusInfo().label }}</span>
                  </span>
                </generic-badge>
              </div>
            }
          </div>

          <div class="header-actions">
            @if (canMutate()) {
              @if (cohort()?.status === 'DRAFT') {
                <generic-button
                  variant="ghost"
                  [disabled]="isDeletingCohort()"
                  (click)="deleteCohort()"
                >
                  {{ isDeletingCohort() ? 'Dando de baja...' : 'Dar de baja borrador' }}
                </generic-button>
              }
              <generic-button
                variant="cyan"
                [disabled]="isLoadingModalData() || isDeletingCohort()"
                (click)="openEditModal()"
              >
                {{ isLoadingModalData() ? 'Cargando...' : 'Editar Cohorte' }}
              </generic-button>
            }
          </div>
        </div>
      </header>

      @if (isReadOnly()) {
        <generic-callout tone="neutral" title="Acceso de solo lectura">
          <p>
            Tenés acceso de solo lectura en esta cohorte, por eso no podés editarla, darla de baja
            ni generar o regenerar su código de invitación.
          </p>
        </generic-callout>
      }

      @if (actionSuccess()) {
        <generic-callout tone="green" title="Operación exitosa">
          <p>{{ actionSuccess() }}</p>
        </generic-callout>
      }

      @if (actionError()) {
        <generic-callout tone="red" title="Error en la operación">
          <p>{{ actionError() }}</p>
        </generic-callout>
      }

      <!-- Contenido Principal -->
      <main class="detail-content" aria-live="polite">
        @if (isLoading()) {
          <div class="state-container" aria-label="Cargando detalles de la cohorte">
            <generic-spinner label="Cargando información del curso..." />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" title="Error al cargar la cohorte">
            <p>
              No se pudo obtener la información de este curso. Verificá que el backend esté activo.
            </p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        } @else if (!cohort()) {
          <generic-empty-state
            title="Cohorte no encontrada"
            description="La cohorte solicitada no existe o no tenés permisos para visualizarla."
          />
        } @else {
          <!-- Tarjetas de Información -->
          <div class="cards-grid">
            <!-- Tarjeta 1: Período y Duración -->
            <article class="detail-card">
              <h2 class="card-title">
                <generic-icon name="clock" [size]="18" label="Período" />
                Período Académico
              </h2>
              <div class="card-grid">
                <div class="card-item">
                  <span class="item-label">Período de inscripción</span>
                  <span class="item-val">
                    {{ formattedStartDate() }} — {{ formattedEndDate() }}
                  </span>
                </div>
                @if (durationLabel()) {
                  <div class="card-item">
                    <span class="item-label">Duración estimada</span>
                    <span class="item-val duration-highlight">{{ durationLabel() }}</span>
                  </div>
                }
                <div class="card-item">
                  <span class="item-label">Cuerpo Docente</span>
                  <span class="item-val">{{ professorsDisplay() }}</span>
                </div>
              </div>
            </article>

            <!-- Tarjeta 2: Código de Invitación y Acceso -->
            <article class="detail-card invitation-card">
              <h2 class="card-title">
                <generic-icon name="link" [size]="18" label="Invitación" />
                Código de Inscripción
              </h2>
              <p class="card-desc">
                Compartí este código con los estudiantes para que puedan auto-matricularse en esta
                cohorte.
              </p>

              @if (invitationCode()) {
                <div class="invitation-display-box">
                  <code class="code-text">{{ invitationCode() }}</code>
                  <div class="code-actions">
                    <generic-button variant="ghost" size="sm" (click)="copyInvitationCode()">
                      {{ copySuccess() ? '¡Copiado!' : 'Copiar Código' }}
                    </generic-button>
                    @if (canMutate() && cohort()?.status !== 'ARCHIVED') {
                      <generic-button
                        variant="ghost"
                        size="sm"
                        [disabled]="isRegeneratingCode()"
                        (click)="regenerateCode()"
                      >
                        {{ isRegeneratingCode() ? 'Regenerando...' : 'Regenerar Código' }}
                      </generic-button>
                    }
                  </div>
                </div>
              } @else {
                <div class="no-code-box">
                  <p class="no-code-msg">Esta cohorte no tiene un código de invitación generado.</p>
                  @if (canMutate() && cohort()?.status !== 'ARCHIVED') {
                    <generic-button
                      variant="cyan"
                      size="sm"
                      [disabled]="isRegeneratingCode()"
                      (click)="regenerateCode()"
                    >
                      {{ isRegeneratingCode() ? 'Generando...' : 'Generar Código' }}
                    </generic-button>
                  }
                </div>
              }
            </article>
          </div>
        }
      </main>
    </section>

    <!-- Modal de Edición de Cohorte -->
    @if (isEditModalOpen() && cohort()) {
      <app-course-cohort-form-modal
        title="Editar Cohorte"
        [initialCohort]="cohort()"
        [courseBases]="availableCourseBases()"
        [professors]="availableProfessors()"
        [submitting]="isSubmittingModal()"
        [requestError]="modalRequestError()"
        (submitted)="saveCohort($event)"
        (cancelled)="closeEditModal()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
      background-color: var(--bg-app, #121316);
      min-height: 100vh;
      color: var(--text-primary, #ffffff);
    }

    .detail-page {
      display: grid;
      gap: 1.5rem;
      max-width: 78rem;
      margin: 0 auto;
    }

    .detail-header {
      display: grid;
      gap: 1rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, #3a3b3e);
    }

    .header-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .title-group {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .course-title {
      margin: 0;
      font-size: clamp(1.5rem, 3.5vw, 2.25rem);
      font-family: var(--font-retro, 'VT323', monospace);
      letter-spacing: -0.02em;
      color: var(--text-primary, #ffffff);
    }

    .status-badge-wrap {
      display: flex;
      align-items: center;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .detail-content {
      min-height: 16rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 4rem 1rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(22rem, 1fr));
      gap: 1.5rem;
    }

    .detail-card {
      background: var(--bg-surface, #1e1f22);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: 12px;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .card-title {
      margin: 0;
      font-size: 1.1rem;
      font-family: var(--font-arcade, sans-serif);
      color: var(--color-cyan, #00e5ff);
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .card-desc {
      margin: 0;
      font-size: 0.85rem;
      color: var(--text-muted, #a0a0a0);
    }

    .card-grid {
      display: grid;
      gap: 0.75rem;
    }

    .card-item {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-size: 0.875rem;
      padding-bottom: 0.5rem;
      border-bottom: 1px solid var(--border-subtle, #2b2c30);
    }

    .item-label {
      color: var(--text-muted, #a0a0a0);
      font-weight: 500;
    }

    .item-val {
      font-weight: 600;
      color: var(--text-primary, #ffffff);
      text-align: right;
    }

    .duration-highlight {
      color: var(--color-gold, #ffd700);
    }

    .invitation-display-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.85rem 1rem;
      background: var(--bg-surface-alt, #161719);
      border: 1px dashed var(--color-gold, #ffd700);
      border-radius: 8px;
      flex-wrap: wrap;
    }

    .code-text {
      font-size: 1.2rem;
      font-weight: 700;
      color: var(--color-gold, #ffd700);
      letter-spacing: 0.1em;
      font-family: monospace;
    }

    .code-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .no-code-box {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: flex-start;
    }

    .no-code-msg {
      margin: 0;
      font-size: 0.85rem;
      color: var(--text-muted, #a0a0a0);
      font-style: italic;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDetailPageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortFacade);
  private readonly service = inject(CoursesService);
  private readonly membershipService = inject(CohortMembershipService);

  readonly courseId = input<string>();

  // Reuses the membership already cached by cohortMembershipGuard, so it adds no extra request.
  private readonly membership = rxResource({
    params: () => this.courseId(),
    stream: ({ params }) => this.membershipService.getMembership(params),
  });

  // State signals
  readonly isEditModalOpen = signal(false);
  readonly isLoadingModalData = signal(false);
  readonly isSubmittingModal = signal(false);
  readonly availableCourseBases = signal<CourseBaseResponse[]>([]);
  readonly availableProfessors = signal<ProfessorOption[]>(DEFAULT_PROFESSORS);
  readonly modalRequestError = signal('');
  readonly actionSuccess = signal('');
  readonly actionError = signal('');
  readonly copySuccess = signal(false);
  readonly isRegeneratingCode = signal(false);
  readonly isDeletingCohort = signal(false);

  // Cohort resolution
  readonly cohort = computed<CourseCohortItem | null>(() => {
    const id = this.courseId();
    if (!id) return null;
    return this.facade.cohorts().find(c => c.id === id) ?? null;
  });

  readonly cohortTitle = computed(() => {
    return this.cohort()?.courseBaseName ?? 'Detalle de la Cohorte';
  });

  readonly isLoading = computed(() => this.facade.isLoading());
  readonly error = computed(() => this.facade.error());

  readonly statusInfo = computed<StatusConfig>(() => {
    const status = this.cohort()?.status;
    return (status ? STATUS_CONFIGS[status] : null) ?? STATUS_CONFIGS.DRAFT;
  });

  /**
   * Write actions follow the backend's effective `canWrite` permission instead of
   * deriving it from roles on the client. Hiding them is a UX aid only: the
   * backend rejects any write from a user without permission on its own.
   */
  readonly canMutate = computed(() => {
    if (!this.cohort()) return false;
    return this.membership.value()?.canWrite === true;
  });

  readonly isReadOnly = computed(() => this.membership.value()?.canWrite === false);

  readonly invitationCode = computed(() => this.cohort()?.invitationCode ?? '');

  readonly formattedStartDate = computed(() => {
    const start = this.cohort()?.startDate;
    return start ? this.formatDate(start) : '—';
  });

  readonly formattedEndDate = computed(() => {
    const end = this.cohort()?.endDate;
    return end ? this.formatDate(end) : '—';
  });

  readonly durationLabel = computed<string>(() => {
    const c = this.cohort();
    if (!c?.startDate || !c?.endDate) return '';
    const s = new Date(c.startDate);
    const e = new Date(c.endDate);
    const diffDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return '';
    const weeks = Math.round(diffDays / 7);
    if (weeks >= 4) {
      const months = Math.round(diffDays / 30);
      return `${months} ${months === 1 ? 'mes' : 'meses'} (${weeks} semanas)`;
    }
    return `${weeks} ${weeks === 1 ? 'semana' : 'semanas'} (${diffDays} días)`;
  });

  readonly professorsDisplay = computed<string>(() => {
    const role = this.cohort()?.professorRole;
    if (role === 'GESTOR') return 'Gestor Académico / Titular';
    if (role === 'WRITE') return 'Profesor Titular';
    return 'Profesor Asignado';
  });

  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  reload(): void {
    this.facade.reload();
  }

  async copyInvitationCode(): Promise<void> {
    const code = this.invitationCode();
    if (!code) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        this.copySuccess.set(true);
        setTimeout(() => this.copySuccess.set(false), 2000);
      }
    } catch {
      this.copySuccess.set(false);
    }
  }

  regenerateCode(): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId) return;

    this.isRegeneratingCode.set(true);
    this.actionSuccess.set('');
    this.actionError.set('');

    this.service
      .regenerateInvitationCode(cohortId)
      .pipe(finalize(() => this.isRegeneratingCode.set(false)))
      .subscribe({
        next: updatedCohort => {
          this.actionSuccess.set(
            `Código de invitación regenerado correctamente: ${updatedCohort.invitationCode}`,
          );
          this.facade.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.actionError.set(
            backendErrorMessage(error, 'Error al regenerar el código de invitación.'),
          );
        },
      });
  }

  deleteCohort(): void {
    const c = this.cohort();
    if (!c || !this.canMutate()) return;

    this.isDeletingCohort.set(true);
    this.actionError.set('');
    this.service
      .deactivateCourseCohort(c.id)
      .pipe(finalize(() => this.isDeletingCohort.set(false)))
      .subscribe({
        next: () => {
          this.facade.reload();
          void this.router.navigate(['/courses']);
        },
        error: (error: HttpErrorResponse) => {
          this.actionError.set(
            backendErrorMessage(error, 'Error al desactivar el borrador de la cohorte.'),
          );
        },
      });
  }

  openEditModal(): void {
    this.modalRequestError.set('');
    this.isLoadingModalData.set(true);

    const bases$ = this.service
      .getInstitutionByName(DEFAULT_INSTITUTION_NAME)
      .pipe(switchMap(inst => this.service.getCourseBasesByInstitution(inst.id)));
    const profs$ = this.service.getProfessors();

    forkJoin({ bases: bases$, professors: profs$ })
      .pipe(finalize(() => this.isLoadingModalData.set(false)))
      .subscribe({
        next: ({ bases, professors }) => {
          this.availableCourseBases.set(bases);
          this.availableProfessors.set(professors);
          this.isEditModalOpen.set(true);
        },
        error: (error: HttpErrorResponse) => {
          this.actionError.set(
            backendErrorMessage(error, 'No se pudieron cargar los cursos bases o docentes.'),
          );
        },
      });
  }

  closeEditModal(): void {
    if (!this.isSubmittingModal()) {
      this.isEditModalOpen.set(false);
    }
  }

  saveCohort(payload: CreateCourseCohortRequest): void {
    this.isSubmittingModal.set(true);
    this.modalRequestError.set('');

    this.service
      .createCourseCohort(payload)
      .pipe(finalize(() => this.isSubmittingModal.set(false)))
      .subscribe({
        next: () => {
          this.actionSuccess.set('Cohorte actualizada exitosamente.');
          this.isEditModalOpen.set(false);
          this.facade.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.modalRequestError.set(
            backendErrorMessage(error, 'Error al guardar los cambios de la cohorte.'),
          );
        },
      });
  }

  private formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }
}
