import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import { CoursesService } from '../../data-access/courses.service';
import { CourseBaseFormModalComponent } from '../../ui/course-base-form-modal/course-base-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

function backendErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('message' in body)) return fallback;
  return typeof body.message === 'string' ? body.message : fallback;
}

@Component({
  selector: 'app-course-list-page',
  standalone: true,
  imports: [CourseBaseFormModalComponent, GenericButton, GenericCallout],
  template: `
    <section class="course-page">
      <header class="page-header">
        <h1>Cursos</h1>
        <generic-button
          variant="cyan"
          [disabled]="isLoadingInstitution()"
          (click)="openCreateModal()"
        >
          {{ isLoadingInstitution() ? 'Cargando...' : 'Crear curso base' }}
        </generic-button>
      </header>

      @if (institutionLookupError()) {
        <generic-callout tone="red" title="No se pudo cargar la institución">
          <p>{{ institutionLookupError() }}</p>
        </generic-callout>
      }

      @if (createdCourseName()) {
        <generic-callout tone="green" title="Curso base creado">
          <p>“{{ createdCourseName() }}” se creó correctamente.</p>
        </generic-callout>
      }
    </section>

    @if (isCreateModalOpen()) {
      <app-course-base-form-modal
        [institutionId]="institutionId()!"
        [submitting]="isSubmitting()"
        [requestError]="requestError()"
        (submitted)="createCourseBase($event)"
        (cancelled)="closeCreateModal()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .course-page {
      display: grid;
      gap: 1.5rem;
      max-width: 72rem;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    h1,
    generic-callout p {
      margin: 0;
    }

    h1 {
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: clamp(1.5rem, 4vw, 2.25rem);
    }

    @media (max-width: 40rem) {
      .page-header {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseListPageComponent {
  private readonly service = inject(CoursesService);

  readonly isCreateModalOpen = signal(false);
  readonly isLoadingInstitution = signal(false);
  readonly isSubmitting = signal(false);
  readonly institutionId = signal<string | null>(null);
  readonly institutionLookupError = signal('');
  readonly requestError = signal('');
  readonly createdCourseName = signal('');

  openCreateModal(): void {
    this.requestError.set('');
    this.createdCourseName.set('');
    this.institutionLookupError.set('');
    if (this.institutionId()) {
      this.isCreateModalOpen.set(true);
      return;
    }

    this.isLoadingInstitution.set(true);
    this.service
      .getInstitutionByName(DEFAULT_INSTITUTION_NAME)
      .pipe(finalize(() => this.isLoadingInstitution.set(false)))
      .subscribe({
        next: institution => {
          this.institutionId.set(institution.id);
          this.isCreateModalOpen.set(true);
        },
        error: (error: HttpErrorResponse) => {
          this.institutionLookupError.set(
            backendErrorMessage(error, 'Revisá que el backend esté activo.'),
          );
        },
      });
  }

  closeCreateModal(): void {
    if (!this.isSubmitting()) this.isCreateModalOpen.set(false);
  }

  createCourseBase(payload: CreateCourseBaseRequest): void {
    this.isSubmitting.set(true);
    this.requestError.set('');
    this.service
      .createCourseBase(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: courseBase => {
          this.createdCourseName.set(courseBase.name);
          this.isCreateModalOpen.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.requestError.set(
            backendErrorMessage(
              error,
              'Revisá que el backend esté activo y que la institución exista.',
            ),
          );
        },
      });
  }
}
