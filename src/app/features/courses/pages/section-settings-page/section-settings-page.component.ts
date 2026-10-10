import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { concatMap, finalize, Observable, of } from 'rxjs';

import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import {
  CourseSectionItem,
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { SectionResponse } from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionEditorComponent } from '../../ui/section-restriction-editor/section-restriction-editor.component';
import {
  SectionEditorValue,
  SectionSettingsEditorComponent,
} from '../../ui/section-settings-editor/section-settings-editor.component';

function settingsErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null && 'message' in body) {
    const message = body.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (error.status === 403) return 'No tenés permisos para modificar esta sección.';
  if (error.status === 404) return 'La sección ya no existe o no está activa.';
  if (error.status === 409) {
    return 'La sección fue modificada por otra persona. Recargá los datos e intentá nuevamente.';
  }
  if (error.status === 428) return 'Falta la versión de la sección. Recargá e intentá nuevamente.';
  return 'No se pudo guardar la configuración de la sección.';
}

/** Routed container for the complete section settings experience. */
@Component({
  selector: 'app-section-settings-page',
  standalone: true,
  imports: [
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
    SectionRestrictionEditorComponent,
    SectionSettingsEditorComponent,
  ],
  template: `
    <section class="settings-page">
      <generic-breadcrumb
        [items]="breadcrumbItems()"
        [showHome]="true"
        (homeClick)="goToCourses()"
        (itemClick)="navigateBreadcrumb($event)"
      />

      <header class="page-header">
        <div>
          <span class="eyebrow">{{ courseName() }}</span>
          <h1>Configuración de la sección</h1>
          @if (section(); as current) {
            <p>{{ current.title }}</p>
          }
        </div>
        <div class="header-actions">
          <generic-button variant="ghost" size="sm" (click)="goBack()">
            ← Volver a General
          </generic-button>
        </div>
      </header>

      @if (successMessage()) {
        <generic-callout tone="green" title="Configuración guardada">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }

      <main aria-live="polite">
        @if (resource.isLoading()) {
          <div class="state-container" aria-busy="true">
            <generic-spinner label="Cargando configuración de la sección..." />
          </div>
        } @else if (resource.error()) {
          <generic-callout tone="red" title="No se pudo cargar la sección">
            <p>Verificá que el backend esté disponible y volvé a intentar.</p>
            <div class="callout-actions">
              <generic-button variant="ghost" size="sm" (click)="resource.reload()">
                Reintentar
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="goBack()">Volver</generic-button>
            </div>
          </generic-callout>
        } @else if (section(); as current) {
          @if (canWrite()) {
            <app-section-settings-editor
              [section]="current"
              [saving]="isSaving()"
              [requestError]="saveError()"
              (saved)="save($event)"
              (cancelled)="goBack()"
            />
          } @else {
            <generic-callout tone="neutral" title="Configuración de solo lectura">
              <p>No tenés permisos para modificar la configuración de esta sección.</p>
            </generic-callout>
          }
        }
      </main>

      @if (section()) {
        <footer class="restrictions-footer">
          <div>
            <h2>Restricciones de acceso</h2>
            <p>Definí las condiciones que debe cumplir el estudiante para acceder a la sección.</p>
          </div>
          <generic-button variant="cyan" size="sm" (click)="openRestrictions()">
            <generic-icon name="lock" [size]="14" label="Restricciones" />
            Añadir restricción
          </generic-button>
        </footer>
      }

      @if (isRestrictionsOpen()) {
        @if (restrictionResource.isLoading()) {
          <div class="restriction-loading" aria-live="polite">
            <generic-spinner size="sm" label="Cargando restricciones..." />
          </div>
        } @else if (restrictionResource.error()) {
          <generic-callout tone="red" title="No se pudieron cargar las restricciones">
            <p>{{ restrictionLoadError() }}</p>
            <generic-button variant="ghost" size="sm" (click)="closeRestrictions()">
              Cerrar
            </generic-button>
          </generic-callout>
        } @else if (section(); as current) {
          <app-section-restriction-editor
            [sectionTitle]="current.title"
            [configuration]="currentRestrictions()"
            [availableGroups]="availableCohortGroups()"
            [groupsLoading]="groupListResource.isLoading()"
            [groupsError]="groupListError()"
            [availableSections]="availablePrerequisiteSections()"
            [sectionsLoading]="sectionListResource.isLoading()"
            [sectionsError]="sectionListError()"
            [readOnly]="!canWrite()"
            [saving]="isSavingRestrictions()"
            [requestError]="restrictionSaveError()"
            (saved)="saveRestrictions($event)"
            (cancelled)="closeRestrictions()"
          />
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .settings-page {
      display: grid;
      gap: 1.25rem;
    }
    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--tpi-border);
    }
    .page-header h1 {
      margin: 0.25rem 0;
      color: var(--tpi-text);
      font-family: var(--font-retro);
      font-size: clamp(1.35rem, 3vw, 2rem);
    }
    .page-header p,
    generic-callout p {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .eyebrow {
      color: var(--tpi-primary);
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .state-container {
      display: grid;
      min-height: 18rem;
      place-items: center;
    }
    .header-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .restriction-loading {
      display: grid;
      padding: 2rem;
      place-items: center;
    }
    .callout-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
    .restrictions-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .restrictions-footer h2 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 1rem;
    }
    .restrictions-footer p {
      margin: 0.35rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.82rem;
    }
    @media (max-width: 640px) {
      .page-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .header-actions {
        width: 100%;
      }
      .restrictions-footer {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionSettingsPageComponent {
  private readonly sectionsService = inject(SectionsService);
  private readonly restrictionService = inject(SectionRestrictionsService);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);

  readonly sectionId = input<string>();
  readonly resource = this.sectionsService.getSectionById(() => this.sectionId());
  readonly section = this.resource.value;
  readonly canWrite = this.facade.canWrite;
  readonly courseName = computed(() => {
    const cohort = this.facade.cohort();
    return cohort ? cohortDisplayName(cohort) : 'Curso';
  });
  readonly breadcrumbItems = computed<GenericBreadcrumbItem[]>(() => [
    { id: 'general', label: 'General', icon: 'folder' },
    { id: 'section', label: this.section()?.title ?? 'Sección', icon: 'scroll' },
    { id: 'settings', label: 'Configuración', icon: 'lock' },
  ]);
  readonly isSaving = signal(false);
  readonly saveError = signal('');
  readonly successMessage = signal('');
  readonly isRestrictionsOpen = signal(false);
  readonly isSavingRestrictions = signal(false);
  readonly restrictionSaveError = signal('');
  readonly emptyRestrictions = EMPTY_SECTION_RESTRICTIONS;
  /** Last configuration confirmed by the restrictions API for this section. */
  readonly persistedRestrictions = signal<SectionRestrictionConfiguration | null>(null);
  readonly restrictionResource = this.restrictionService.restrictions(() =>
    this.isRestrictionsOpen() ? this.sectionId() : undefined,
  );
  readonly currentRestrictions = computed<SectionRestrictionConfiguration>(
    () =>
      this.persistedRestrictions() ?? this.restrictionResource.value() ?? this.emptyRestrictions,
  );
  readonly sectionListResource = this.restrictionService.listSections(() =>
    this.isRestrictionsOpen() ? this.section()?.courseCohortId : undefined,
  );
  readonly groupListResource = this.cohortGroupsService.listGroups(() =>
    this.isRestrictionsOpen() ? this.section()?.courseCohortId : undefined,
  );
  readonly availableCohortGroups = computed(() => this.groupListResource.value() ?? []);
  readonly groupListError = computed(() => {
    const error = this.groupListResource.error();
    return error
      ? 'No se pudieron cargar las comisiones disponibles. Reintentá abriendo nuevamente el editor.'
      : '';
  });
  readonly availablePrerequisiteSections = computed<readonly CourseSectionItem[]>(() => {
    const currentSectionId = this.sectionId();
    return (this.sectionListResource.value()?.content ?? []).filter(
      candidate => candidate.isActive && candidate.id !== currentSectionId,
    );
  });
  readonly sectionListError = computed(() => {
    const error = this.sectionListResource.error();
    return error
      ? 'No se pudieron cargar las secciones disponibles. Reintentá abriendo nuevamente el editor.'
      : '';
  });
  readonly restrictionLoadError = computed(() => {
    const error = this.restrictionResource.error();
    return error instanceof HttpErrorResponse
      ? settingsErrorMessage(error)
      : 'No se pudo conectar con el servicio de restricciones.';
  });

  save(value: SectionEditorValue): void {
    const section = this.section();
    if (!section || !this.canWrite() || this.isSaving()) return;

    this.isSaving.set(true);
    this.saveError.set('');
    this.successMessage.set('');
    const coreChanged =
      value.title !== section.title ||
      value.description !== (section.description ?? '') ||
      value.isVisible !== section.isVisible;
    const section$: Observable<SectionResponse> = coreChanged
      ? this.sectionsService.updateSection(section.id, {
          title: value.title,
          description: value.description,
          isVisible: value.isVisible,
        })
      : of(section);

    section$
      .pipe(
        concatMap(updatedSection =>
          this.sectionsService.replaceSectionSettings(
            section.id,
            updatedSection.settings.revision,
            value.settings,
          ),
        ),
        finalize(() => this.isSaving.set(false)),
      )
      .subscribe({
        next: () => {
          this.goBack();
        },
        error: (error: HttpErrorResponse) => this.saveError.set(settingsErrorMessage(error)),
      });
  }

  navigateBreadcrumb(item: GenericBreadcrumbItem): void {
    if (item.id === 'general') this.goBack();
  }

  openRestrictions(): void {
    this.restrictionSaveError.set('');
    this.isRestrictionsOpen.set(true);
  }

  closeRestrictions(): void {
    if (this.isSavingRestrictions()) return;
    this.isRestrictionsOpen.set(false);
    this.restrictionSaveError.set('');
  }

  saveRestrictions(configuration: SectionRestrictionConfiguration): void {
    const sectionId = this.sectionId();
    if (!sectionId || !this.canWrite() || this.isSavingRestrictions()) return;
    this.isSavingRestrictions.set(true);
    this.restrictionSaveError.set('');
    this.restrictionService
      .replaceRestrictions(sectionId, configuration)
      .pipe(finalize(() => this.isSavingRestrictions.set(false)))
      .subscribe({
        next: persistedConfiguration => {
          this.persistedRestrictions.set(persistedConfiguration);
          this.isRestrictionsOpen.set(false);
          this.successMessage.set('Las restricciones de acceso se guardaron correctamente.');
        },
        error: (error: HttpErrorResponse) =>
          this.restrictionSaveError.set(settingsErrorMessage(error)),
      });
  }

  goBack(): void {
    const cohortId = this.facade.cohort()?.id ?? this.section()?.courseCohortId;
    void this.router.navigate(cohortId ? ['/courses', cohortId, 'general'] : ['/courses']);
  }

  goToCourses(): void {
    void this.router.navigate(['/courses']);
  }
}
