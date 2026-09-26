import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/**
 * Default overview page displayed inside the professor cohort layout.
 * Shows general cohort summary and fast navigation shortcuts.
 */
@Component({
  selector: 'app-cohort-overview-page',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericIcon],
  template: `
    <section class="overview-container" aria-label="Resumen general de la cohorte">
      <div class="welcome-banner">
        <h2>Panel de Gestión de Cohorte</h2>
        <p class="subtitle">
          Bienvenido al espacio de cursada de
          <strong>{{ courseBaseName() }}</strong>
          . Desde aquí podés coordinar las actividades pedagógicas, consultar el padrón de alumnos y
          seguir el avance general.
        </p>
      </div>

      <div class="overview-grid">
        <!-- Cohort Info Summary Card -->
        <article class="info-card" aria-label="Datos de la cohorte">
          <header class="card-header">
            <generic-icon name="folder" [size]="18" label="Información" />
            <h3 class="card-title">Datos Principales</h3>
          </header>
          <div class="card-body">
            <dl class="meta-list">
              <div class="meta-item">
                <dt>Curso Base:</dt>
                <dd>{{ courseBaseName() }}</dd>
              </div>
              <div class="meta-item">
                <dt>Período:</dt>
                <dd>{{ formattedStartDate() }} — {{ formattedEndDate() }}</dd>
              </div>
              <div class="meta-item">
                <dt>Permisos:</dt>
                <dd>
                  <generic-badge
                    [tone]="canWrite() ? 'green' : 'neutral'"
                    appearance="solid"
                    size="sm"
                  >
                    {{ roleLabel() }}
                  </generic-badge>
                </dd>
              </div>
            </dl>
          </div>
        </article>

        <!-- Quick Access Shortcuts -->
        <article class="info-card shortcuts-card" aria-label="Accesos rápidos a módulos">
          <header class="card-header">
            <generic-icon name="star" [size]="18" label="Accesos" />
            <h3 class="card-title">Módulos de la Cursada</h3>
          </header>
          <div class="card-body shortcuts-body">
            <div class="shortcut-item">
              <div class="shortcut-desc">
                <generic-icon name="user" [size]="16" label="Alumnos" />
                <div>
                  <strong>Padrón de Alumnos</strong>
                  <p>Consultá estudiantes matriculados y gestioná invitaciones.</p>
                </div>
              </div>
              <generic-button
                variant="ghost"
                size="sm"
                aria-label="Ir a Padrón de Alumnos"
                (click)="navigateTo('roster')"
              >
                Abrir
              </generic-button>
            </div>

            <div class="shortcut-item">
              <div class="shortcut-desc">
                <generic-icon name="scroll" [size]="16" label="Hoja de ruta" />
                <div>
                  <strong>Hoja de Ruta / Contenidos</strong>
                  <p>Revisá el progreso temático y los desafíos planificados.</p>
                </div>
              </div>
              <generic-button
                variant="ghost"
                size="sm"
                aria-label="Ir a Hoja de Ruta"
                (click)="navigateTo('roadmap')"
              >
                Abrir
              </generic-button>
            </div>

            <div class="shortcut-item">
              <div class="shortcut-desc">
                <generic-icon name="trophy" [size]="16" label="Ranking" />
                <div>
                  <strong>Ranking y Desempeño</strong>
                  <p>Visualizá la distribución de XP y métricas de la cursada.</p>
                </div>
              </div>
              <generic-button
                variant="ghost"
                size="sm"
                aria-label="Ir a Ranking"
                (click)="navigateTo('ranking')"
              >
                Abrir
              </generic-button>
            </div>
          </div>
        </article>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .overview-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .welcome-banner {
      background: var(--bg-surface, #1e2024);
      padding: 1.5rem;
      border-radius: 10px;
      border: 1px solid var(--border-subtle, #333);
    }

    .welcome-banner h2 {
      margin: 0 0 0.5rem;
      font-size: 1.25rem;
      color: var(--text-primary, #fff);
    }

    .subtitle {
      margin: 0;
      font-size: 0.95rem;
      color: var(--text-muted, #9ca3af);
      line-height: 1.5;
    }

    .subtitle strong {
      color: var(--color-cyan, #00e5ff);
    }

    .overview-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
      gap: 1.5rem;
    }

    .info-card {
      display: flex;
      flex-direction: column;
      background: var(--bg-surface, #1e2024);
      border: 1px solid var(--border-subtle, #333);
      border-radius: 10px;
      padding: 1.25rem;
    }

    .card-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--border-subtle, #333);
    }

    .card-title {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-primary, #fff);
    }

    .card-body {
      padding-top: 1rem;
      flex-grow: 1;
    }

    .meta-list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
    }

    .meta-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.875rem;
    }

    .meta-item dt {
      color: var(--text-muted, #9ca3af);
    }

    .meta-item dd {
      margin: 0;
      font-weight: 500;
      color: var(--text-primary, #fff);
    }

    .shortcuts-body {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .shortcut-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem;
      background: var(--bg-surface-alt, #16181b);
      border: 1px solid var(--border-subtle, #333);
      border-radius: 8px;
    }

    .shortcut-desc {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
    }

    .shortcut-desc strong {
      display: block;
      font-size: 0.875rem;
      color: var(--text-primary, #fff);
    }

    .shortcut-desc p {
      margin: 0.15rem 0 0;
      font-size: 0.75rem;
      color: var(--text-muted, #9ca3af);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortOverviewPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);

  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly roleLabel = this.facade.roleLabel;

  readonly courseBaseName = computed(() => this.cohort()?.courseBaseName ?? 'Curso');

  readonly formattedStartDate = computed(() => {
    return this.formatDate(this.cohort()?.startDate);
  });

  readonly formattedEndDate = computed(() => {
    return this.formatDate(this.cohort()?.endDate);
  });

  navigateTo(submodule: string): void {
    const id = this.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, submodule]);
    }
  }

  private formatDate(dateStr?: string): string {
    if (!dateStr) return '—';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }
}
