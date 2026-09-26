import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

/**
 * Course / cohort detail overview page. Currently a placeholder that
 * provides navigation into the official roster consultation view.
 */
@Component({
  selector: 'app-course-detail-page',
  standalone: true,
  imports: [GenericEmptyState, GenericButton],
  template: `
    <section class="placeholder-page">
      <header>
        <h2>Detalle del Curso / Cohorte</h2>
        <p>Vista de gestión y detalle de cohorte.</p>
      </header>

      @if (courseId(); as currentContext) {
        <p class="context">
          Identificador de cohorte / curso:
          <strong>{{ currentContext }}</strong>
        </p>
      }

      <generic-empty-state
        title="Vista en desarrollo"
        description="Esta pantalla de detalle y administración de cohorte se encuentra planificada para la siguiente entrega del sprint. Mientras tanto podés consultar el padrón oficial desde el acceso a continuación."
      />

      <div class="actions">
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          Volver a Mis Cursos
        </generic-button>
        <generic-button variant="cyan" size="sm" (click)="goToRoster()">
          Ver padrón de la cohorte
        </generic-button>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .placeholder-page {
        display: grid;
        gap: 1.5rem;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .actions {
        display: flex;
        gap: 0.75rem;
        flex-wrap: wrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDetailPageComponent {
  private readonly router = inject(Router);

  readonly courseId = input<string>();

  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  goToRoster(): void {
    void this.router.navigate(['/courses', this.courseId() ?? '', 'roster']);
  }
}
