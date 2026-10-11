import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CourseContent,
  contentIconName,
  contentTypeLabel,
  externalHost,
  formatFileSize,
} from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { VisibilityConfig, visibilityConfig } from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';

/**
 * Container page showing the detail and materials of a single cohort section.
 *
 * Consumes GET /course-sections/{id} and GET /course-sections/{id}/contents to render:
 * - Section header, title, badges, order, and rich content
 * - Downloadable files, links, and external videos
 * - Navigation back to course general view and cross-jump to 3D Roadmap
 */
@Component({
  selector: 'app-cohort-section-detail-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
  ],
  template: `
    <section class="detail-page">
      <nav class="detail-top-nav" aria-label="Navegación de secciones">
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          ← Volver a General
        </generic-button>

        @if (section()) {
          <generic-button
            variant="primary"
            size="sm"
            aria-label="Abrir esta sección en el Roadmap 3D"
            (click)="openInRoadmap()"
          >
            <span class="btn-content">
              <generic-icon name="star" [size]="14" />
              <span>Ver en Roadmap 3D</span>
            </span>
          </generic-button>
        }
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
                @if (current.activeActivityCount !== undefined) {
                  <span class="activities-count">
                    ({{ current.activeActivityCount }} actividades)
                  </span>
                }
              </div>
              <generic-badge
                [tone]="visibility().tone"
                appearance="solid"
                size="sm"
                [attr.aria-label]="visibility().ariaLabel"
              >
                <span class="badge-content">
                  <generic-icon [name]="visibility().icon" [size]="14" />
                  <span>{{ visibility().label }}</span>
                </span>
              </generic-badge>
            </header>

            @if (current.description) {
              <div class="section-desc-block">
                <p class="section-desc-text">{{ current.description }}</p>
              </div>
            }

            @if (current.settings.content.html) {
              <div class="section-html-block">
                <h3 class="block-title">Contenido de la clase</h3>
                @if (current.settings.content.format === 'HTML') {
                  <div class="rich-content" [innerHTML]="current.settings.content.html"></div>
                } @else {
                  <p class="plain-content">{{ current.settings.content.html }}</p>
                }
              </div>
            }

            <!-- Materials & Content List -->
            <section class="materials-section" aria-labelledby="materials-title">
              <div class="materials-header">
                <h3 id="materials-title" class="block-title">
                  <generic-icon name="folder" [size]="18" />
                  <span>Materiales y recursos de la sección</span>
                </h3>
              </div>

              @if (downloadError()) {
                <generic-callout tone="red" title="Error al abrir el recurso">
                  <p>{{ downloadError() }}</p>
                </generic-callout>
              }

              @if (contentsResource.isLoading()) {
                <div class="loading-materials">
                  <generic-spinner label="Cargando materiales..." />
                </div>
              } @else if (materials().length === 0) {
                <generic-empty-state
                  title="Sin materiales adjuntos"
                  description="Esta sección no tiene archivos o enlaces asociados actualmente."
                />
              } @else {
                <div class="materials-list">
                  @for (item of materials(); track item.id) {
                    <div class="material-card">
                      <div class="material-icon-wrap">
                        <generic-icon [name]="getIconName(item)" [size]="20" />
                      </div>
                      <div class="material-info">
                        <span class="material-title">{{ item.title }}</span>
                        <div class="material-meta">
                          <span class="material-badge">{{ getTypeLabel(item.type) }}</span>
                          @if (item.type === 'FILE' && item.size) {
                            <span class="material-size">{{ formatSize(item.size) }}</span>
                          }
                          @if (
                            (item.type === 'LINK' || item.type === 'VIDEO_EXTERNAL') &&
                            item.externalUrl
                          ) {
                            <span class="material-host">{{ getHost(item.externalUrl) }}</span>
                          }
                        </div>
                      </div>
                      <div class="material-action">
                        <generic-button
                          variant="secondary"
                          size="sm"
                          [disabled]="openingContentId() === item.id"
                          (click)="openContent(item)"
                        >
                          <span class="btn-content">
                            <generic-icon
                              [name]="item.type === 'FILE' ? 'folder' : 'link'"
                              [size]="14"
                            />
                            <span>{{ item.type === 'FILE' ? 'Descargar' : 'Abrir' }}</span>
                          </span>
                        </generic-button>
                      </div>
                    </div>
                  }
                </div>
              }
            </section>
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

    .detail-top-nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .btn-content {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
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
      gap: 1.5rem;
      padding: 1.75rem;
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
    }

    .detail-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .header-main {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }

    .order-index {
      font-family: monospace;
      color: var(--tpi-secondary);
      font-weight: 700;
      font-size: 1.1rem;
    }

    .detail-title {
      margin: 0;
      font-size: clamp(1.3rem, 2.5vw, 1.75rem);
      font-weight: 700;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .section-desc-block {
      background: color-mix(in srgb, var(--tpi-text) 4%, var(--tpi-surface));
      border-left: 4px solid var(--tpi-secondary);
      padding: 1rem 1.25rem;
      border-radius: 6px;
    }

    .section-desc-text {
      margin: 0;
      color: var(--tpi-text);
      line-height: 1.5;
    }

    .block-title {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0 0 0.75rem;
      font-size: 1.05rem;
      font-weight: 600;
      color: var(--tpi-text);
    }

    .section-html-block {
      padding: 1.25rem;
      background: var(--tpi-bg);
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
    }

    .rich-content,
    .plain-content {
      margin: 0;
      color: var(--tpi-text);
      line-height: 1.6;
    }

    .plain-content {
      white-space: pre-wrap;
    }

    .materials-section {
      display: grid;
      gap: 1rem;
      padding-top: 0.5rem;
    }

    .materials-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .loading-materials {
      display: flex;
      justify-content: center;
      padding: 2rem;
    }

    .materials-list {
      display: grid;
      gap: 0.75rem;
    }

    .material-card {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.85rem 1.15rem;
      background: var(--tpi-bg);
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      transition: border-color 0.15s ease;
    }

    .material-card:hover {
      border-color: var(--tpi-primary);
    }

    .material-icon-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      background: color-mix(in srgb, var(--tpi-secondary) 12%, transparent);
      color: var(--tpi-secondary);
      border-radius: 8px;
      flex-shrink: 0;
    }

    .material-info {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      flex-grow: 1;
      min-width: 0;
    }

    .material-title {
      font-weight: 600;
      font-size: 0.95rem;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }

    .material-meta {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.78rem;
      color: var(--tpi-text-secondary);
      flex-wrap: wrap;
    }

    .material-badge {
      display: inline-block;
      padding: 0.1rem 0.4rem;
      background: color-mix(in srgb, var(--tpi-text) 8%, transparent);
      border-radius: 4px;
      font-weight: 500;
      text-transform: uppercase;
      font-size: 0.7rem;
      letter-spacing: 0.04em;
    }

    .material-action {
      flex-shrink: 0;
    }

    @media (max-width: 40rem) {
      .material-card {
        flex-direction: column;
        align-items: flex-start;
        gap: 0.75rem;
      }
      .material-action {
        width: 100%;
      }
      .material-action generic-button {
        width: 100%;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSectionDetailPageComponent {
  private readonly service = inject(SectionsService);
  private readonly contentService = inject(CourseContentService);
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);

  /** Section identifier bound from the route parameter `:sectionId`. */
  readonly sectionId = input<string>();

  private readonly resource = this.service.getSectionById(() => this.sectionId());
  readonly contentsResource = this.contentService.listSectionContents(() => this.sectionId());

  readonly section = this.resource.value;
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;

  readonly materials = computed<CourseContent[]>(() => this.contentsResource.value() ?? []);

  readonly openingContentId = signal<string | null>(null);
  readonly downloadError = signal<string>('');

  readonly visibility = computed<VisibilityConfig>(() =>
    visibilityConfig(this.section()?.isVisible ?? false),
  );

  reload(): void {
    this.resource.reload();
    this.contentsResource.reload();
  }

  goBack(): void {
    const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'sections']);
    } else {
      void this.router.navigate(['/courses']);
    }
  }

  openInRoadmap(): void {
    const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
    const secId = this.sectionId();
    if (cohortId && secId) {
      void this.router.navigate(['/roadmap/play', cohortId, secId]);
    } else if (cohortId) {
      void this.router.navigate(['/roadmap/play', cohortId]);
    }
  }

  openContent(item: CourseContent): void {
    this.downloadError.set('');
    if (item.type === 'LINK' || item.type === 'VIDEO_EXTERNAL') {
      const url = item.externalUrl?.trim();
      if (url && /^https?:\/\//i.test(url)) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    if (item.type === 'FILE') {
      this.openingContentId.set(item.id);
      this.contentService.getDownloadUrl(item.id, false).subscribe({
        next: download => {
          this.openingContentId.set(null);
          if (download.url) {
            window.open(download.url, '_blank', 'noopener,noreferrer');
          }
        },
        error: () => {
          this.openingContentId.set(null);
          this.downloadError.set('No se pudo generar el enlace de descarga del archivo.');
        },
      });
    }
  }

  getIconName(item: CourseContent): 'pdf' | 'video' | 'link' | 'folder' {
    return contentIconName(item);
  }

  getTypeLabel(type: CourseContent['type']): string {
    return contentTypeLabel(type);
  }

  formatSize(bytes: number): string {
    return formatFileSize(bytes);
  }

  getHost(url: string): string {
    return externalHost(url);
  }
}
