import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortProfessorHeaderComponent } from '../../ui/cohort-professor-header/cohort-professor-header.component';
import { CohortProfessorNavComponent } from '../../ui/cohort-professor-nav/cohort-professor-nav.component';

import { TPipe } from '../../../../core/i18n';
/**
 * Container layout page acting as the shell wrapper for a course cohort (professor view).
 * Integrates persistent header metadata, internal navigation, and the router outlet.
 */
@Component({
  selector: 'app-cohort-layout-page',
  standalone: true,
  imports: [
    TPipe,
    RouterOutlet,
    CohortProfessorHeaderComponent,
    CohortProfessorNavComponent,
    GenericButton,
    GenericCallout,
    GenericSpinner,
  ],
  template: `
    <section class="cohort-layout-wrapper">
      @if (isLoading() && !cohort()) {
        <div
          class="state-container"
          aria-busy="true"
          [attr.aria-label]="'courses.layout.cargandoCohorte' | t"
        >
          <generic-spinner [label]="'courses.layout.cargandoDatosDeLaCohorte' | t" />
        </div>
      } @else if (error()) {
        <div class="state-container">
          <generic-callout tone="red" [title]="'courses.layout.errorAlCargarLaCohorte' | t">
            <p>{{ error() }}</p>
            <div class="error-actions">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                {{ 'courses.layout.reintentar' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="goBack()">
                {{ 'courses.layout.volverAMisCursos' | t }}
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (cohort(); as currentCohort) {
        <app-cohort-professor-header
          [cohort]="currentCohort"
          [canWrite]="canWrite()"
          [roleLabel]="roleLabel()"
          [regenerating]="isRegeneratingCode()"
          [regenerateError]="regenerateCodeError()"
          (back)="goBack()"
          (regenerate)="regenerateInvitationCode()"
        />

        <app-cohort-professor-nav [cohortId]="currentCohort.id" [canWrite]="canWrite()" />

        <main class="cohort-main-body" id="cohort-main-content" tabindex="-1">
          <div class="cohort-inner-content">
            @if (isReadOnly()) {
              <generic-callout tone="neutral" [title]="'courses.layout.accesoDeSoloLectura' | t">
                <p>
                  {{ 'courses.layout.tenesAccesoDeSoloLectura' | t }}
                </p>
              </generic-callout>
            }
            <router-outlet />
          </div>
        </main>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--tpi-bg);
      color: var(--tpi-text);
    }

    .cohort-layout-wrapper {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 5rem 1.5rem;
      max-width: 40rem;
      margin: 0 auto;
      width: 100%;
    }

    .error-actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .cohort-main-body {
      flex-grow: 1;
      padding: 1.5rem;
    }

    .cohort-inner-content {
      max-width: 80rem;
      margin: 0 auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortLayoutPageComponent {
  private readonly router = inject(Router);
  readonly facade = inject(CohortContextFacade);

  /** Cohort ID input bound from route parameter `:cohortId` or `:courseId`. */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  readonly cohort = this.facade.cohort;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly canWrite = this.facade.canWrite;
  readonly roleLabel = this.facade.roleLabel;
  readonly isReadOnly = this.facade.isReadOnly;
  readonly isRegeneratingCode = this.facade.isRegeneratingCode;
  readonly regenerateCodeError = this.facade.regenerateCodeError;

  constructor() {
    effect(() => {
      const id = this.cohortId() ?? this.courseId();
      if (id) {
        this.facade.loadCohort(id);
      }
    });
  }

  reload(): void {
    this.facade.reload();
  }

  regenerateInvitationCode(): void {
    this.facade.regenerateInvitationCode();
  }

  goBack(): void {
    void this.router.navigate(['/courses']);
  }
}
