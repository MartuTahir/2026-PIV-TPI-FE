import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CreateSectionRequest,
  SectionResponse,
  visibilityConfig,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionResourcesContainerComponent } from '../cohort-general-page/section-resources-container.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';

import { TPipe } from '../../../../core/i18n';
/**
 * Container page showing the detail of a single cohort section (US #2197 — T1).
 *
 * Consumes the real API (GET /course-sections/{id}) and renders
 * loading/error/success states. Read-only for every role in T1 (no write actions).
 */
@Component({
  selector: 'app-cohort-section-detail-page',
  standalone: true,
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericIcon,
    GenericSpinner,
    SectionFormModalComponent,
    SectionResourcesContainerComponent,
  ],
  template: `
    <section class="detail-page">
      <nav
        class="detail-breadcrumb"
        [attr.aria-label]="'courses.sectionDetail.navegacionDeSecciones' | t"
      >
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          {{ 'courses.sectionDetail.volverASecciones' | t }}
        </generic-button>
      </nav>

      <main class="detail-body" aria-live="polite">
        @if (isLoading()) {
          <div
            class="state-container"
            [attr.aria-label]="'courses.sectionDetail.cargandoSeccion' | t"
            aria-busy="true"
          >
            <generic-spinner [label]="'courses.sectionDetail.cargandoDetalleDeLaSeccion' | t" />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" [title]="'courses.sectionDetail.errorAlCargarLaSeccion' | t">
            <p>{{ 'courses.sectionDetail.noSePudoObtenerEl' | t }}</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                {{ 'courses.sectionDetail.reintentar' | t }}
              </generic-button>
            </div>
          </generic-callout>
        } @else if (section(); as current) {
          <article class="section-detail">
            <header class="detail-header">
              <div class="header-main">
                <h1 class="detail-title">{{ current.title }}</h1>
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
            <div
              class="section-description"
              [innerHTML]="
                current.description || current.settings.content.html || 'Sin descripción.'
              "
            ></div>
            <app-section-resources-container
              [courseCohortId]="current.courseCohortId"
              [courseSectionId]="current.id"
            />
            @if (subsections().length > 0) {
              <section class="subsections" aria-labelledby="subsections-title">
                <h2 id="subsections-title">{{ 'courses.sectionDetail.subsecciones' | t }}</h2>
                <div class="subsection-list">
                  @for (subsection of subsections(); track subsection.id) {
                    <article class="subsection-card">
                      <header class="subsection-header">
                        <span class="subsection-chevron" aria-hidden="true">⌄</span>
                        <h3>{{ subsection.title }}</h3>
                      </header>
                      @if (subsection.description) {
                        <div
                          class="subsection-description"
                          [innerHTML]="subsection.description"
                        ></div>
                      }
                      <app-section-resources-container
                        [courseCohortId]="subsection.courseCohortId"
                        [courseSectionId]="subsection.id"
                      />
                      @if (canWrite()) {
                        <generic-dropdown
                          [label]="'courses.sectionDetail.anadirUnaActividadORecurso' | t"
                          [items]="contentActionItems(false)"
                          (itemSelect)="handleContentAction(subsection, $event)"
                        />
                      }
                    </article>
                  }
                </div>
              </section>
            }
            @if (canWrite()) {
              <div class="content-actions">
                <generic-dropdown
                  [label]="'courses.sectionDetail.anadirContenido' | t"
                  [items]="contentActionItems(true)"
                  (itemSelect)="handleContentAction(current, $event)"
                />
              </div>
            }
          </article>
        } @else {
          <generic-callout tone="gold" [title]="'courses.sectionDetail.seccionNoDisponible' | t">
            <p>{{ 'courses.sectionDetail.noSeEncontroLaSeccion' | t }}</p>
          </generic-callout>
        }
      </main>
    </section>
    @if (isCreateSubsectionOpen()) {
      <app-section-form-modal
        mode="create"
        entityKind="subsection"
        [submitting]="isCreatingSubsection()"
        [requestError]="subsectionCreateError()"
        (submitted)="createSubsection($event)"
        (cancelled)="closeCreateSubsection()"
      />
    }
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
      padding-bottom: 0;
    }

    .header-main {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }

    .detail-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .subsections {
      display: grid;
      gap: 0.75rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border-subtle);
    }

    .subsections h2 {
      margin: 0;
      font-size: 1rem;
    }

    .section-description,
    .subsection-description {
      color: var(--text-primary);
      line-height: 1.6;
    }

    .section-description {
      padding: 0.5rem 0 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .subsection-list {
      display: grid;
      gap: 1rem;
    }

    .subsection-card {
      display: grid;
      gap: 1rem;
      padding: 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      background: var(--bg-surface);
    }

    .subsection-header {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .subsection-header h3 {
      flex: 1;
      margin: 0;
      font-size: 1.1rem;
    }

    .content-actions {
      display: flex;
      justify-content: center;
      padding-top: 0.25rem;
    }

    .subsection-chevron {
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      color: var(--text-primary);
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
  readonly canWrite = this.facade.canWrite;

  private readonly resource = this.service.getSectionById(() => this.sectionId());
  private readonly sectionsResource = this.service.listCohortSections(
    () => this.section()?.courseCohortId,
    () => 0,
    () => 50,
  );

  readonly section = this.resource.value;
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;
  readonly visibility = computed(() => visibilityConfig(this.section()?.isVisible ?? false));
  readonly subsections = computed<readonly SectionResponse[]>(() => {
    const parentId = this.section()?.id;
    if (!parentId || this.sectionsResource.error()) return [];
    return (this.sectionsResource.value()?.content ?? [])
      .filter(section => section.parentSectionId === parentId)
      .sort((left, right) => left.orderIndex - right.orderIndex);
  });
  readonly isCreateSubsectionOpen = signal(false);
  readonly isCreatingSubsection = signal(false);
  readonly subsectionCreateError = signal('');

  contentActionItems(canAddSubsection: boolean): GenericMenuItem[] {
    return [
      { id: 'add-resource', label: 'Actividad o recurso' },
      ...(canAddSubsection ? [{ id: 'add-subsection', label: 'Subsección' }] : []),
    ];
  }

  handleContentAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'add-resource') {
      this.openResourceUpload(section);
      return;
    }
    if (item.id === 'add-subsection' && !section.parentSectionId) {
      this.openCreateSubsection();
    }
  }

  openCreateSubsection(): void {
    if (!this.canWrite() || !this.section()) return;
    this.subsectionCreateError.set('');
    this.isCreateSubsectionOpen.set(true);
  }

  closeCreateSubsection(): void {
    if (!this.isCreatingSubsection()) this.isCreateSubsectionOpen.set(false);
  }

  createSubsection(value: SectionFormValue): void {
    const parent = this.section();
    if (!parent || this.isCreatingSubsection()) return;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
      parentSectionId: parent.id,
    };
    this.isCreatingSubsection.set(true);
    this.subsectionCreateError.set('');
    this.service
      .createSection(parent.courseCohortId, payload)
      .pipe(finalize(() => this.isCreatingSubsection.set(false)))
      .subscribe({
        next: () => {
          this.isCreateSubsectionOpen.set(false);
          this.sectionsResource.reload();
        },
        error: () =>
          this.subsectionCreateError.set('No se pudo crear la subsección. Intentá nuevamente.'),
      });
  }

  openResourceUpload(section: SectionResponse): void {
    void this.router.navigate(
      ['/courses', section.courseCohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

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
