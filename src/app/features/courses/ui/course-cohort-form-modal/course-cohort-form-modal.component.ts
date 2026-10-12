import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericDrawer,
  GenericSelect,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import {
  COHORT_COLOR_OPTIONS,
  COHORT_VISIBILITY_OPTIONS,
  cohortDisplayName,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import {
  CloneCourseCohortRequest,
  CohortModality,
  CourseCohortItem,
  CreateCourseCohortRequest,
} from '../../data-access/course-cohort.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

export interface ProfessorOption {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

@Component({
  selector: 'app-course-cohort-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericDrawer,
    GenericSelect,
    GenericStepper,
    GenericSwitch,
    GenericTextarea,
  ],
  template: `
    <generic-drawer
      [open]="true"
      [title]="modalTitle()"
      subtitle="Configuración académica integral de la cohorte y período de cursada."
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <div class="stepper-header">
        <generic-stepper
          [steps]="steps()"
          [currentIndex]="currentStep()"
          (stepClick)="onStepClick($event.index)"
        />
      </div>

      <form class="modal-form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="danger" title="Error al procesar la cohorte">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <!-- PASO 0: Curso Base y Docentes Asignados (o Selección de Cohorte Origen) -->
        @if (currentStep() === 0) {
          <div class="step-content">
            @if (!initialCohort() && existingCohorts().length > 0) {
              <div class="grid-2">
                <button
                  type="button"
                  class="pill-btn"
                  [class.active]="creationMode() === 'NEW'"
                  (click)="setCreationMode('NEW')"
                >
                  Nueva desde cero
                </button>
                <button
                  type="button"
                  class="pill-btn"
                  [class.active]="creationMode() === 'CLONE'"
                  (click)="setCreationMode('CLONE')"
                >
                  Clonar cohorte existente
                </button>
              </div>
            }
            @if (creationMode() === 'CLONE') {
              <!-- Searchable Dropdown de Cohorte Origen -->
              <div class="search-box">
                <label class="field-label" for="origin-search-input">
                  Cohorte de Origen a Clonar *
                </label>
                <div class="search-inner">
                  <input
                    id="origin-search-input"
                    class="arcade-search-input"
                    type="text"
                    placeholder="Buscar cohorte por nombre o curso..."
                    autocomplete="off"
                    [disabled]="submitting() || !!cloneOriginCohort()"
                    [value]="originCohortSearch()"
                    (input)="onOriginCohortSearchInput($event)"
                    (focus)="isOriginDropdownOpen.set(true)"
                  />
                  @if (!cloneOriginCohort()) {
                    <button
                      type="button"
                      class="dropdown-arrow"
                      aria-label="Desplegar opciones de cohorte origen"
                      [disabled]="submitting()"
                      (click)="toggleOriginDropdown()"
                    >
                      ▼
                    </button>
                  }
                </div>

                @if (originCohortIdError()) {
                  <span class="error-msg">{{ originCohortIdError() }}</span>
                }

                @if (isOriginDropdownOpen()) {
                  <div class="dropdown-menu-list" role="listbox">
                    @if (filteredOriginCohorts().length === 0) {
                      <div class="dropdown-empty">No se encontraron cohortes.</div>
                    } @else {
                      @for (cohort of filteredOriginCohorts(); track cohort.id) {
                        <button
                          type="button"
                          class="dropdown-menu-item"
                          [class.selected]="cohort.id === selectedOriginCohortId()"
                          role="option"
                          [attr.aria-selected]="cohort.id === selectedOriginCohortId()"
                          (click)="selectOriginCohort(cohort)"
                        >
                          <div class="prof-item-content">
                            <strong class="item-name">{{ getCohortDisplayName(cohort) }}</strong>
                            <span class="item-sub">
                              {{ cohort.courseBaseName }} ({{ cohort.startDate }} a
                              {{ cohort.endDate }})
                            </span>
                          </div>
                        </button>
                      }
                    }
                  </div>
                }
              </div>

              <div class="required-field">
                <generic-input
                  label="Nombre de la nueva cohorte *"
                  placeholder="Ej. 2026 - Programación 4"
                  [disabled]="submitting()"
                  [(value)]="cohortName"
                />
                @if (cohortNameError()) {
                  <span class="error-msg">{{ cohortNameError() }}</span>
                }
              </div>

              <generic-input
                label="Organización de GitHub (opcional)"
                placeholder="Ej. utn-frc-piv-2026"
                [disabled]="submitting()"
                [(value)]="gitOrganization"
              />

              <!-- Opciones de Herencia / Clonación -->
              <div class="card-box clone">
                <h4 class="clone-options-title">¿Qué querés copiar de la cohorte origen?</h4>

                <div class="card-box">
                  <div class="inheritance-panel-heading">
                    <span class="field-label">Configuraciones</span>
                    <span class="inheritance-help">Elegí todas o personalizá la selección.</span>
                  </div>
                  <div class="grid-2" aria-label="Configuraciones a heredar">
                    <button
                      type="button"
                      class="pill-btn lg"
                      [class.selected]="settingsInheritanceMode() === 'ALL'"
                      [attr.aria-pressed]="settingsInheritanceMode() === 'ALL'"
                      [disabled]="submitting()"
                      (click)="setSettingsInheritanceMode('ALL')"
                    >
                      Todas las configuraciones
                    </button>
                    <button
                      type="button"
                      class="pill-btn lg"
                      [class.selected]="settingsInheritanceMode() === 'CUSTOM'"
                      [attr.aria-pressed]="settingsInheritanceMode() === 'CUSTOM'"
                      [disabled]="submitting()"
                      (click)="setSettingsInheritanceMode('CUSTOM')"
                    >
                      Elegir manualmente
                    </button>
                  </div>

                  @if (settingsInheritanceMode() === 'CUSTOM') {
                    <div class="inheritance-options">
                      <span class="inheritance-subtitle">Configuraciones disponibles</span>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritModality()"
                          (change)="setSettingInheritance('modality', $any($event.target).checked)"
                        />
                        <span>Modalidad</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritSchedule()"
                          (change)="setSettingInheritance('schedule', $any($event.target).checked)"
                        />
                        <span>Horarios y aula</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritCapacity()"
                          (change)="setSettingInheritance('capacity', $any($event.target).checked)"
                        />
                        <span>Cupo y fecha límite de inscripción</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritDescription()"
                          (change)="
                            setSettingInheritance('description', $any($event.target).checked)
                          "
                        />
                        <span>Descripción</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritColor()"
                          (change)="setSettingInheritance('color', $any($event.target).checked)"
                        />
                        <span>Color</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritTags()"
                          (change)="setSettingInheritance('tags', $any($event.target).checked)"
                        />
                        <span>Tags</span>
                      </label>
                      <label class="checkbox-label">
                        <input
                          type="checkbox"
                          [checked]="inheritVisibility()"
                          (change)="
                            setSettingInheritance('visibility', $any($event.target).checked)
                          "
                        />
                        <span>Visibilidad del curso</span>
                      </label>
                    </div>
                  }
                </div>

                <div class="card-box">
                  <div class="inheritance-panel-heading">
                    <span class="field-label">Otros elementos</span>
                    <span class="inheritance-help">Contenido y personas relacionadas.</span>
                  </div>
                  <div class="grid-2">
                    <label class="checkbox-label">
                      <input
                        type="checkbox"
                        [checked]="inheritProfessors()"
                        (change)="inheritProfessors.set($any($event.target).checked)"
                      />
                      <span>Heredar cuerpo docente asignado</span>
                    </label>
                    <label class="checkbox-label">
                      <input
                        type="checkbox"
                        [checked]="inheritSections()"
                        (change)="inheritSections.set($any($event.target).checked)"
                      />
                      <span>Heredar contenidos (secciones y actividades)</span>
                    </label>
                    <label class="checkbox-label">
                      <input
                        type="checkbox"
                        [checked]="inheritRestrictions()"
                        (change)="inheritRestrictions.set($any($event.target).checked)"
                      />
                      <span>Heredar restricciones de acceso</span>
                    </label>
                  </div>
                </div>
              </div>
            } @else {
              <!-- Searchable Dropdown de Materia -->
              <div class="search-box">
                <label class="field-label" for="course-search-input">Materia *</label>
                <div class="search-inner">
                  <input
                    id="course-search-input"
                    class="arcade-search-input"
                    type="text"
                    placeholder="Escribí para buscar o seleccioná una materia..."
                    autocomplete="off"
                    [disabled]="submitting()"
                    [value]="courseBaseSearch()"
                    (input)="onCourseSearchInput($event)"
                    (focus)="isCourseDropdownOpen.set(true)"
                  />
                  <button
                    type="button"
                    class="dropdown-arrow"
                    aria-label="Desplegar opciones de materia"
                    [disabled]="submitting()"
                    (click)="toggleCourseDropdown()"
                  >
                    ▼
                  </button>
                </div>

                @if (courseBaseIdError()) {
                  <span class="error-msg">{{ courseBaseIdError() }}</span>
                }

                @if (isCourseDropdownOpen()) {
                  <div class="dropdown-menu-list" role="listbox">
                    @if (filteredCourseBases().length === 0) {
                      <div class="dropdown-empty">No se encontraron materias coincidentes.</div>
                    } @else {
                      @for (course of filteredCourseBases(); track course.id) {
                        <button
                          type="button"
                          class="dropdown-menu-item"
                          [class.selected]="course.id === courseBaseId()"
                          role="option"
                          [attr.aria-selected]="course.id === courseBaseId()"
                          (click)="selectCourseBase(course)"
                        >
                          <span class="item-name">{{ course.name }}</span>
                        </button>
                      }
                    }
                  </div>
                }
              </div>

              <!-- Nombre del curso -->
              <generic-input
                label="Nombre del curso (opcional)"
                [placeholder]="selectedCourseName() || 'Ej. 2026 - Programación 4'"
                [disabled]="submitting()"
                [(value)]="displayName"
              />

              <!-- Descripción -->
              <generic-textarea
                label="Descripción (opcional)"
                placeholder="Por ejemplo: detalles de cursada, requisitos o modalidad."
                [maxLength]="500"
                [showCount]="true"
                [rows]="3"
                [disabled]="submitting()"
                [(value)]="description"
              />

              <!-- Color, uso de IA y Visibilidad -->
              <div class="grid-3">
                <div class="color-select-row">
                  <generic-select
                    label="Color"
                    [options]="colorOptions()"
                    [disabled]="submitting()"
                    [value]="selectsReady() ? color() : ''"
                    (valueChange)="color.set($event)"
                  />
                  @if (color()) {
                    <span class="swatch" [style.background]="color()" aria-hidden="true"></span>
                  }
                </div>

                <div class="field-box">
                  <span class="field-label" id="ai-enabled-label">Uso de IA</span>
                  <generic-switch
                    label="Usar IA en este curso"
                    aria-labelledby="ai-enabled-label"
                    [disabled]="submitting() || !canEnableAi()"
                    [(checked)]="aiEnabled"
                  />
                  @if (!canEnableAi()) {
                    <span class="error-msg">
                      La IA no puede activarse porque la materia no cuenta con calibración aprobada.
                    </span>
                  }
                </div>

                <generic-select
                  label="Quién puede ver el curso"
                  [options]="visibilityOptions"
                  [disabled]="submitting()"
                  [value]="selectsReady() ? visibility() : ''"
                  (valueChange)="onVisibilityChange($event)"
                />
              </div>

              <!-- Tags / Etiquetas -->
              <generic-input
                label="Etiquetas / Tags (separados por coma, opcional)"
                placeholder="Ej. turno-noche, react, utn"
                [disabled]="submitting()"
                [(value)]="tags"
              />

              <!-- Integración GitHub -->
              <generic-input
                label="Organización de GitHub (opcional)"
                placeholder="Ej. utn-frc-piv-2026"
                [disabled]="submitting()"
                [(value)]="gitOrganization"
              />

              <!-- Searchable Dropdown de Profesores (Multi-Docente) -->
              <div class="grid-gap">
                <div class="flex-between">
                  <label class="field-label" for="prof-search-input">Cuerpo Docente Asignado</label>
                  @if (canAddSelf()) {
                    <button
                      type="button"
                      class="cyan-btn"
                      [disabled]="submitting()"
                      (click)="addSelfAsProfessor()"
                    >
                      + Añadirme como docente
                    </button>
                  }
                </div>

                <!-- Badges de profesores asignados -->
                <div class="assigned-chips-container" aria-label="Docentes asignados">
                  @if (assignedProfessors().length === 0) {
                    <span class="no-prof-hint">
                      Asignación automática al docente logueado (o seleccioná docentes abajo).
                    </span>
                  } @else {
                    @for (prof of assignedProfessors(); track prof.id) {
                      <span class="prof-chip">
                        <generic-badge tone="primary" appearance="solid" size="sm">
                          {{ prof.name }}
                        </generic-badge>
                        <button
                          type="button"
                          class="cyan-btn"
                          aria-label="Quitar profesor"
                          [disabled]="submitting()"
                          (click)="removeProfessor(prof.id)"
                        >
                          ✕
                        </button>
                      </span>
                    }
                  }
                </div>

                <!-- Input buscador de profesores -->
                <div class="search-box">
                  <div class="search-inner">
                    <input
                      id="prof-search-input"
                      class="arcade-search-input"
                      type="text"
                      placeholder="Buscar y añadir profesores por nombre o email..."
                      autocomplete="off"
                      [disabled]="submitting()"
                      [value]="professorSearch()"
                      (input)="onProfSearchInput($event)"
                      (focus)="isProfDropdownOpen.set(true)"
                    />
                    <button
                      type="button"
                      class="dropdown-arrow"
                      aria-label="Desplegar opciones de profesores"
                      [disabled]="submitting()"
                      (click)="toggleProfDropdown()"
                    >
                      ▼
                    </button>
                  </div>

                  @if (isProfDropdownOpen()) {
                    <div class="dropdown-menu-list" role="listbox">
                      @if (filteredProfessors().length === 0) {
                        <div class="dropdown-empty">No se encontraron profesores disponibles.</div>
                      } @else {
                        @for (prof of filteredProfessors(); track prof.id) {
                          <button
                            type="button"
                            class="dropdown-menu-item"
                            role="option"
                            aria-selected="false"
                            (click)="addProfessor(prof)"
                          >
                            <div class="prof-item-content">
                              <strong class="item-name">{{ prof.name }}</strong>
                              @if (prof.email) {
                                <span class="item-sub">{{ prof.email }}</span>
                              }
                            </div>
                            <span class="add-tag">+ Añadir</span>
                          </button>
                        }
                      }
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- PASO 1: Período, Modalidad y Horarios -->
        @if (currentStep() === 1) {
          <div class="step-content">
            @if (creationMode() === 'NEW') {
              <div class="grid-2">
                <div class="field-box">
                  <label class="field-label" for="start-date-input">Fecha de inicio *</label>
                  <input
                    id="start-date-input"
                    class="arcade-search-input"
                    [class.has-error]="startDateError()"
                    type="date"
                    [min]="todayIso"
                    [disabled]="submitting()"
                    [value]="startDate()"
                    (input)="onStartDateInput($event)"
                  />
                  @if (startDateError()) {
                    <span class="error-msg">{{ startDateError() }}</span>
                  }
                </div>

                <div class="field-box">
                  <label class="field-label" for="end-date-input">Fecha de fin *</label>
                  <input
                    id="end-date-input"
                    class="arcade-search-input"
                    [class.has-error]="endDateError()"
                    type="date"
                    [min]="startDate() || todayIso"
                    [disabled]="submitting()"
                    [value]="endDate()"
                    (input)="onEndDateInput($event)"
                  />
                  @if (endDateError()) {
                    <span class="error-msg">{{ endDateError() }}</span>
                  }
                </div>
              </div>

              <div class="grid-gap">
                <span class="field-label" id="cohort-modality-label">Modalidad de cursada</span>
                <div
                  class="modality-pills"
                  role="radiogroup"
                  aria-labelledby="cohort-modality-label"
                >
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'PRESENTIAL'"
                    (click)="modality.set('PRESENTIAL')"
                  >
                    Presencial (Física)
                  </button>
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'VIRTUAL'"
                    (click)="modality.set('VIRTUAL')"
                  >
                    Virtual (Online)
                  </button>
                  <button
                    type="button"
                    class="pill-btn"
                    [class.active]="modality() === 'HYBRID'"
                    (click)="modality.set('HYBRID')"
                  >
                    Híbrida (Combinada)
                  </button>
                </div>
              </div>

              <div class="grid-2">
                <generic-input
                  type="time"
                  label="Horario desde (opcional)"
                  placeholder="Ej. 18:30"
                  [disabled]="submitting()"
                  [(value)]="startTime"
                />

                <generic-input
                  type="time"
                  label="Horario hasta (opcional)"
                  placeholder="Ej. 22:30"
                  [disabled]="submitting()"
                  [(value)]="endTime"
                />
              </div>

              <generic-input
                label="Aula / Espacio o enlace de reunión (opcional)"
                placeholder="Ej. Aula 304 / https://meet.google.com/xyz"
                [disabled]="submitting()"
                [(value)]="classroom"
              />
            } @else {
              <div class="clone-date-fields">
                <div class="grid-2">
                  <div class="field-box">
                    <label class="field-label" for="clone-start-date-input">
                      Fecha de inicio *
                    </label>
                    <input
                      id="clone-start-date-input"
                      class="arcade-search-input"
                      [class.has-error]="startDateError()"
                      type="date"
                      [min]="todayIso"
                      [disabled]="submitting()"
                      [value]="startDate()"
                      (input)="onStartDateInput($event)"
                    />
                    @if (startDateError()) {
                      <span class="error-msg">{{ startDateError() }}</span>
                    }
                  </div>
                  <div class="field-box">
                    <label class="field-label" for="clone-end-date-input">Fecha de fin *</label>
                    <input
                      id="clone-end-date-input"
                      class="arcade-search-input"
                      [class.has-error]="endDateError()"
                      type="date"
                      [min]="startDate() || todayIso"
                      [disabled]="submitting()"
                      [value]="endDate()"
                      (input)="onEndDateInput($event)"
                    />
                    @if (endDateError()) {
                      <span class="error-msg">{{ endDateError() }}</span>
                    }
                  </div>
                </div>
                <div class="card-box">
                  <h3 class="summary-title">Resumen de la cohorte clonada</h3>
                  <div class="grid-gap">
                    <div class="flex-between summary-row">
                      <span class="summary-key">Nombre:</span>
                      <span class="summary-val">{{ cohortName() }}</span>
                    </div>
                    <div class="flex-between summary-row">
                      <span class="summary-key">Hereda de:</span>
                      <span class="summary-val">{{ selectedOriginCohortName() }}</span>
                    </div>
                    <div class="flex-between summary-row">
                      <span class="summary-key">Curso base:</span>
                      <span class="summary-val">{{ inheritedCourseBaseName() }}</span>
                    </div>
                    <div class="flex-between summary-row">
                      <span class="summary-key">Hereda:</span>
                      <span class="summary-val">{{ inheritedItemsSummary() }}</span>
                    </div>
                    @if (gitOrganization().trim()) {
                      <div class="flex-between summary-row">
                        <span class="summary-key">GitHub:</span>
                        <span class="summary-val">{{ gitOrganization() }}</span>
                      </div>
                    }
                  </div>
                </div>
              </div>
            }
          </div>
        }

        <!-- PASO 2: Matrícula y Resumen -->
        @if (currentStep() === 2 && creationMode() === 'NEW') {
          <div class="step-content">
            <div class="grid-2">
              <generic-input
                label="Inscripción desde (opcional)"
                type="date"
                [disabled]="submitting()"
                [(value)]="enrollmentStartDate"
              />

              <div class="field-box">
                <label class="field-label" for="deadline-input">
                  Fecha límite de inscripción (opcional)
                </label>
                <input
                  id="deadline-input"
                  class="arcade-search-input"
                  [class.has-error]="enrollmentDeadlineError()"
                  type="date"
                  [min]="enrollmentStartDate() || todayIso"
                  [disabled]="submitting()"
                  [value]="enrollmentDeadline()"
                  (input)="onDeadlineInput($event)"
                />
                @if (enrollmentDeadlineError()) {
                  <span class="error-msg">{{ enrollmentDeadlineError() }}</span>
                }
              </div>
            </div>

            <div class="field-box">
              <label class="field-label" for="max-students-input">
                Cupo máximo de estudiantes (opcional)
              </label>
              <input
                id="max-students-input"
                class="arcade-search-input"
                [class.has-error]="maxStudentsError()"
                type="number"
                min="1"
                step="1"
                placeholder="Ilimitado si queda vacío (hasta 350)"
                [disabled]="submitting()"
                [value]="maxStudents()"
                (input)="onMaxStudentsInput($event)"
              />
              @if (maxStudentsError()) {
                <span class="error-msg">{{ maxStudentsError() }}</span>
              }
            </div>

            <!-- Resumen de cohorte a crear -->
            <div class="card-box">
              <h3 class="summary-title">Resumen de la Cohorte</h3>
              <div class="grid-gap">
                @if (creationMode() === 'CLONE') {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Modo:</span>
                    <span class="summary-val summary-val-cloned">
                      Clonada desde {{ selectedOriginCohortName() }}
                    </span>
                  </div>
                  @if (cohortName().trim()) {
                    <div class="flex-between summary-row">
                      <span class="summary-key">Comisión:</span>
                      <span class="summary-val">{{ cohortName() }}</span>
                    </div>
                  }
                  <div class="flex-between summary-row">
                    <span class="summary-key">Hereda:</span>
                    <span class="summary-val">{{ inheritedItemsSummary() }}</span>
                  </div>
                }
                <div class="flex-between summary-row">
                  <span class="summary-key">Curso Base:</span>
                  <span class="summary-val">{{ selectedCourseName() || 'No seleccionado' }}</span>
                </div>
                @if (displayName().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Comisión / Nombre:</span>
                    <span class="summary-val">{{ displayName() }}</span>
                  </div>
                }
                @if (creationMode() !== 'CLONE' || !inheritProfessors()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Docentes:</span>
                    <span class="summary-val">
                      @if (assignedProfessors().length === 0) {
                        Asignación automática al docente logueado
                      } @else {
                        {{ assignedProfessorsNames() }}
                      }
                    </span>
                  </div>
                }
                <div class="flex-between summary-row">
                  <span class="summary-key">Período:</span>
                  <span class="summary-val">{{ startDate() }} al {{ endDate() }}</span>
                </div>
                <div class="flex-between summary-row">
                  <span class="summary-key">Modalidad:</span>
                  <span class="summary-val">
                    {{ modalityLabel() }}
                    @if (startTime() && endTime()) {
                      ({{ startTime() }} a {{ endTime() }})
                    }
                  </span>
                </div>
                @if (classroom().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Aula / Enlace:</span>
                    <span class="summary-val">{{ classroom() }}</span>
                  </div>
                }
                @if (maxStudents().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Cupo:</span>
                    <span class="summary-val">{{ maxStudents() }} alumnos</span>
                  </div>
                }
                @if (enrollmentStartDate().trim() || enrollmentDeadline().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Inscripción:</span>
                    <span class="summary-val">
                      {{ enrollmentStartDate() || 'Inicio' }} a
                      {{ enrollmentDeadline() || 'Sin límite' }}
                    </span>
                  </div>
                }
                <div class="flex-between summary-row">
                  <span class="summary-key">Uso de IA:</span>
                  <span class="summary-val">{{ aiEnabled() ? 'Sí' : 'No' }}</span>
                </div>
                @if (visibility()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Visibilidad:</span>
                    <span class="summary-val">
                      {{ visibility() === 'PUBLIC' ? 'Pública' : 'Privada' }}
                    </span>
                  </div>
                }
                @if (tags().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Tags:</span>
                    <span class="summary-val">{{ tags() }}</span>
                  </div>
                }
                @if (color()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">Color:</span>
                    <span class="summary-val" [style.color]="color()">{{ color() }}</span>
                  </div>
                }
                @if (gitOrganization().trim()) {
                  <div class="flex-between summary-row">
                    <span class="summary-key">GitHub:</span>
                    <span class="summary-val">{{ gitOrganization() }}</span>
                  </div>
                }
              </div>
            </div>
          </div>
        }

        <!-- Botones de Acción -->
        <div class="modal-actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="onCancelOrBack()"
          >
            {{ currentStep() === 0 ? 'Cancelar' : 'Anterior' }}
          </generic-button>

          @if (currentStep() < (creationMode() === 'CLONE' ? 1 : 2)) {
            <generic-button
              type="button"
              variant="primary"
              [disabled]="submitting()"
              (click)="nextStep()"
            >
              Siguiente
            </generic-button>
          } @else {
            <generic-button
              type="submit"
              variant="primary"
              [disabled]="submitting() || (creationMode() === 'NEW' && courseBases().length === 0)"
            >
              {{
                submitting()
                  ? 'Procesando...'
                  : creationMode() === 'CLONE'
                    ? 'Confirmar y Clonar Cohorte'
                    : 'Confirmar y Crear Cohorte'
              }}
            </generic-button>
          }
        </div>
      </form>
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
      --line: 1px solid var(--border-subtle);
    }
    .stepper-header {
      margin-bottom: 0.75rem;
      padding-bottom: 0.75rem;
      border-bottom: var(--line);
    }
    .modal-form,
    .step-content,
    .grid-gap {
      display: grid;
      gap: 0.75rem;
    }
    .step-content {
      min-height: 17rem;
    }
    .grid-2,
    .grid-3,
    .modality-pills {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }
    .grid-3,
    .modality-pills {
      grid-template-columns: repeat(3, 1fr);
    }
    .card-box,
    .pill-btn,
    .arcade-search-input {
      border: var(--line);
      border-radius: 4px;
      background: var(--bg-surface);
    }
    .card-box {
      padding: 0.75rem;
    }
    .card-box,
    .inheritance-options {
      display: grid;
      gap: 0.35rem;
    }
    .card-box.clone {
      background: color-mix(in srgb, var(--tpi-primary) 5%, transparent);
      border-radius: 6px;
      gap: 0.5rem;
    }
    .inheritance-panel-heading {
      display: grid;
      gap: 0.2rem;
      margin-bottom: 0.25rem;
    }
    .inheritance-options {
      padding-top: 0.5rem;
    }
    .pill-btn {
      padding: 0.5rem 0.75rem;
      color: var(--tpi-text-secondary);
      font: inherit;
      cursor: pointer;
      text-align: center;
    }
    .pill-btn.active,
    .pill-btn.selected {
      border-color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 15%, transparent);
      color: var(--tpi-primary);
      font-weight: 600;
    }
    .pill-btn.lg {
      min-height: 2.75rem;
      color: var(--text-primary);
      font-weight: 600;
    }
    .pill-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }
    .search-box,
    .search-inner {
      position: relative;
    }
    .search-inner {
      display: flex;
      align-items: center;
    }
    .arcade-search-input {
      width: 100%;
      height: 2.5rem;
      padding: 0 2rem 0 0.75rem;
      color: var(--text-primary);
      outline: none;
    }
    .arcade-search-input:focus {
      border-color: var(--tpi-primary);
    }
    .dropdown-arrow,
    .cyan-btn {
      border: 0;
      background: none;
      cursor: pointer;
    }
    .dropdown-arrow {
      position: absolute;
      right: 0.75rem;
      font-size: 0.7rem;
      color: var(--tpi-text-secondary);
    }
    .dropdown-menu-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 50;
      max-height: 10rem;
      overflow-y: auto;
      background: var(--bg-surface);
      border: 1px solid var(--tpi-primary);
      border-radius: 4px;
      margin-top: 0.25rem;
    }
    .dropdown-menu-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 0.5rem 0.75rem;
      cursor: pointer;
      color: inherit;
      font: inherit;
      text-align: left;
      background: transparent;
      border: 0;
      border-bottom: var(--line);
    }
    .dropdown-menu-item:hover,
    .dropdown-menu-item.selected {
      background: color-mix(in srgb, var(--tpi-primary) 12%, transparent);
    }
    .dropdown-empty {
      padding: 0.75rem;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
      text-align: center;
    }
    .flex-between {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 0.75rem;
      padding-top: 0.75rem;
      border-top: var(--line);
    }
    .assigned-chips-container {
      flex-wrap: wrap;
    }
    .assigned-chips-container,
    .checkbox-label,
    .color-select-row {
      display: flex;
      gap: 0.5rem;
    }
    .assigned-chips-container,
    .checkbox-label {
      align-items: center;
    }
    .prof-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: color-mix(in srgb, var(--tpi-primary) 10%, transparent);
      border: 1px solid var(--tpi-primary);
      border-radius: 4px;
      padding: 0.15rem 0.4rem;
    }
    .cyan-btn {
      padding: 0;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .checkbox-label {
      font-size: 0.825rem;
      cursor: pointer;
    }
    .checkbox-label input {
      accent-color: var(--tpi-primary);
    }
    .color-select-row {
      align-items: flex-end;
    }
    .swatch {
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      border-radius: 50%;
      border: var(--line);
      margin-bottom: 0.25rem;
    }
    .summary-title {
      margin: 0;
      font:
        0.95rem var(--font-arcade),
        sans-serif;
      color: var(--accent-gold);
    }
    .summary-row {
      font-size: 0.85rem;
    }
    .summary-key,
    .inheritance-help,
    .item-sub,
    .no-prof-hint {
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }
    .summary-val {
      color: var(--text-primary);
      font-weight: 600;
      text-align: right;
    }
    .field-label {
      display: block;
      font:
        600 0.85rem var(--font-arcade),
        sans-serif;
      margin-bottom: 0.25rem;
    }
    .clone-options-title {
      margin: 0;
      font-size: 0.85rem;
      font-weight: 600;
    }
    .inheritance-subtitle,
    .add-tag {
      font-size: 0.75rem;
      font-weight: 600;
    }
    .inheritance-subtitle {
      color: var(--text-primary);
    }
    .cyan-btn,
    .clone-options-title,
    .add-tag,
    .summary-val-cloned {
      color: var(--tpi-primary);
    }
    .no-prof-hint {
      font-size: 0.8rem;
      font-style: italic;
    }
    .error-msg {
      font-size: 0.75rem;
      color: var(--tpi-danger);
    }
    @media (max-width: 36rem) {
      .grid-2,
      .grid-3,
      .modality-pills {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCohortFormModalComponent {
  private readonly elementRef = inject(ElementRef);
  private readonly authService = inject(AuthService, { optional: true });

  readonly title = input<string>('');
  readonly initialCohort = input<CourseCohortItem | null>(null);
  readonly cloneOriginCohort = input<CourseCohortItem | null>(null);
  readonly existingCohorts = input<CourseCohortItem[]>([]);
  readonly courseBases = input<CourseBaseResponse[]>([]);
  readonly professors = input<ProfessorOption[]>([]);
  readonly initialCourseBaseId = input<string>('');
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly submitted = output<CreateCourseCohortRequest>();
  readonly cloneSubmitted = output<{ originCohortId: string; payload: CloneCourseCohortRequest }>();
  readonly cancelled = output<void>();

  readonly creationMode = signal<'NEW' | 'CLONE'>('NEW');

  // Clonación
  readonly selectedOriginCohortId = signal('');
  readonly originCohortSearch = signal('');
  readonly isOriginDropdownOpen = signal(false);
  readonly cohortName = signal('');
  private cloneNameInitialized = false;
  readonly inheritSettings = signal(true);
  readonly settingsInheritanceMode = signal<'ALL' | 'CUSTOM'>('ALL');
  readonly inheritModality = signal(true);
  readonly inheritSchedule = signal(true);
  readonly inheritCapacity = signal(true);
  readonly inheritDescription = signal(true);
  readonly inheritColor = signal(true);
  readonly inheritTags = signal(true);
  readonly inheritVisibility = signal(true);
  readonly inheritProfessors = signal(true);
  readonly inheritSections = signal(true);
  readonly inheritRestrictions = signal(true);

  readonly modalTitle = computed(() => {
    if (this.title()) return this.title();
    if (this.creationMode() === 'CLONE') return 'Clonar Curso';
    return this.initialCohort() ? 'Editar Curso' : 'Crear Nuevo Curso';
  });

  readonly cohortNameError = computed(() => {
    if (this.creationMode() !== 'CLONE') return '';
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    return this.cohortName().trim() ? '' : 'Tenés que indicar un nombre para el nuevo curso.';
  });

  readonly steps = computed<GenericStep[]>(() =>
    this.creationMode() === 'CLONE'
      ? [
          { id: 'basics', label: '1. Origen, nombre y herencia' },
          { id: 'schedule', label: '2. Fechas y confirmación' },
        ]
      : [
          { id: 'basics', label: '1. Materia y Docentes' },
          { id: 'schedule', label: '2. Período y Modalidad' },
          { id: 'enrollment', label: '3. Cupos y Confirmación' },
        ],
  );

  readonly currentStep = signal(0);

  // Paso 0: Curso y Docentes
  readonly courseBaseId = signal('');
  readonly courseBaseSearch = signal('');
  readonly isCourseDropdownOpen = signal(false);
  readonly assignedProfessors = signal<ProfessorOption[]>([]);
  readonly professorSearch = signal('');
  readonly isProfDropdownOpen = signal(false);
  readonly displayName = signal('');
  readonly description = signal('');
  readonly color = signal('');
  readonly tags = signal('');
  readonly visibility = signal<'PUBLIC' | 'PRIVATE'>('PRIVATE');
  readonly gitOrganization = signal('');

  // Paso 1: Período y Modalidad
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly modality = signal<CohortModality>('VIRTUAL');
  readonly startTime = signal('');
  readonly endTime = signal('');
  readonly classroom = signal('');

  // Paso 2: Cupos y Matrícula
  readonly enrollmentStartDate = signal('');
  readonly maxStudents = signal('');
  readonly enrollmentDeadline = signal('');
  readonly aiEnabled = signal(true);

  readonly selectsReady = signal(false);

  readonly colorOptions = computed<GenericSelectOption[]>(() => {
    const current = this.color();
    const known = COHORT_COLOR_OPTIONS.some(option => option.value === current);
    return known || !current
      ? COHORT_COLOR_OPTIONS
      : [...COHORT_COLOR_OPTIONS, { value: current, label: `Personalizado (${current})` }];
  });

  readonly visibilityOptions: GenericSelectOption[] = COHORT_VISIBILITY_OPTIONS;

  readonly hasSubmitted = signal(false);
  readonly todayIso = ((): string => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();

  readonly filteredCourseBases = computed(() => {
    const query = this.courseBaseSearch().toLowerCase().trim();
    return this.courseBases().filter(
      course =>
        !query ||
        course.name.toLowerCase().includes(query) ||
        course.id.toLowerCase().includes(query),
    );
  });

  readonly selectedCourseName = computed(() => {
    const id = this.courseBaseId();
    if (!id) return '';
    const match = this.courseBases().find(c => c.id === id);
    return match ? match.name : id;
  });

  readonly selectedCourseBase = computed(() => {
    const id = this.courseBaseId();
    if (!id) return null;
    return this.courseBases().find(c => c.id === id) ?? null;
  });

  readonly canEnableAi = computed(() => {
    if (this.creationMode() === 'CLONE') {
      const origin = this.selectedOriginCohort();
      if (origin?.calibrationStatus && origin.calibrationStatus !== 'APPROVED') {
        return false;
      }
    }
    const courseBase = this.selectedCourseBase();
    if (courseBase?.calibrationStatus && courseBase.calibrationStatus !== 'APPROVED') {
      return false;
    }
    return true;
  });

  readonly selectedOriginCohort = computed(() => {
    const id = this.selectedOriginCohortId();
    if (!id) return null;
    return this.existingCohorts().find(c => c.id === id) ?? null;
  });

  readonly selectedOriginCohortName = computed(() => {
    const orig = this.selectedOriginCohort();
    if (!orig) return '';
    return this.getCohortDisplayName(orig);
  });

  readonly inheritedCourseBaseName = computed(
    () =>
      this.selectedOriginCohort()?.courseBaseName ?? this.selectedCourseName() ?? 'No disponible',
  );

  readonly filteredOriginCohorts = computed(() => {
    const query = this.originCohortSearch().toLowerCase().trim();
    return this.existingCohorts().filter(cohort => {
      const dispName = this.getCohortDisplayName(cohort).toLowerCase();
      const baseName = (cohort.courseBaseName || '').toLowerCase();
      return !query || dispName.includes(query) || baseName.includes(query);
    });
  });

  readonly inheritedItemsSummary = computed(() => {
    const items: string[] = [];
    if (this.inheritSettings()) {
      items.push('Todas las configuraciones');
    } else {
      if (this.inheritModality()) items.push('Modalidad');
      if (this.inheritSchedule()) items.push('Horarios y aula');
      if (this.inheritCapacity()) items.push('Cupo e inscripción');
      if (this.inheritDescription()) items.push('Descripción');
      if (this.inheritColor()) items.push('Color');
      if (this.inheritTags()) items.push('Tags');
      if (this.inheritVisibility()) items.push('Visibilidad');
    }
    if (this.inheritProfessors()) items.push('Docentes');
    if (this.inheritSections()) items.push('Secciones/Actividades');
    if (this.inheritRestrictions()) items.push('Restricciones');
    return items.length > 0 ? items.join(', ') : 'Ninguno';
  });

  readonly filteredProfessors = computed(() => {
    const query = this.professorSearch().toLowerCase().trim();
    const assignedIds = new Set(this.assignedProfessors().map(p => p.id));
    return this.professors().filter(
      prof =>
        !assignedIds.has(prof.id) &&
        (!query ||
          prof.name.toLowerCase().includes(query) ||
          Boolean(prof.email?.toLowerCase().includes(query))),
    );
  });

  readonly assignedProfessorsNames = computed(() =>
    this.assignedProfessors()
      .map(p => p.name)
      .join(', '),
  );

  readonly canAddSelf = computed(() => {
    const currentUser = this.authService?.currentUser();
    if (!currentUser) return false;
    const currentId = currentUser.id;
    return !this.assignedProfessors().some(
      p => p.id === currentId || (Boolean(currentUser.email) && p.email === currentUser.email),
    );
  });

  readonly modalityLabel = computed(() => {
    switch (this.modality()) {
      case 'PRESENTIAL':
        return 'Presencial';
      case 'HYBRID':
        return 'Híbrida';
      default:
        return 'Virtual';
    }
  });

  // Validaciones
  readonly originCohortIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (this.creationMode() === 'CLONE' && !this.selectedOriginCohortId()) {
      return 'Tenés que seleccionar un curso de origen para clonar.';
    }
    return '';
  });

  readonly courseBaseIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (this.creationMode() === 'NEW' && !this.courseBaseId()) {
      return 'Tenés que seleccionar una materia.';
    }
    return '';
  });

  readonly startDateError = computed(() => {
    const start = this.startDate().trim();
    if (start && start < this.todayIso) {
      return 'La fecha de inicio no puede ser anterior a hoy.';
    }
    if (!this.hasSubmitted() && this.currentStep() <= 1) return '';
    if (!start) return 'La fecha de inicio es obligatoria.';
    return '';
  });

  readonly endDateError = computed(() => {
    const start = this.startDate().trim();
    const end = this.endDate().trim();
    if (start && end && start >= end) {
      return 'La fecha de fin debe ser posterior a la fecha de inicio.';
    }
    if (!this.hasSubmitted() && this.currentStep() <= 1) return '';
    if (!end) return 'La fecha de fin es obligatoria.';
    return '';
  });

  readonly maxStudentsError = computed(() => {
    const raw = this.maxStudents().trim();
    if (!raw) return '';
    const num = Number(raw);
    if (!Number.isInteger(num) || num <= 0) {
      return 'El cupo debe ser un número entero mayor a 0.';
    }
    return '';
  });

  readonly enrollmentDeadlineError = computed(() => {
    const deadline = this.enrollmentDeadline().trim();
    if (!deadline) return '';
    const enrollStart = this.enrollmentStartDate().trim();
    if (enrollStart && deadline < enrollStart) {
      return 'El cierre de la inscripción no puede ser anterior a su apertura.';
    }
    const end = this.endDate().trim();
    if (end && deadline > end) {
      return 'La inscripción tiene que cerrar antes de que termine la cursada.';
    }
    return '';
  });

  constructor() {
    afterNextRender(() => this.selectsReady.set(true));

    effect(() => {
      const cloneOrigin = this.cloneOriginCohort();
      if (cloneOrigin) {
        this.creationMode.set('CLONE');
        this.selectOriginCohort(cloneOrigin);
        if (!this.cloneNameInitialized) {
          this.cohortName.set(`${new Date().getFullYear()} - ${cloneOrigin.courseBaseName}`.trim());
          this.cloneNameInitialized = true;
        }
        return;
      }

      const cohort = this.initialCohort();
      if (cohort) {
        this.startDate.set(cohort.startDate || '');
        this.endDate.set(cohort.endDate || '');
        const match = this.courseBases().find(c => c.name === cohort.courseBaseName);
        if (match) {
          this.courseBaseId.set(match.id);
          this.courseBaseSearch.set(match.name);
        } else if (cohort.courseBaseName) {
          this.courseBaseSearch.set(cohort.courseBaseName);
        }
        const s = readCohortSettings(cohort.settings);
        this.displayName.set(s.displayName);
        this.description.set(s.description);
        this.color.set(s.color);
        if (s.modality) this.modality.set(s.modality);
        this.startTime.set(s.startTime);
        this.endTime.set(s.endTime);
        this.classroom.set(s.classroom);
        this.enrollmentStartDate.set(s.enrollmentStartDate);
        this.enrollmentDeadline.set(s.enrollmentDeadline);
        this.maxStudents.set(s.maxStudents?.toString() ?? '');
        this.tags.set(s.tags.join(', '));
        this.visibility.set(s.visibility);
        this.gitOrganization.set(s.gitOrganization);
      } else {
        const initialId = this.initialCourseBaseId();
        if (initialId) {
          this.courseBaseId.set(initialId);
          const match = this.courseBases().find(c => c.id === initialId);
          if (match) this.courseBaseSearch.set(match.name);
        } else if (this.courseBases().length === 1 && !this.courseBaseId()) {
          const single = this.courseBases()[0];
          this.courseBaseId.set(single.id);
          this.courseBaseSearch.set(single.name);
        }
      }
    });

    effect(() => {
      if (!this.canEnableAi()) {
        this.aiEnabled.set(false);
      }
    });
  }

  getCohortDisplayName(cohort: CourseCohortItem): string {
    return cohortDisplayName(cohort);
  }

  setCreationMode(mode: 'NEW' | 'CLONE'): void {
    this.creationMode.set(mode);
    if (mode === 'CLONE' && !this.selectedOriginCohortId() && this.existingCohorts().length > 0) {
      this.selectOriginCohort(this.existingCohorts()[0]);
    }
  }

  toggleAllSettings(checked: boolean): void {
    this.settingsInheritanceMode.set(checked ? 'ALL' : 'CUSTOM');
    this.inheritSettings.set(checked);
    this.inheritModality.set(checked);
    this.inheritSchedule.set(checked);
    this.inheritCapacity.set(checked);
    this.inheritDescription.set(checked);
    this.inheritColor.set(checked);
    this.inheritTags.set(checked);
    this.inheritVisibility.set(checked);
  }

  setSettingInheritance(
    setting: 'modality' | 'schedule' | 'capacity' | 'description' | 'color' | 'tags' | 'visibility',
    checked: boolean,
  ): void {
    this.settingsInheritanceMode.set('CUSTOM');
    this.inheritSettings.set(false);
    switch (setting) {
      case 'modality':
        this.inheritModality.set(checked);
        break;
      case 'schedule':
        this.inheritSchedule.set(checked);
        break;
      case 'capacity':
        this.inheritCapacity.set(checked);
        break;
      case 'description':
        this.inheritDescription.set(checked);
        break;
      case 'color':
        this.inheritColor.set(checked);
        break;
      case 'tags':
        this.inheritTags.set(checked);
        break;
      case 'visibility':
        this.inheritVisibility.set(checked);
        break;
    }
  }

  setSettingsInheritanceMode(mode: 'ALL' | 'CUSTOM'): void {
    this.settingsInheritanceMode.set(mode);
    this.toggleAllSettings(mode === 'ALL');
  }

  onStartDateInput(event: Event): void {
    this.startDate.set((event.target as HTMLInputElement).value);
  }

  onEndDateInput(event: Event): void {
    this.endDate.set((event.target as HTMLInputElement).value);
  }

  onMaxStudentsInput(event: Event): void {
    this.maxStudents.set((event.target as HTMLInputElement).value);
  }

  onDeadlineInput(event: Event): void {
    this.enrollmentDeadline.set((event.target as HTMLInputElement).value);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    const host = this.elementRef.nativeElement as HTMLElement | null;
    if (target && host && !host.contains(target)) {
      this.isCourseDropdownOpen.set(false);
      this.isProfDropdownOpen.set(false);
      this.isOriginDropdownOpen.set(false);
    }
  }

  toggleOriginDropdown(): void {
    if (!this.submitting()) {
      this.isOriginDropdownOpen.update(v => !v);
    }
  }

  onOriginCohortSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.originCohortSearch.set(val);
    this.isOriginDropdownOpen.set(true);
    if (!val) {
      this.selectedOriginCohortId.set('');
    }
  }

  selectOriginCohort(cohort: CourseCohortItem): void {
    this.selectedOriginCohortId.set(cohort.id);
    this.originCohortSearch.set(this.getCohortDisplayName(cohort));
    this.isOriginDropdownOpen.set(false);

    const match = this.courseBases().find(c => c.name === cohort.courseBaseName);
    if (match) {
      this.courseBaseId.set(match.id);
      this.courseBaseSearch.set(match.name);
    }
  }

  toggleCourseDropdown(): void {
    if (!this.submitting()) {
      this.isCourseDropdownOpen.update(v => !v);
    }
  }

  onCourseSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.courseBaseSearch.set(val);
    this.isCourseDropdownOpen.set(true);
    if (!val) {
      this.courseBaseId.set('');
    }
  }

  selectCourseBase(course: CourseBaseResponse): void {
    this.courseBaseId.set(course.id);
    this.courseBaseSearch.set(course.name);
    this.isCourseDropdownOpen.set(false);
  }

  toggleProfDropdown(): void {
    if (!this.submitting()) {
      this.isProfDropdownOpen.update(v => !v);
    }
  }

  onProfSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.professorSearch.set(val);
    this.isProfDropdownOpen.set(true);
  }

  addProfessor(prof: ProfessorOption): void {
    if (!this.assignedProfessors().some(p => p.id === prof.id)) {
      this.assignedProfessors.update(list => [...list, prof]);
    }
    this.professorSearch.set('');
    this.isProfDropdownOpen.set(false);
  }

  addSelfAsProfessor(): void {
    const user = this.authService?.currentUser();
    if (!user) return;
    this.addProfessor({
      id: user.id,
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Mi Usuario',
      email: user.email,
    });
  }

  removeProfessor(profId: string): void {
    this.assignedProfessors.update(list => list.filter(p => p.id !== profId));
  }

  onVisibilityChange(val: string): void {
    this.visibility.set(val === 'PUBLIC' ? 'PUBLIC' : 'PRIVATE');
  }

  private isStep0Valid(): boolean {
    if (this.creationMode() === 'CLONE') {
      return Boolean(this.selectedOriginCohortId() && this.cohortName().trim());
    }
    return Boolean(this.courseBaseId());
  }

  private isStep1Valid(): boolean {
    const start = this.startDate().trim();
    const end = this.endDate().trim();
    return Boolean(start && start >= this.todayIso && end && start < end);
  }

  onStepClick(index: number): void {
    if (index === this.currentStep()) return;
    if (this.creationMode() === 'CLONE' && index > 1) return;
    if (index > this.currentStep()) {
      if (!this.isStep0Valid()) {
        this.hasSubmitted.set(true);
        this.currentStep.set(0);
        return;
      }
      if (index === 2 && !this.isStep1Valid()) {
        this.hasSubmitted.set(true);
        this.currentStep.set(1);
        return;
      }
    }
    this.currentStep.set(index);
  }

  onCancelOrBack(): void {
    if (this.currentStep() === 0) {
      this.cancelled.emit();
    } else {
      this.currentStep.update(s => s - 1);
    }
  }

  nextStep(): void {
    if (!this.validateCurrentStep()) {
      return;
    }
    this.currentStep.update(s => Math.min(s + 1, this.creationMode() === 'CLONE' ? 1 : 2));
  }

  private validateCurrentStep(): boolean {
    if (this.currentStep() === 0) {
      if (!this.isStep0Valid()) {
        this.hasSubmitted.set(true);
        return false;
      }
    } else if (this.currentStep() === 1) {
      if (!this.isStep1Valid()) {
        this.hasSubmitted.set(true);
        return false;
      }
    }
    return true;
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);

    if (this.creationMode() === 'CLONE') {
      if (!this.selectedOriginCohortId()) {
        this.currentStep.set(0);
        return;
      }
      if (!this.cohortName().trim()) {
        this.currentStep.set(0);
        return;
      }
      if (this.startDateError() || this.endDateError()) {
        this.currentStep.set(1);
        return;
      }

      const assigned = this.assignedProfessors();
      const profsList =
        assigned.length > 0
          ? assigned.map(p => ({ professorId: p.id, role: 'PROFESSOR' as const }))
          : undefined;
      const gitOrg = this.gitOrganization().trim() || undefined;

      this.cloneSubmitted.emit({
        originCohortId: this.selectedOriginCohortId(),
        payload: {
          startDate: this.startDate().trim(),
          endDate: this.endDate().trim(),
          name: this.cohortName().trim(),
          ...(gitOrg ? { organization: gitOrg, gitOrganization: gitOrg } : {}),
          inheritSettings: this.inheritSettings(),
          inheritModality: this.inheritModality(),
          inheritSchedule: this.inheritSchedule(),
          inheritCapacity: this.inheritCapacity(),
          inheritDescription: this.inheritDescription(),
          inheritColor: this.inheritColor(),
          inheritTags: this.inheritTags(),
          inheritVisibility: this.inheritVisibility(),
          inheritProfessors: this.inheritProfessors(),
          inheritSections: this.inheritSections(),
          inheritRestrictions: this.inheritRestrictions(),
          ...(profsList ? { professors: profsList } : {}),
        },
      });
      return;
    }

    if (!this.courseBaseId()) {
      this.currentStep.set(0);
      return;
    }

    if (this.startDateError() || this.endDateError()) {
      this.currentStep.set(1);
      return;
    }

    if (this.maxStudentsError() || this.enrollmentDeadlineError()) {
      this.currentStep.set(2);
      return;
    }

    const assigned = this.assignedProfessors();
    const primaryProfId = assigned.length > 0 ? assigned[0].id : undefined;
    const allProfIds = assigned.length > 0 ? assigned.map(p => p.id) : undefined;
    const deadline = this.enrollmentDeadline().trim() || undefined;
    const enrollStart = this.enrollmentStartDate().trim() || undefined;
    const classroomVal = this.classroom().trim() || undefined;
    const startT = this.startTime().trim() || undefined;
    const endT = this.endTime().trim() || undefined;
    const descVal = this.description().trim() || undefined;
    const colorVal = this.color() || undefined;
    const visVal = this.visibility() || undefined;
    const dispNameVal = this.displayName().trim() || undefined;
    const gitOrg = this.gitOrganization().trim() || undefined;
    const tagsList = this.tags()
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const maxStudentsNum = this.maxStudents().trim()
      ? Number(this.maxStudents().trim())
      : undefined;
    const settingsPayload: Record<string, unknown> = {
      modality: this.modality(),
      ...(dispNameVal ? { displayName: dispNameVal } : {}),
      ...(descVal ? { description: descVal } : {}),
      ...(colorVal ? { color: colorVal } : {}),
      ...(visVal ? { visibility: visVal } : {}),
      ...(tagsList.length > 0 ? { tags: tagsList } : {}),
      ...(gitOrg ? { gitOrganization: gitOrg } : {}),
      ...(startT ? { startTime: startT } : {}),
      ...(endT ? { endTime: endT } : {}),
      ...(classroomVal ? { classroom: classroomVal } : {}),
      ...(maxStudentsNum ? { maxStudents: maxStudentsNum } : {}),
      ...(enrollStart ? { enrollmentStartDate: enrollStart } : {}),
      ...(deadline ? { enrollmentDeadline: deadline } : {}),
    };

    this.submitted.emit({
      courseBaseId: this.courseBaseId(),
      startDate: this.startDate().trim(),
      endDate: this.endDate().trim(),
      ...(gitOrg ? { organization: gitOrg } : {}),
      ...(primaryProfId ? { professorId: primaryProfId } : {}),
      ...(allProfIds ? { professorIds: allProfIds } : {}),
      settings: settingsPayload,
      aiEnabled: this.aiEnabled(),
    });
  }
}
