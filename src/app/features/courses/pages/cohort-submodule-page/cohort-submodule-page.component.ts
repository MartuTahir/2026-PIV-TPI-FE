import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';

import { TPipe } from '../../../../core/i18n';
/**
 * Child page for cohort submodules (Roster, Pending Requests, Attendance, Grades, Settings)
 * rendered within the persistent professor cohort layout.
 */
@Component({
  selector: 'app-cohort-submodule-page',
  standalone: true,
  imports: [TPipe, GenericEmptyState, GenericButton],
  template: `
    <section class="submodule-container" [attr.aria-label]="title()">
      <generic-empty-state [title]="title()" [description]="resolvedDescription()" />

      <div class="actions-row">
        <generic-button
          variant="ghost"
          size="sm"
          [attr.aria-label]="'courses.submodule.volverALaVistaGeneral' | t"
          (click)="goBackToGeneral()"
        >
          {{ 'courses.submodule.volverAGeneral' | t }}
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
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);

  /** Submodule title bound from route data or parent input. */
  readonly title = input<string>('Módulo de la Cohorte');

  /** Submodule description bound from route data or parent input. */
  readonly description = input<string>('');

  readonly resolvedDescription = computed<string>(() => {
    const customDesc = this.description();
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
