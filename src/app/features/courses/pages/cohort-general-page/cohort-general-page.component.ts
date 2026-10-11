import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { catchError, finalize, forkJoin, map, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericEmptyState,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { LoggerService } from '../../../../core/logger/logger.service';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  RestrictionCondition,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import {
  InviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionDisplayStyle,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { SectionsService } from '../../data-access/sections.service';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { CohortStaffListComponent } from '../../ui/cohort-staff-list/cohort-staff-list.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import {
  SectionReorderEvent,
  SectionReorderListComponent,
} from '../../ui/section-reorder-list/section-reorder-list.component';
import { SectionResourcesContainerComponent } from './section-resources-container.component';

function requestErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null) {
    if ('message' in body && typeof body.message === 'string') return body.message;
    if ('detail' in body && typeof body.detail === 'string') return body.detail;
  }
  if (error.status === 403) return 'No tenés permisos para modificar esta sección.';
  if (error.status === 404) return 'La sección ya no existe o no está activa.';
  if (error.status === 409) {
    return 'La sección fue modificada por otra persona. Cerrá el editor, recargá e intentá nuevamente.';
  }
  if (error.status === 428) return 'Falta la versión de la sección. Recargá e intentá nuevamente.';
  return fallback;
}

function professorAssignmentErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const code =
    typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
      ? body.code
      : '';
  if (code === 'CONFLICT') return 'El usuario ya está asignado como profesor de esta cohorte.';
  if (code === 'NOT_FOUND') return 'La cohorte no existe o no está activa.';
  if (code === 'FORBIDDEN' || code === 'ACCESS_DENIED')
    return 'No tenés permisos de gestor para realizar esta asignación.';
  return requestErrorMessage(error, 'Revisá que el backend esté activo.');
}

/** Professor overview with a temporary section UI and real restriction persistence. */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    CohortStaffListComponent,
    ProfessorAssignmentModalComponent,
    ExternalGroupsPanelComponent,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    SectionResourcesContainerComponent,
    SectionReorderListComponent,
  ],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      <div class="course-banner">
        <div class="banner-title-row">
          <div>
            <span class="eyebrow">Aula virtual</span>
            <h2>{{ courseBaseName() }}</h2>
          </div>
          <generic-badge [tone]="canWrite() ? 'green' : 'neutral'" appearance="solid" size="sm">
            {{ roleLabel() }}
          </generic-badge>
          @if (isGestor() && cohortId()) {
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="isSubmitting()"
              (click)="openAssignModal()"
            >
              Asignar profesores
            </generic-button>
          }
          @if (cohortId()) {
            <generic-button variant="gold" size="sm" (click)="openMarketplace()">
              Gestionar vitrina
            </generic-button>
          }
        </div>
        <p class="banner-subtitle">
          Organizá los bloques del curso y definí quién puede acceder y en qué momento.
        </p>
      </div>

      <app-external-groups-panel [courseId]="courseBaseId() ?? ''" [canConfigure]="canWrite()" />

      @if (assignmentError()) {
        <generic-callout tone="red" title="No se pudo asignar el profesor">
          <p>{{ assignmentError() }}</p>
        </generic-callout>
      }
      @if (assignedName()) {
        <generic-callout tone="green" title="Profesor asignado">
          <p>{{ assignedName() }} se asignó correctamente a la cohorte.</p>
        </generic-callout>
      }
      @if (sectionSuccess()) {
        <generic-callout tone="green" title="Cambios guardados">
          <p>{{ sectionSuccess() }}</p>
        </generic-callout>
      }

      @if (isGestor()) {
        <app-cohort-staff-list
          [members]="roster().data"
          [candidates]="candidates()"
          [loading]="rosterResource.isLoading()"
          [error]="rosterError()"
        />
      }

      <section class="sections-workspace" aria-labelledby="sections-title">
        <header class="workspace-header">
          <div class="workspace-title">
            <span class="title-icon">
              <generic-icon name="folder" [size]="20" />
            </span>
            <div>
              <h3 id="sections-title">Contenido del curso</h3>
              <p>Secciones ordenadas como las verá el equipo docente.</p>
            </div>
          </div>
          @if (canWrite()) {
            <div class="workspace-actions">
              @if (isReorderMode()) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="isReordering()"
                  (click)="exitReorder()"
                >
                  Salir de ordenar
                </generic-button>
              } @else {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="sections().length === 0 || hasSubsections()"
                  (click)="enterReorder()"
                >
                  Ordenar
                </generic-button>
                <generic-button variant="primary" size="sm" (click)="openCreateSection()">
                  Nueva sección
                </generic-button>
              }
            </div>
          }
        </header>

        @if (sectionActionError()) {
          <div class="workspace-message">
            <generic-callout tone="red" title="No se pudo completar la acción">
              <p>{{ sectionActionError() }}</p>
            </generic-callout>
          </div>
        }
        <p class="sr-only" role="status" aria-live="polite">{{ sectionStatus() }}</p>

        @if (sectionsResource.isLoading()) {
          <div class="loading-state">
            <generic-spinner label="Cargando secciones del curso..." />
          </div>
        } @else if (sectionsResource.error()) {
          <div class="workspace-message">
            <generic-callout tone="red" title="No se pudieron cargar las secciones">
              <p>Verificá que el backend esté disponible y volvé a intentar.</p>
              <generic-button variant="ghost" size="sm" (click)="sectionsResource.reload()">
                Reintentar
              </generic-button>
            </generic-callout>
          </div>
        } @else if (isReorderMode()) {
          <div class="reorder-panel">
            <p>Reordená con los botones o arrastrando. Cada movimiento se guarda en el backend.</p>
            @if (reorderError()) {
              <generic-callout tone="red" title="No se pudo reordenar">
                <p>{{ reorderError() }}</p>
              </generic-callout>
            }
            @if (isLoadingOrder()) {
              <div class="loading-state"><generic-spinner label="Cargando el orden..." /></div>
            } @else {
              <app-section-reorder-list
                [sections]="orderedSections()"
                [busy]="isReordering()"
                (reorder)="onReorder($event)"
              />
            }
          </div>
        } @else if (sections().length === 0) {
          <generic-empty-state
            title="Todavía no hay secciones"
            description="Creá la primera sección para organizar el contenido de esta cohorte."
          >
            @if (canWrite()) {
              <generic-button action variant="primary" size="sm" (click)="openCreateSection()">
                Nueva sección
              </generic-button>
            }
          </generic-empty-state>
        } @else {
          <div class="section-list">
            @for (section of sections(); track section.id; let position = $index) {
              <article
                class="section-card"
                [class.compact]="section.settings.presentation.displayStyle === 'COMPACT'"
                [class.banner]="section.settings.presentation.displayStyle === 'BANNER'"
                [style.--section-accent]="section.settings.presentation.accentColor"
              >
                <details class="section-disclosure">
                  <summary class="section-summary">
                    <span class="section-index" aria-hidden="true">
                      {{ (position + 1).toString().padStart(2, '0') }}
                    </span>
                    <div class="section-summary-copy">
                      <span class="section-heading">
                        <span class="section-title">{{ section.title }}</span>
                        <generic-badge [tone]="section.isVisible ? 'green' : 'neutral'" size="sm">
                          {{ section.isVisible ? 'Visible' : 'Oculta' }}
                        </generic-badge>
                        @if (!section.settings.navigation.displayInCourseIndex) {
                          <generic-badge tone="gold" appearance="outline" size="sm">
                            Fuera del índice
                          </generic-badge>
                        }
                      </span>
                      <span
                        class="section-description"
                        [innerHTML]="section.description || 'Sin descripción.'"
                      ></span>
                      @if (canViewRestrictions() && restrictionSummaries(section).length > 0) {
                        <section
                          class="section-restrictions"
                          [attr.aria-label]="'Restricciones de ' + section.title"
                        >
                          <span class="restriction-heading">
                            <generic-icon name="lock" [size]="16" />
                            Restricciones de acceso
                          </span>
                          <ul>
                            @for (summary of restrictionSummaries(section); track summary) {
                              <li>
                                <generic-icon name="lock" [size]="14" />
                                <span>{{ summary }}</span>
                              </li>
                            }
                          </ul>
                        </section>
                      }
                    </div>
                    <span class="section-chevron" aria-hidden="true">⌄</span>
                  </summary>

                  <div class="section-expanded">
                    <div class="section-body">
                      <div class="section-heading section-statuses">
                        <span class="section-index" aria-hidden="true">
                          {{ (position + 1).toString().padStart(2, '0') }}
                        </span>
                        <generic-badge [tone]="section.isVisible ? 'green' : 'neutral'" size="sm">
                          {{ section.isVisible ? 'Visible' : 'Oculta' }}
                        </generic-badge>
                        @if (!section.settings.navigation.displayInCourseIndex) {
                          <generic-badge tone="gold" appearance="outline" size="sm">
                            Fuera del Ã­ndice
                          </generic-badge>
                        }
                      </div>
                      @if (canViewRestrictions() && restrictionSummaries(section).length > 0) {
                        <section
                          class="section-restrictions"
                          [attr.aria-label]="'Restricciones de ' + section.title"
                        >
                          <span class="restriction-heading">
                            <generic-icon name="lock" [size]="16" />
                            Restricciones de acceso
                          </span>
                          <ul>
                            @for (summary of restrictionSummaries(section); track summary) {
                              <li>
                                <generic-icon name="lock" [size]="14" />
                                <span>{{ summary }}</span>
                              </li>
                            }
                          </ul>
                        </section>
                      }
                      @if (section.settings.content.html) {
                        @if (section.settings.content.format === 'HTML') {
                          <div
                            class="section-content rich-content"
                            [innerHTML]="section.settings.content.html"
                          ></div>
                        } @else {
                          <p class="section-content plain-text">
                            {{ section.settings.content.html }}
                          </p>
                        }
                      }
                      <app-section-resources-container
                        [courseCohortId]="section.courseCohortId"
                        [courseSectionId]="section.id"
                      />
                      <div class="section-meta">
                        @if (section.settings.presentation.showActivityCount) {
                          <span>{{ section.activeActivityCount }} actividades</span>
                        }
                        <span>
                          Formato
                          {{ displayStyleLabel(section.settings.presentation.displayStyle) }}
                        </span>
                        <span>
                          {{
                            section.settings.navigation.openMode === 'INLINE'
                              ? 'En el curso'
                              : 'Página separada'
                          }}
                        </span>
                        @if (section.settings.studentExperience.showProgress) {
                          <span>Progreso visible</span>
                        }
                        @if (section.settings.studentExperience.showCompletion) {
                          <span>Finalización visible</span>
                        }
                      </div>
                      @if (canWrite()) {
                        <div class="content-actions">
                          <generic-dropdown
                            label="+ Añadir contenido"
                            [items]="contentActionItems(true)"
                            (itemSelect)="handleSectionAction(section, $event)"
                          />
                        </div>
                      }
                      @if (subsectionsFor(section.id).length > 0) {
                        <section
                          class="subsections"
                          [attr.aria-label]="'Subsecciones de ' + section.title"
                        >
                          <h4>Subsecciones</h4>
                          <div class="subsection-list">
                            @for (subsection of subsectionsFor(section.id); track subsection.id) {
                              <details class="subsection-card">
                                <div class="subsection-statuses">
                                  <generic-badge
                                    [tone]="subsection.isVisible ? 'green' : 'neutral'"
                                    size="sm"
                                  >
                                    {{ subsection.isVisible ? 'Visible' : 'Oculta' }}
                                  </generic-badge>
                                </div>
                                @if (
                                  canViewRestrictions() &&
                                  restrictionSummaries(subsection).length > 0
                                ) {
                                  <section
                                    class="section-restrictions"
                                    [attr.aria-label]="'Restricciones de ' + subsection.title"
                                  >
                                    <span class="restriction-heading">
                                      <generic-icon name="lock" [size]="16" />
                                      Restricciones de acceso
                                    </span>
                                    <ul>
                                      @for (
                                        summary of restrictionSummaries(subsection);
                                        track summary
                                      ) {
                                        <li>
                                          <generic-icon name="lock" [size]="14" />
                                          <span>{{ summary }}</span>
                                        </li>
                                      }
                                    </ul>
                                  </section>
                                }
                                <summary class="subsection-header">
                                  <span class="subsection-icon" aria-hidden="true">
                                    <generic-icon name="book" [size]="18" />
                                  </span>
                                  <div class="subsection-copy">
                                    <div class="subsection-heading">
                                      <h5>{{ subsection.title }}</h5>
                                      <generic-badge
                                        [tone]="subsection.isVisible ? 'green' : 'neutral'"
                                        size="sm"
                                      >
                                        {{ subsection.isVisible ? 'Visible' : 'Oculta' }}
                                      </generic-badge>
                                    </div>
                                    @if (subsection.description) {
                                      <div [innerHTML]="subsection.description"></div>
                                    }
                                    @if (
                                      canViewRestrictions() &&
                                      restrictionSummaries(subsection).length > 0
                                    ) {
                                      <section
                                        class="section-restrictions"
                                        [attr.aria-label]="'Restricciones de ' + subsection.title"
                                      >
                                        <span class="restriction-heading">
                                          <generic-icon
                                            name="lock"
                                            [size]="16"
                                            label="Restricciones"
                                          />
                                          Restricciones de acceso
                                        </span>
                                        <ul>
                                          @for (
                                            summary of restrictionSummaries(subsection);
                                            track summary
                                          ) {
                                            <li>
                                              <generic-icon
                                                name="lock"
                                                [size]="14"
                                                label="Bloqueada"
                                              />
                                              <span>{{ summary }}</span>
                                            </li>
                                          }
                                        </ul>
                                      </section>
                                    }
                                  </div>
                                  @if (canWrite()) {
                                    <generic-dropdown
                                      label="•••"
                                      align="right"
                                      [items]="sectionActionItems(subsection)"
                                      (itemSelect)="handleSectionAction(subsection, $event)"
                                    >
                                      <span class="sr-only">
                                        Acciones de la subsección {{ subsection.title }}
                                      </span>
                                    </generic-dropdown>
                                  }
                                </summary>
                                <app-section-resources-container
                                  [courseCohortId]="subsection.courseCohortId"
                                  [courseSectionId]="subsection.id"
                                />
                                @if (canWrite()) {
                                  <div class="content-actions subsection-actions">
                                    <generic-dropdown
                                      label="+ Añadir contenido"
                                      [items]="contentActionItems(false)"
                                      (itemSelect)="handleSectionAction(subsection, $event)"
                                    />
                                  </div>
                                }
                              </details>
                            }
                          </div>
                        </section>
                      }
                    </div>
                  </div>
                </details>
                @if (canWrite()) {
                  <div class="section-menu-slot">
                    <generic-dropdown
                      label="•••"
                      align="right"
                      [items]="sectionActionItems(section)"
                      (itemSelect)="handleSectionAction(section, $event)"
                    >
                      <span class="sr-only">Acciones de la sección {{ section.title }}</span>
                    </generic-dropdown>
                  </div>
                }
              </article>
            }
          </div>
        }
      </section>
    </section>

    @if (isCreateSectionOpen()) {
      <app-section-form-modal
        mode="create"
        [entityKind]="subsectionParent() ? 'subsection' : 'section'"
        [submitting]="isCreatingSection()"
        [requestError]="sectionCreateError()"
        (submitted)="createSection($event)"
        (cancelled)="closeCreateSection()"
      />
    }
    @if (deleteSectionTarget(); as section) {
      <app-section-delete-confirm-modal
        [section]="section"
        [submitting]="isDeletingSection()"
        [error]="sectionDeleteError()"
        (confirmed)="confirmSectionDelete()"
        (cancelled)="cancelSectionDelete()"
      />
    }
    @if (isAssignModalOpen()) {
      <app-professor-assignment-modal
        [candidates]="candidates()"
        [assignedIds]="assignedIds()"
        [submitting]="isSubmitting()"
        [requestError]="assignmentError()"
        (submitted)="assignProfessor($event)"
        (cancelled)="closeAssignModal()"
      />
    }
  `,
  styles: `
    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .course-banner,
    .sections-workspace {
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
    }
    .course-banner {
      padding: 1.5rem;
      border-left: 5px solid var(--tpi-secondary);
    }
    .banner-title-row,
    .workspace-header,
    .workspace-title,
    .section-heading,
    .section-meta {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .banner-title-row h2 {
      margin: 0.2rem 0 0;
      color: var(--tpi-text);
      font-size: clamp(1.35rem, 3vw, 1.8rem);
    }
    .banner-title-row > generic-badge {
      margin-left: auto;
    }
    .eyebrow {
      color: var(--tpi-secondary);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .banner-subtitle {
      margin: 0.75rem 0 0;
      color: var(--tpi-text-secondary);
    }
    .workspace-header {
      justify-content: space-between;
      padding: 1.15rem 1.25rem;
      border-bottom: 1px solid var(--tpi-border);
      background: color-mix(in srgb, var(--tpi-text) 6%, var(--tpi-surface));
    }
    .workspace-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .workspace-message,
    .reorder-panel {
      padding: 1rem 1.25rem;
    }
    .sections-workspace > generic-empty-state {
      display: block;
      padding: 1rem 1.25rem;
    }
    .workspace-message p,
    .reorder-panel p {
      margin: 0;
    }
    .reorder-panel {
      display: grid;
      gap: 1rem;
    }
    .reorder-panel > p {
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .workspace-title h3 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 1.05rem;
    }
    .workspace-title p {
      margin: 0.2rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.82rem;
    }
    .title-icon {
      display: grid;
      place-items: center;
      width: 2.35rem;
      height: 2.35rem;
      border-radius: 8px;
      color: var(--tpi-secondary);
      background: color-mix(in srgb, var(--tpi-secondary) 14%, transparent);
    }
    .loading-state {
      display: grid;
      place-items: center;
      padding: 3rem;
    }
    .section-list {
      display: flex;
      flex-direction: column;
      padding: 0.75rem;
      gap: 0.65rem;
    }
    .section-card {
      --section-accent: var(--tpi-secondary);
      position: relative;
      border: 1px solid var(--tpi-border);
      border-left: 5px solid var(--section-accent);
      border-radius: 9px;
      background: var(--tpi-bg);
      overflow: visible;
    }
    .section-card:focus-within {
      z-index: 10;
    }
    .section-card.banner {
      background: linear-gradient(
        100deg,
        color-mix(in srgb, var(--section-accent) 10%, var(--tpi-bg)),
        var(--tpi-bg)
      );
    }
    .section-card.compact .section-summary,
    .section-card.compact .section-expanded {
      padding-block: 0.8rem;
    }
    .section-disclosure {
      min-width: 0;
    }
    .section-body > .section-statuses,
    .section-body > .section-restrictions,
    .subsection-card > .subsection-statuses,
    .subsection-card > .section-restrictions {
      display: none;
    }
    .section-disclosure[open] > .section-summary .section-restrictions,
    .subsection-card[open] > .subsection-header .section-restrictions {
      display: none;
    }
    .section-summary {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 1rem;
      padding: 1.1rem 5.75rem 1.1rem 1.1rem;
      cursor: pointer;
      list-style: none;
    }
    .section-summary::-webkit-details-marker {
      display: none;
    }
    .section-summary:focus-visible {
      outline: 2px solid var(--section-accent);
      outline-offset: -3px;
    }
    .section-summary-copy {
      min-width: 0;
    }
    .section-chevron {
      color: var(--tpi-text-secondary);
      font-size: 1.25rem;
      line-height: 1;
    }
    .section-disclosure[open] .section-chevron {
      transform: rotate(180deg);
    }
    .section-expanded {
      padding: 1rem 1.1rem 1.1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .section-index {
      color: var(--section-accent);
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding-top: 0.2rem;
    }
    .section-heading {
      flex-wrap: wrap;
    }
    .section-title {
      color: var(--tpi-text);
      font-size: clamp(1.35rem, 1.2rem + 0.45vw, 1.6rem);
      font-weight: 700;
      line-height: 1.2;
    }
    .section-description,
    .section-content {
      color: var(--tpi-text-secondary);
      line-height: 1.45;
    }
    .section-description {
      display: block;
      margin-top: 0.45rem;
    }
    .section-content {
      margin: 0;
      color: var(--tpi-text);
    }
    .section-content.plain-text {
      white-space: pre-wrap;
    }
    .section-meta {
      margin-top: 0.75rem;
      color: var(--tpi-text-secondary);
      font-size: 0.73rem;
    }
    .content-actions {
      display: flex;
      justify-content: center;
      margin-top: 1rem;
    }
    .subsections {
      display: grid;
      gap: 0.75rem;
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .subsections h4 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 0.9rem;
    }
    .subsection-list {
      display: grid;
      gap: 0.75rem;
    }
    .subsection-card {
      display: grid;
      gap: 0.75rem;
      padding: 0.9rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .subsection-header {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 0.75rem;
    }
    .subsection-icon {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: 6px;
      color: var(--section-accent);
      background: color-mix(in srgb, var(--section-accent) 12%, transparent);
    }
    .subsection-copy {
      min-width: 0;
    }
    .subsection-heading {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .subsection-heading h5,
    .subsection-copy p {
      margin: 0;
    }
    .subsection-heading h5 {
      color: var(--tpi-text);
      font-size: 1.3rem;
      line-height: 1.25;
    }
    .subsection-copy p {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
      line-height: 1.45;
    }
    .subsection-actions {
      justify-content: flex-start;
      margin-top: 0;
    }
    .section-menu-slot {
      position: absolute;
      top: 0.7rem;
      right: 0.7rem;
      z-index: 5;
    }
    @media (max-width: 560px) {
      .banner-title-row,
      .workspace-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .banner-title-row > generic-badge {
        margin-left: 0;
      }
      .section-summary {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .section-index {
        display: none;
      }
      .subsection-header {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .subsection-header > generic-dropdown {
        grid-column: 1 / -1;
        justify-self: end;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService);
  private readonly facade = inject(CohortContextFacade);
  private readonly coursesService = inject(CoursesService);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  private readonly restrictionsService = inject(SectionRestrictionsService);
  private readonly sectionsService = inject(SectionsService);
  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly roleLabel = this.facade.roleLabel;
  readonly courseBaseName = computed(() => {
    const cohort = this.cohort();
    return cohort ? cohortDisplayName(cohort) : 'Curso';
  });

  /** Whether the authenticated professor is a gestor and can assign professors. */
  readonly isGestor = computed(() => {
    const membershipRole = this.facade.membership()?.role;
    if (membershipRole === 'GESTOR') {
      return true;
    }
    return this.cohort()?.professorRole === 'GESTOR';
  });

  /** Identifier of the active cohort, derived from the shared cohort context. */
  readonly cohortId = computed(() => this.cohort()?.id);
  readonly courseBaseId = computed(() => this.cohort()?.courseBaseId);

  /** Restriction summaries are visible only to the teaching staff, never students. */
  readonly canViewRestrictions = computed(() => {
    const role = this.facade.membership()?.role ?? this.cohort()?.professorRole;
    return role === 'GESTOR' || role === 'PROFESSOR' || role === 'PROFESSOR_READ_ONLY';
  });

  /**
   * Reactive roster of professors already assigned to the cohort, fetched
   * declaratively through httpResource (query) keyed by the active cohort id.
   * Only requested for gestors, the only role the backend allows to list it.
   */
  readonly rosterResource = this.coursesService.listCourseCohortProfessors(() =>
    this.isGestor() ? this.cohortId() : undefined,
  );

  readonly rosterError = computed(() =>
    this.rosterResource.error()
      ? 'Revisá que el backend esté activo y volvé a intentar en unos minutos.'
      : '',
  );

  /** Roster adapted to the repository standard PaginatedResponse contract. */
  readonly roster = computed(() =>
    toCourseCohortProfessorsPaginatedResponse(this.rosterResource.value()),
  );
  readonly assignedIds = computed(() => this.roster().data.map(professor => professor.professorId));
  /** Candidate users to assign as professors, fetched from User microservice. */
  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmitting = signal(false);
  readonly assignmentError = signal('');
  readonly assignedName = signal('');
  private readonly sectionPageSize = SECTIONS_PAGE_SIZE;
  readonly sectionsResource = this.sectionsService.listCohortSections(
    () => this.cohortId(),
    () => 0,
    () => this.sectionPageSize,
  );
  readonly allSections = computed<SectionResponse[]>(() => {
    if (this.sectionsResource.error()) return [];
    return this.sectionsResource.value()?.content ?? [];
  });
  readonly sections = computed<SectionResponse[]>(() =>
    this.allSections()
      .filter(section => !section.parentSectionId)
      .sort((left, right) => left.orderIndex - right.orderIndex),
  );
  private readonly subsectionsByParent = computed(() => {
    const grouped = new Map<string, SectionResponse[]>();
    for (const section of this.allSections()) {
      if (!section.parentSectionId) continue;
      const siblings = grouped.get(section.parentSectionId) ?? [];
      siblings.push(section);
      grouped.set(section.parentSectionId, siblings);
    }
    for (const siblings of grouped.values()) {
      siblings.sort((left, right) => left.orderIndex - right.orderIndex);
    }
    return grouped;
  });
  readonly hasSubsections = computed(() => this.subsectionsByParent().size > 0);
  readonly groupsResource = this.cohortGroupsService.listGroups(() =>
    this.canViewRestrictions() ? this.cohortId() : undefined,
  );
  readonly restrictionConfigurations = signal<Record<string, SectionRestrictionConfiguration>>({});
  private readonly groupNames = computed(
    () => new Map((this.groupsResource.value() ?? []).map(group => [group.id, group.name])),
  );
  readonly sectionSuccess = signal('');
  readonly sectionActionError = signal('');
  readonly sectionStatus = signal('');
  readonly isCreateSectionOpen = signal(false);
  readonly isCreatingSection = signal(false);
  readonly sectionCreateError = signal('');
  readonly subsectionParent = signal<SectionResponse | null>(null);
  readonly mutatingSectionId = signal<string | null>(null);
  readonly deleteSectionTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly sectionDeleteError = signal('');
  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');
  constructor() {
    effect(() => {
      this.cohortId();
      this.isReorderMode.set(false);
      this.orderedSections.set([]);
    });

    effect(() => {
      const allSections = this.allSections();
      const rootIds = new Set(
        allSections.filter(section => !section.parentSectionId).map(section => section.id),
      );
      const orphanIds = allSections
        .filter(section => section.parentSectionId && !rootIds.has(section.parentSectionId))
        .map(section => section.id);
      if (orphanIds.length > 0) {
        this.logger.warn('Course subsections were omitted because their parent was not loaded', {
          orphanSectionIds: orphanIds,
          cohortId: this.cohortId(),
        });
      }
    });

    effect(onCleanup => {
      // Restrictions can belong to root sections or to their subsections.
      // The API returns both levels in the flat section collection, so load
      // the configuration for every loaded section instead of roots only.
      const sections = this.allSections();
      const canViewRestrictions = this.canViewRestrictions();
      this.restrictionConfigurations.set({});

      if (!canViewRestrictions || sections.length === 0) return;

      const subscription = forkJoin(
        sections.map(section =>
          this.restrictionsService.getRestrictions(section.id).pipe(
            map(configuration => ({ sectionId: section.id, configuration })),
            // A missing configuration for one section must not hide the course content.
            catchError(() => of({ sectionId: section.id, configuration: null })),
          ),
        ),
      ).subscribe(results => {
        this.restrictionConfigurations.set(
          Object.fromEntries(
            results.flatMap(result =>
              result.configuration ? [[result.sectionId, result.configuration] as const] : [],
            ),
          ),
        );
      });

      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Human-readable summaries shown in the section card without entering configuration. */
  restrictionSummaries(section: SectionResponse): string[] {
    const configuration = this.restrictionConfigurations()[section.id];
    if (!configuration) return [];

    return configuration.conditions.flatMap(condition => this.restrictionSummary(condition));
  }

  private restrictionSummary(condition: RestrictionCondition): string[] {
    if (condition.type === 'GROUP' && condition.cohortGroupId) {
      const groupName = this.groupNames().get(condition.cohortGroupId) ?? 'grupo eliminado';
      return [`Bloqueada para quienes no pertenezcan al grupo ${groupName}.`];
    }

    if (condition.type === 'SECTION_COMPLETED' && condition.requiredSectionId) {
      const sectionName =
        this.allSections().find(section => section.id === condition.requiredSectionId)?.title ??
        'la sección indicada';
      return [`Bloqueada hasta que el alumno complete ${sectionName}.`];
    }

    if (condition.type === 'DATE') {
      const from = condition.from ? this.formatRestrictionDate(condition.from) : '';
      const until = condition.until ? this.formatRestrictionDate(condition.until) : '';
      if (from && until)
        return [`Bloqueada hasta el ${from} y no disponible después del ${until}.`];
      if (from) return [`Bloqueada hasta el ${from}.`];
      if (until) return [`No disponible después del ${until}.`];
    }

    return [];
  }

  private formatRestrictionDate(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  displayStyleLabel(style: SectionDisplayStyle): string {
    return style === 'BANNER' ? 'banner' : style === 'COMPACT' ? 'compacto' : 'tarjeta';
  }

  /** Returns the direct children of one root section in sibling order. */
  subsectionsFor(sectionId: string): readonly SectionResponse[] {
    return this.subsectionsByParent().get(sectionId) ?? [];
  }

  contentActionItems(canAddSubsection: boolean): GenericMenuItem[] {
    return [
      { id: 'add-resource', label: 'Actividad o recurso' },
      ...(canAddSubsection ? [{ id: 'add-subsection', label: 'Subsección' }] : []),
    ];
  }

  sectionActionItems(section: SectionResponse): GenericMenuItem[] {
    const disabled = this.mutatingSectionId() === section.id;
    return [
      { id: 'view', label: 'Ver', disabled },
      { id: 'settings', label: '⚙\u00a0Configuración', disabled },
      { id: 'visibility', label: section.isVisible ? 'Ocultar' : 'Mostrar', disabled },
      { id: 'delete', label: 'Dar de baja', disabled, danger: true },
    ];
  }

  handleSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'view') {
      this.openSectionView(section);
      return;
    }
    if (item.id === 'add-resource') {
      this.openSectionResources(section);
      return;
    }
    if (item.id === 'add-subsection') {
      this.openCreateSubsection(section);
      return;
    }
    if (item.id === 'settings') {
      this.openSectionSettings(section);
      return;
    }
    if (item.id === 'visibility') {
      this.toggleSectionVisibility(section);
      return;
    }
    if (item.id === 'delete') {
      this.requestSectionDelete(section);
    }
  }

  openCreateSection(): void {
    this.sectionCreateError.set('');
    this.subsectionParent.set(null);
    this.isCreateSectionOpen.set(true);
  }

  openCreateSubsection(parent: SectionResponse): void {
    if (parent.parentSectionId) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(parent);
    this.isCreateSectionOpen.set(true);
  }

  closeCreateSection(): void {
    if (!this.isCreatingSection()) {
      this.isCreateSectionOpen.set(false);
      this.subsectionParent.set(null);
    }
  }

  createSection(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.isCreatingSection()) return;
    const parentSectionId = this.subsectionParent()?.id;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
      ...(parentSectionId ? { parentSectionId } : {}),
    };
    this.isCreatingSection.set(true);
    this.sectionCreateError.set('');
    this.sectionsService
      .createSection(cohortId, payload)
      .pipe(finalize(() => this.isCreatingSection.set(false)))
      .subscribe({
        next: section => {
          this.isCreateSectionOpen.set(false);
          const entity = section.parentSectionId ? 'subsección' : 'sección';
          this.subsectionParent.set(null);
          this.sectionSuccess.set(`La ${entity} “${section.title}” se creó correctamente.`);
          this.sectionStatus.set(`Se creó la ${entity} ${section.title}.`);
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionCreateError.set(
            requestErrorMessage(error, 'No se pudo crear la sección. Intentá nuevamente.'),
          ),
      });
  }

  openSectionSettings(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate([
      '/courses',
      cohortId,
      'general',
      'sections',
      section.id,
      'settings',
    ]);
  }

  openSectionView(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
  }

  openSectionResources(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(
      ['/courses', cohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  toggleSectionVisibility(section: SectionResponse): void {
    if (this.mutatingSectionId()) return;
    const isVisible = !section.isVisible;
    const payload: UpdateSectionRequest = {
      title: section.title,
      description: section.description,
      isVisible,
    };
    this.mutatingSectionId.set(section.id);
    this.sectionActionError.set('');
    this.sectionsService
      .updateSection(section.id, payload)
      .pipe(finalize(() => this.mutatingSectionId.set(null)))
      .subscribe({
        next: () => {
          this.sectionStatus.set(
            `Sección ${section.title} ${isVisible ? 'visible' : 'oculta'} para estudiantes.`,
          );
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionActionError.set(
            requestErrorMessage(error, 'No se pudo cambiar la visibilidad de la sección.'),
          ),
      });
  }

  requestSectionDelete(section: SectionResponse): void {
    this.sectionDeleteError.set('');
    this.deleteSectionTarget.set(section);
  }

  cancelSectionDelete(): void {
    if (!this.isDeletingSection()) this.deleteSectionTarget.set(null);
  }

  confirmSectionDelete(): void {
    const section = this.deleteSectionTarget();
    if (!section || this.isDeletingSection()) return;
    this.isDeletingSection.set(true);
    this.sectionDeleteError.set('');
    this.sectionsService
      .deleteSection(section.id)
      .pipe(finalize(() => this.isDeletingSection.set(false)))
      .subscribe({
        next: () => {
          this.deleteSectionTarget.set(null);
          this.sectionSuccess.set(`La sección “${section.title}” fue dada de baja.`);
          this.sectionStatus.set(`Se dio de baja la sección ${section.title}.`);
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionDeleteError.set(
            requestErrorMessage(error, 'No se pudo dar de baja la sección.'),
          ),
      });
  }

  enterReorder(): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.hasSubsections()) return;
    this.isReorderMode.set(true);
    this.isLoadingOrder.set(true);
    this.reorderError.set('');
    this.sectionsService
      .getAllActiveSections(cohortId)
      .pipe(finalize(() => this.isLoadingOrder.set(false)))
      .subscribe({
        next: sections => this.orderedSections.set(sections),
        error: (error: HttpErrorResponse) =>
          this.reorderError.set(
            requestErrorMessage(error, 'No se pudieron cargar las secciones para ordenar.'),
          ),
      });
  }

  exitReorder(): void {
    if (this.isReordering()) return;
    this.isReorderMode.set(false);
    this.orderedSections.set([]);
    this.reorderError.set('');
    this.sectionsResource.reload();
  }

  onReorder(event: SectionReorderEvent): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.isReordering()) return;
    const previous = this.orderedSections();
    const byId = new Map(previous.map(section => [section.id, section]));
    this.orderedSections.set(
      event.orderedIds
        .map(id => byId.get(id))
        .filter((section): section is SectionResponse => section !== undefined),
    );
    this.isReordering.set(true);
    this.reorderError.set('');
    this.sectionsService
      .reorderSections(cohortId, event.orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => this.sectionStatus.set(event.message),
        error: (error: HttpErrorResponse) => {
          this.orderedSections.set(previous);
          this.reorderError.set(
            requestErrorMessage(error, 'No se pudo guardar el orden. Se restauró el anterior.'),
          );
        },
      });
  }

  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
  }

  openAssignModal(): void {
    if (!this.isGestor() || !this.cohortId()) return;
    this.assignmentError.set('');
    this.assignedName.set('');
    this.coursesService.getProfessors().subscribe({
      next: profs => {
        this.candidates.set(
          profs.map(p => ({
            id: p.id,
            fullName: p.name,
            role: p.role === 'student' ? 'student' : 'teacher',
          })),
        );
      },
      error: () => {
        this.candidates.set([]);
        this.assignmentError.set(
          'No se pudo obtener la lista de profesores. Verificá que el servicio de usuarios esté activo.',
        );
      },
    });
    this.isAssignModalOpen.set(true);
  }
  closeAssignModal(): void {
    if (!this.isSubmitting()) this.isAssignModalOpen.set(false);
  }
  assignProfessor(payload: InviteProfessorRequest): void {
    const cohortId = this.cohortId();
    if (!this.isGestor() || !cohortId) return;
    this.isSubmitting.set(true);
    this.assignmentError.set('');
    this.coursesService
      .inviteProfessor(cohortId, payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          const candidate = this.candidates().find(user => user.id === payload.professorId);
          this.assignedName.set(candidate?.fullName ?? 'El usuario');
          this.isAssignModalOpen.set(false);
          this.rosterResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.assignmentError.set(professorAssignmentErrorMessage(error)),
      });
  }
}
