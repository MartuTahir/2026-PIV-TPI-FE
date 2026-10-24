import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CourseLookupService } from '../../../admin/data-access/course-lookup.service';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { joinedPersonName } from '../../../chat/data-access/person-name';
import { CalibrationStatus, ProjectedCourseStatus } from '../../data-access/ia-governance.models';
import { IaGovernanceService } from '../../data-access/ia-governance.service';

/** Spanish label shown for each calibration status. */
const STATUS_LABELS: Record<CalibrationStatus, string> = {
  NO_CALIBRADA: 'Sin calibrar',
  EN_PROCESO: 'En proceso',
  APROBADA: 'Aprobada',
};

/** Badge tone per calibration status: only an approved calibration reads as safe. */
const STATUS_TONES: Record<CalibrationStatus, 'red' | 'gold' | 'green'> = {
  NO_CALIBRADA: 'red',
  EN_PROCESO: 'gold',
  APROBADA: 'green',
};

/** Spanish label shown for each projected course lifecycle status. */
const COURSE_STATUS_LABELS: Record<ProjectedCourseStatus, string> = {
  DRAFT: 'En preparación',
  ACTIVE: 'En curso',
  CLOSED: 'Finalizado',
};

/**
 * Calibration console of one course (G02 HU2/6, T06).
 *
 * This is the screen the alerts deep-link to: the backend builds the target as
 * `/admin/ia-governance/calibration/{courseId}`, so the path is an external
 * contract and cannot be renamed without coordinating with notifications-service.
 *
 * The underlying endpoint is restricted to admins, so a docente titular
 * following their own alert is told what happened instead of being stranded on
 * a generic error.
 */
@Component({
  selector: 'app-course-calibration-page',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
  ],
  template: `
    <main class="calibration-page" aria-labelledby="calibration-heading">
      <header class="page-header">
        <div class="header-titles">
          <h1 id="calibration-heading" class="page-title">Calibración del curso</h1>
          <p class="course-name">{{ courseName() }}</p>
        </div>
        <generic-button
          variant="ghost"
          size="sm"
          routerLink="/admin/ia-governance/alerts"
          aria-label="Ver el listado completo de alertas de gobernanza"
        >
          Ver todas las alertas
        </generic-button>
      </header>

      @if (calibrationResource.isLoading()) {
        <div class="state-container" role="status" aria-live="polite">
          <generic-spinner label="Cargando el estado de calibración..." />
        </div>
      } @else if (isForbidden()) {
        <div class="state-container" role="alert" aria-live="assertive">
          <generic-callout tone="red" title="Consola restringida">
            <p>
              La consola de calibración está reservada a los administradores de la plataforma. Si
              sos el docente titular del curso, pedile a un administrador que revise la calibración.
            </p>
          </generic-callout>
        </div>
      } @else if (isNotFound()) {
        <div class="state-container" role="region" aria-label="Curso sin proyección de calibración">
          <generic-empty-state
            title="Sin datos de calibración"
            description="Todavía no se proyectó ninguna calibración para este curso."
          />
        </div>
      } @else if (calibrationResource.error()) {
        <div class="state-container" role="alert" aria-live="assertive">
          <generic-callout tone="red" title="Error al cargar la calibración">
            <p>{{ errorMessage() }}</p>
            <div class="callout-actions">
              <generic-button
                variant="ghost"
                size="sm"
                (click)="onRetry()"
                aria-label="Reintentar la carga del estado de calibración"
              >
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (calibration()) {
        @let data = calibration()!;
        <section class="calibration-card" aria-label="Estado de calibración del curso">
          <div class="status-row">
            <generic-badge
              [tone]="statusTone()"
              appearance="solid"
              size="sm"
              [attr.aria-label]="'Estado de calibración: ' + statusLabel()"
            >
              {{ statusLabel() }}
            </generic-badge>
            <span class="course-status">{{ courseStatusLabel() }}</span>
          </div>

          <dl class="facts">
            <div class="fact">
              <dt>Último desvío medido</dt>
              <dd>
                @if (data.lastDeviationScore !== null) {
                  {{ data.lastDeviationScore | number: '1.0-2' }}%
                } @else {
                  Sin mediciones
                }
              </dd>
            </div>
            <div class="fact">
              <dt>Inicio del curso</dt>
              <dd>
                {{ data.startsAt ? (data.startsAt | date: 'dd/MM/yyyy') : 'Sin fecha proyectada' }}
              </dd>
            </div>
            <div class="fact">
              <dt>Aprobada el</dt>
              <dd>
                {{ data.approvedAt ? (data.approvedAt | date: 'dd/MM/yyyy HH:mm') : 'Sin aprobar' }}
              </dd>
            </div>
            <div class="fact">
              <dt>Aprobada por</dt>
              <dd>
                @if (data.approvedByDocenteId) {
                  {{ personLabel(data.approvedByDocenteId) }}
                } @else {
                  —
                }
              </dd>
            </div>
            <div class="fact">
              <dt>Docente titular</dt>
              <dd>
                @if (data.titularDocenteId) {
                  {{ personLabel(data.titularDocenteId) }}
                } @else {
                  Sin asignar
                }
              </dd>
            </div>
            <div class="fact">
              <dt>Última actualización</dt>
              <dd>{{ data.updatedAt | date: 'dd/MM/yyyy HH:mm' }}</dd>
            </div>
          </dl>
        </section>
      }
    </main>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .calibration-page {
        display: grid;
        gap: var(--page-gap);
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .page-title {
        font-size: 1.5rem;
        font-weight: 700;
        margin: 0;
        color: var(--tpi-text, #111827);
      }

      .course-name {
        margin: 0.25rem 0 0;
        color: var(--tpi-text-secondary, #374151);
      }

      .state-container {
        padding: 3rem 1rem;
        display: flex;
        justify-content: center;
        align-items: center;
      }

      .callout-actions {
        margin-top: 0.75rem;
      }

      .calibration-card {
        display: grid;
        gap: 1.25rem;
        padding: 1.25rem;
        background: var(--tpi-surface, #ffffff);
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.5rem);
      }

      .status-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .course-status {
        font-size: 0.875rem;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .facts {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 1rem;
        margin: 0;
      }

      .fact dt {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .fact dd {
        margin: 0.25rem 0 0;
        font-size: 0.9375rem;
        color: var(--tpi-text, #111827);
      }
    `,
  ],
  // The page owns the lookups, so the names it has read live as long as the page does.
  providers: [CourseLookupService, UserLookupService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCalibrationPageComponent {
  private readonly governanceService = inject(IaGovernanceService);
  private readonly courseLookup = inject(CourseLookupService);
  private readonly userLookup = inject(UserLookupService);

  /** Course to inspect, bound from the `:courseId` route parameter. */
  readonly courseId = input.required<string>();

  /** Projected calibration state of the course. */
  readonly calibrationResource = this.governanceService.calibrationResource(() => this.courseId());

  /** Loaded projection, or undefined while loading or on failure. */
  readonly calibration = computed(() => this.calibrationResource.value());

  /** Name of the course on screen: the page never shows its id. */
  readonly courseName = computed(() => this.courseLookup.label(this.courseId()));

  constructor() {
    // The course and the docentes of the projection are asked for by name.
    effect(() => {
      const courseId = this.courseId();
      const data = this.calibration();
      untracked(() => {
        this.courseLookup.request([courseId]);
        this.userLookup.request(
          [data?.titularDocenteId, data?.approvedByDocenteId].filter((id): id is string => !!id),
        );
      });
    });
  }

  /**
   * Full name of a docente of the projection: "..." while it is being read and
   * "Docente sin nombre" when it cannot be read. Never the id.
   */
  personLabel(id: string): string {
    const person = this.userLookup.users().get(id);
    const name = person ? joinedPersonName(person.firstNames, person.lastNames) : null;
    if (name) {
      return name;
    }
    const answered = this.userLookup.unknown().has(id) || this.userLookup.failed().has(id);
    return person || answered ? 'Docente sin nombre' : '...';
  }

  /** HTTP status of the failure, when the resource failed with one. */
  private readonly errorStatus = computed(() => {
    const error: unknown = this.calibrationResource.error();
    return error instanceof HttpErrorResponse
      ? error.status
      : typeof (error as { status?: unknown })?.status === 'number'
        ? (error as { status: number }).status
        : null;
  });

  /** User-facing message depending on server failure vs connection issue. */
  readonly errorMessage = computed(() => {
    const status = this.errorStatus();
    if (status === 0) {
      return 'No pudimos conectar con el servidor de calibración. Comprobá tu conexión a internet y presioná Reintentar.';
    }
    if (status !== null && status >= 500) {
      return 'El servidor de calibración no responde o tuvo un problema interno. Probá nuevamente en unos instantes.';
    }
    return 'No fue posible obtener el estado de calibración del curso. Verificá tu conexión y reintentá.';
  });

  /** The endpoint is admin-only, so a docente reaching it gets a 403. */
  readonly isForbidden = computed(() => this.errorStatus() === 403);

  /** No projection exists yet for this course. */
  readonly isNotFound = computed(() => this.errorStatus() === 404);

  /** Spanish label of the calibration status. */
  readonly statusLabel = computed(() => {
    const status = this.calibration()?.status;
    return status ? STATUS_LABELS[status] : '';
  });

  /** Badge tone of the calibration status. */
  readonly statusTone = computed(() => {
    const status = this.calibration()?.status;
    return status ? STATUS_TONES[status] : 'neutral';
  });

  /** Spanish label of the projected course lifecycle status. */
  readonly courseStatusLabel = computed(() => {
    const status = this.calibration()?.courseStatus;
    return status ? COURSE_STATUS_LABELS[status] : '';
  });

  /** Retries the query after a network or API failure. */
  onRetry(): void {
    this.calibrationResource.reload();
  }
}
