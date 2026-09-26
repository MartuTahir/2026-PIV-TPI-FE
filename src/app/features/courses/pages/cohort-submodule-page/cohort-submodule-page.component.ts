import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/**
 * Child page for cohort submodules (Roster, Pending Requests, Attendance, Grades, Settings)
 * rendered within the persistent professor cohort layout.
 */
@Component({
  selector: 'app-cohort-submodule-page',
  standalone: true,
  imports: [GenericEmptyState, GenericButton],
  template: `
    <section class="submodule-container" [attr.aria-label]="title()">
      <generic-empty-state [title]="title()" [description]="description()" />

      <div class="actions-row">
        <generic-button
          variant="ghost"
          size="sm"
          aria-label="Volver a la vista general de la cohorte"
          (click)="goBackToGeneral()"
        >
          Volver a General
        </generic-button>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem 0;
    }

    .submodule-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5rem;
    }

    .actions-row {
      display: flex;
      justify-content: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSubmodulePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);

  readonly title = computed<string>(() => {
    return (this.route.snapshot.data['title'] as string | undefined) ?? 'Módulo de la Cohorte';
  });

  readonly description = computed<string>(() => {
    const customDesc = this.route.snapshot.data['description'] as string | undefined;
    if (customDesc) return customDesc;
    const courseName = this.facade.cohort()?.courseBaseName ?? 'la cohorte';
    return `Vista del módulo para ${courseName}. Mantiene el contexto y la cabecera activa de la cursada.`;
  });

  goBackToGeneral(): void {
    const id = this.facade.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, 'general']);
    }
  }
}
