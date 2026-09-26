import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericBadge, GenericEmptyState, GenericIcon } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/**
 * Default "General" page displayed when entering the course cohort layout.
 * Acts as the structural host container where Moodle-style course sections
 * and pedagogical activities are created and managed by their respective feature team.
 */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [GenericBadge, GenericEmptyState, GenericIcon],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      <!-- Course Welcome & Context Banner -->
      <div class="course-banner">
        <div class="banner-info">
          <div class="banner-title-row">
            <h2>{{ courseBaseName() }}</h2>
            <generic-badge [tone]="canWrite() ? 'green' : 'neutral'" appearance="solid" size="sm">
              {{ roleLabel() }}
            </generic-badge>
          </div>
          <p class="banner-subtitle">
            Espacio principal de la cursada. Aquí se organiza la estructura de contenidos, unidades
            temáticas y actividades evaluativas.
          </p>
        </div>
      </div>

      <!-- Moodle-style Sections & Activities Host Slot -->
      <div
        class="moodle-sections-host"
        role="region"
        aria-label="Contenedor de Secciones y Actividades del Curso"
      >
        <div class="host-header">
          <div class="host-header-title">
            <generic-icon name="folder" [size]="18" label="Secciones" />
            <h3>Contenidos y Actividades</h3>
          </div>
          <span class="host-hint">Vista principal de la cursada</span>
        </div>

        <div class="host-body">
          <generic-empty-state
            title="Estructura del Curso (Secciones y Actividades)"
            description="Contenedor preparado para la gestión de unidades temáticas, recursos y actividades pedagógicas al estilo Moodle."
          />
        </div>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .course-banner {
      background: var(--bg-surface, #1e2024);
      padding: 1.5rem;
      border-radius: 10px;
      border: 1px solid var(--border-subtle, #333);
    }

    .banner-title-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }

    .banner-title-row h2 {
      margin: 0;
      font-size: 1.35rem;
      color: var(--text-primary, #fff);
      font-weight: 700;
    }

    .banner-subtitle {
      margin: 0;
      font-size: 0.95rem;
      color: var(--text-muted, #9ca3af);
      line-height: 1.5;
    }

    .moodle-sections-host {
      display: flex;
      flex-direction: column;
      background: var(--bg-surface, #1e2024);
      border: 1px solid var(--border-subtle, #333);
      border-radius: 10px;
      overflow: hidden;
    }

    .host-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      background: var(--bg-surface-alt, #16181b);
      border-bottom: 1px solid var(--border-subtle, #333);
    }

    .host-header-title {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .host-header-title h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-primary, #fff);
    }

    .host-hint {
      font-size: 0.8rem;
      color: var(--text-muted, #9ca3af);
    }

    .host-body {
      padding: 2.5rem 1.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly facade = inject(CohortContextFacade);

  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly roleLabel = this.facade.roleLabel;

  readonly courseBaseName = computed(() => this.cohort()?.courseBaseName ?? 'Curso');
}
