import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { VisibilityConfig, visibilityConfig } from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';

/**
 * Container page showing the detail of a single cohort section (US #2197 — T1).
 *
 * Consumes the real API (GET /course-sections/{id}) and renders
 * loading/error/success states. Read-only for every role in T1 (no write actions).
 */
@Component({
  selector: 'app-cohort-section-detail-page',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCallout, GenericIcon, GenericSpinner],
  template: `
    <section class="detail-page">
      <nav class="detail-breadcrumb" aria-label="Navegación de secciones">
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          ← Volver a Secciones
        </generic-button>
      </nav>

      <main class="detail-body" aria-live="polite">
        @if (isLoading()) {
          <div class="state-container" aria-label="Cargando sección" aria-busy="true">
            <generic-spinner label="Cargando detalle de la sección..." />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" title="Error al cargar la sección">
            <p>No se pudo obtener el detalle de la sección. Verificá que el backend esté activo.</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        } @else if (section(); as current) {
          <article class="section-detail">
            <header class="detail-header">
              <div class="header-main">
                <span class="order-index" aria-hidden="true">#{{ current.orderIndex + 1 }}</span>
                <h1 class="detail-title">{{ current.title }}</h1>
              </div>
              <generic-badge
                [tone]="visibility().tone"
                appearance="solid"
                size="sm"
                [attr.aria-label]="visibility().ariaLabel"
              >
                <span class="badge-content">
                  <generic-icon
                    [name]="visibility().icon"
                    [size]="14"
                    [label]="visibility().label"
                  />
                  <span>{{ visibility().label }}</span>
                </span>
              </generic-badge>
            </header>

            <dl class="detail-fields">
              <div class="field">
                <dt>Descripción</dt>
                <dd [class.empty]="!current.description">
                  {{ current.description || 'Sin descripción.' }}
                </dd>
              </div>
              <div class="field">
                <dt>Orden</dt>
                <dd>{{ current.orderIndex + 1 }}</dd>
              </div>
              <div class="field">
                <dt>Actividades activas</dt>
                <dd>{{ current.activeActivityCount }}</dd>
              </div>
              <div class="field">
                <dt>Visibilidad</dt>
                <dd>{{ visibility().label }}</dd>
              </div>
            </dl>
          </article>
        } @else {
          <generic-callout tone="gold" title="Sección no disponible">
            <p>No se encontró la sección solicitada.</p>
          </generic-callout>
        }
      </main>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .detail-page {
      display: grid;
      gap: 1.25rem;
    }

    .detail-breadcrumb {
      display: flex;
    }

    .detail-body {
      min-height: 12rem;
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

    .section-detail {
      display: grid;
      gap: 1.25rem;
      padding: 1.5rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
    }

    .detail-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .header-main {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }

    .order-index {
      font-family: var(--font-retro), monospace;
      color: var(--text-muted);
      font-weight: 700;
    }

    .detail-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .detail-fields {
      display: grid;
      gap: 1rem;
      margin: 0;
    }

    .field {
      display: grid;
      gap: 0.25rem;
    }

    .field dt {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      font-weight: 600;
    }

    .field dd {
      margin: 0;
      color: var(--text-primary);
    }

    .field dd.empty {
      color: var(--text-muted);
      font-style: italic;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSectionDetailPageComponent {
  private readonly service = inject(SectionsService);
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);

  /** Section identifier bound from the route parameter `:sectionId`. */
  readonly sectionId = input<string>();

  private readonly resource = this.service.getSectionById(() => this.sectionId());

  readonly section = this.resource.value;
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;

  readonly visibility = computed<VisibilityConfig>(() =>
    visibilityConfig(this.section()?.isVisible ?? false),
  );

  reload(): void {
    this.resource.reload();
  }

  goBack(): void {
    const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'sections']);
    } else {
      void this.router.navigate(['/courses']);
    }
  }
}
