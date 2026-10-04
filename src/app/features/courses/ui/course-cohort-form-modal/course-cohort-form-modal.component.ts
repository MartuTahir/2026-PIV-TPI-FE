import {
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
  GenericModal,
  GenericStep,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import {
  CloneCourseCohortRequest,
  CohortModality,
  CourseCohortItem,
  CreateCourseCohortRequest,
} from '../../data-access/course-cohort.models';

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
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericStepper,
  ],
  template: `
    <generic-modal
      [open]="true"
      [title]="modalTitle()"
      subtitle="Configuración académica integral de comisión y período de cursada."
      tone="cyan"
      size="xl"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <div class="stepper-header">
        <generic-stepper
          [steps]="steps"
          [currentIndex]="currentStep()"
          (stepClick)="onStepClick($event.index)"
        />
      </div>

      <form class="modal-form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" title="Error al procesar la cohorte">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <!-- Selector Modo de Creación (si no es edición de cohorte existente y hay cohortes para clonar) -->
        @if (!initialCohort() && existingCohorts().length > 0) {
          <div class="creation-mode-toggle">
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

        <!-- PASO 0: Curso Base y Docentes Asignados (o Selección de Cohorte Origen) -->
        @if (currentStep() === 0) {
          <div class="step-content">
            @if (creationMode() === 'CLONE') {
              <!-- Searchable Dropdown de Cohorte Origen -->
              <div class="searchable-dropdown-wrapper">
                <label class="field-label" for="origin-search-input">
                  Cohorte de Origen a Clonar *
                </label>
                <div class="search-input-box">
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
                        <div
                          class="dropdown-menu-item"
                          [class.selected]="cohort.id === selectedOriginCohortId()"
                          role="option"
                          [attr.aria-selected]="cohort.id === selectedOriginCohortId()"
                          (mousedown)="selectOriginCohort(cohort)"
                        >
                          <div class="prof-item-content">
                            <strong class="item-name">{{ getCohortDisplayName(cohort) }}</strong>
                            <span class="item-sub">
                              {{ cohort.courseBaseName }} ({{ cohort.startDate }} a
                              {{ cohort.endDate }})
                            </span>
                          </div>
                        </div>
                      }
                    }
                  </div>
                }
              </div>

              <generic-input
                label="Nombre / Comisión de la nueva cohorte (opcional)"
                placeholder="Ej. Comisión 2K1 - 2026"
                [disabled]="submitting()"
                [(value)]="cohortName"
              />

              <!-- Opciones de Herencia / Clonación -->
              <div class="clone-options-box">
                <h4 class="clone-options-title">Configuración de herencia para la nueva cohorte</h4>
                <div class="checkbox-grid">
                  <label class="checkbox-label">
                    <input
                      type="checkbox"
                      [checked]="inheritSettings()"
                      (change)="inheritSettings.set($any($event.target).checked)"
                    />
                    <span>Heredar configuraciones (modalidad, horarios, cupo)</span>
                  </label>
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
            } @else {
              <!-- Searchable Dropdown de Curso Base -->
              <div class="searchable-dropdown-wrapper">
                <label class="field-label" for="course-search-input">Curso Base *</label>
                <div class="search-input-box">
                  <input
                    id="course-search-input"
                    class="arcade-search-input"
                    type="text"
                    placeholder="Escribí para buscar o seleccioná un curso..."
                    autocomplete="off"
                    [disabled]="submitting()"
                    [value]="courseBaseSearch()"
                    (input)="onCourseSearchInput($event)"
                    (focus)="isCourseDropdownOpen.set(true)"
                  />
                  <button
                    type="button"
                    class="dropdown-arrow"
                    aria-label="Desplegar opciones de curso base"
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
                      <div class="dropdown-empty">No se encontraron cursos coincidentes.</div>
                    } @else {
                      @for (course of filteredCourseBases(); track course.id) {
                        <div
                          class="dropdown-menu-item"
                          [class.selected]="course.id === courseBaseId()"
                          role="option"
                          [attr.aria-selected]="course.id === courseBaseId()"
                          (mousedown)="selectCourseBase(course)"
                        >
                          <span class="item-name">{{ course.name }}</span>
                        </div>
                      }
                    }
                  </div>
                }
              </div>

              <!-- Searchable Dropdown de Profesores (Multi-Docente) -->
              <div class="professors-section">
                <div class="section-top">
                  <label class="field-label" for="prof-search-input">Cuerpo Docente Asignado</label>
                  @if (canAddSelf()) {
                    <button
                      type="button"
                      class="quick-add-btn"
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
                        <generic-badge tone="cyan" appearance="solid" size="sm">
                          {{ prof.name }}
                        </generic-badge>
                        <button
                          type="button"
                          class="chip-remove"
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
                <div class="searchable-dropdown-wrapper">
                  <div class="search-input-box">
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
                          <div
                            class="dropdown-menu-item"
                            role="option"
                            aria-selected="false"
                            (mousedown)="addProfessor(prof)"
                          >
                            <div class="prof-item-content">
                              <strong class="item-name">{{ prof.name }}</strong>
                              @if (prof.email) {
                                <span class="item-sub">{{ prof.email }}</span>
                              }
                            </div>
                            <span class="add-tag">+ Añadir</span>
                          </div>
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

            <div class="modality-section">
              <span class="field-label" id="cohort-modality-label">Modalidad de cursada</span>
              <div class="modality-pills" role="radiogroup" aria-labelledby="cohort-modality-label">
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
          </div>
        }

        <!-- PASO 2: Matrícula y Resumen -->
        @if (currentStep() === 2) {
          <div class="step-content">
            <div class="grid-2">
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
                  placeholder="Ilimitado si queda vacío"
                  [disabled]="submitting()"
                  [value]="maxStudents()"
                  (input)="onMaxStudentsInput($event)"
                />
                @if (maxStudentsError()) {
                  <span class="error-msg">{{ maxStudentsError() }}</span>
                }
              </div>

              <div class="field-box">
                <label class="field-label" for="deadline-input">
                  Fecha límite de inscripción (opcional)
                </label>
                <input
                  id="deadline-input"
                  class="arcade-search-input"
                  [class.has-error]="enrollmentDeadlineError()"
                  type="date"
                  [min]="todayIso"
                  [disabled]="submitting()"
                  [value]="enrollmentDeadline()"
                  (input)="onDeadlineInput($event)"
                />
                @if (enrollmentDeadlineError()) {
                  <span class="error-msg">{{ enrollmentDeadlineError() }}</span>
                }
              </div>
            </div>

            <!-- Resumen de cohorte a crear -->
            <div class="summary-card">
              <h3 class="summary-title">Resumen de la Cohorte</h3>
              <div class="summary-grid">
                @if (creationMode() === 'CLONE') {
                  <div class="summary-item">
                    <span class="summary-key">Modo:</span>
                    <span class="summary-val" style="color: var(--color-cyan)">
                      Clonada desde {{ selectedOriginCohortName() }}
                    </span>
                  </div>
                  @if (cohortName().trim()) {
                    <div class="summary-item">
                      <span class="summary-key">Comisión:</span>
                      <span class="summary-val">{{ cohortName() }}</span>
                    </div>
                  }
                  <div class="summary-item">
                    <span class="summary-key">Hereda:</span>
                    <span class="summary-val">{{ inheritedItemsSummary() }}</span>
                  </div>
                }
                <div class="summary-item">
                  <span class="summary-key">Curso Base:</span>
                  <span class="summary-val">{{ selectedCourseName() || 'No seleccionado' }}</span>
                </div>
                @if (creationMode() !== 'CLONE' || !inheritProfessors()) {
                  <div class="summary-item">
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
                <div class="summary-item">
                  <span class="summary-key">Período:</span>
                  <span class="summary-val">{{ startDate() }} al {{ endDate() }}</span>
                </div>
                <div class="summary-item">
                  <span class="summary-key">Modalidad:</span>
                  <span class="summary-val">
                    {{ modalityLabel() }}
                    @if (startTime() && endTime()) {
                      ({{ startTime() }} a {{ endTime() }})
                    }
                  </span>
                </div>
                @if (maxStudents().trim()) {
                  <div class="summary-item">
                    <span class="summary-key">Cupo:</span>
                    <span class="summary-val">{{ maxStudents() }} alumnos</span>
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

          @if (currentStep() < 2) {
            <generic-button
              type="button"
              variant="cyan"
              [disabled]="submitting()"
              (click)="nextStep()"
            >
              Siguiente
            </generic-button>
          } @else {
            <generic-button
              type="submit"
              variant="cyan"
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
    </generic-modal>
  `,
  styles: `
    :host {
      display: block;
    }
    .stepper-header {
      padding-bottom: 0.75rem;
      margin-bottom: 0.75rem;
      border-bottom: 1px solid var(--border-subtle);
    }
    .modal-form,
    .step-content,
    .professors-section,
    .modality-section,
    .summary-card,
    .summary-grid {
      display: grid;
      gap: 0.75rem;
    }
    .step-content {
      min-height: 17rem;
    }
    .creation-mode-toggle,
    .grid-2,
    .checkbox-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }
    .clone-options-box {
      background: rgba(0, 229, 255, 0.05);
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      padding: 0.75rem;
      display: grid;
      gap: 0.5rem;
    }
    .clone-options-title {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--color-cyan);
      margin: 0;
    }
    .checkbox-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.825rem;
      cursor: pointer;
    }
    .checkbox-label input {
      accent-color: var(--color-cyan);
    }
    .modality-pills {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.5rem;
    }
    .field-label {
      display: block;
      font-size: 0.85rem;
      font-weight: 600;
      margin-bottom: 0.25rem;
      font-family: var(--font-arcade), sans-serif;
    }
    .searchable-dropdown-wrapper,
    .search-input-box {
      position: relative;
    }
    .search-input-box {
      display: flex;
      align-items: center;
    }
    .arcade-search-input {
      width: 100%;
      height: 2.5rem;
      padding: 0 2rem 0 0.75rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      color: var(--text-primary);
      outline: none;
    }
    .arcade-search-input:focus {
      border-color: var(--color-cyan);
    }
    .dropdown-arrow {
      position: absolute;
      right: 0.75rem;
      background: none;
      border: none;
      font-size: 0.7rem;
      color: var(--text-muted);
      cursor: pointer;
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
      border: 1px solid var(--color-cyan);
      border-radius: 4px;
      margin-top: 0.25rem;
    }
    .dropdown-menu-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0.75rem;
      cursor: pointer;
      border-bottom: 1px solid var(--border-subtle);
    }
    .dropdown-menu-item:hover,
    .dropdown-menu-item.selected {
      background: rgba(0, 229, 255, 0.12);
    }
    .item-sub,
    .add-tag,
    .chip-remove,
    .error-msg {
      font-size: 0.75rem;
    }
    .item-sub,
    .no-prof-hint,
    .summary-key {
      color: var(--text-muted);
    }
    .add-tag,
    .quick-add-btn,
    .chip-remove,
    .pill-btn.active {
      color: var(--color-cyan);
      font-weight: 600;
    }
    .dropdown-empty {
      padding: 0.75rem;
      font-size: 0.85rem;
      color: var(--text-muted);
      text-align: center;
    }
    .section-top,
    .modal-actions,
    .summary-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .quick-add-btn,
    .chip-remove {
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      font-size: 0.8rem;
    }
    .assigned-chips-container {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }
    .no-prof-hint {
      font-size: 0.8rem;
      font-style: italic;
    }
    .prof-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: rgba(0, 229, 255, 0.1);
      border: 1px solid var(--color-cyan);
      border-radius: 4px;
      padding: 0.15rem 0.4rem;
    }
    .pill-btn {
      padding: 0.5rem;
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      background: var(--bg-surface);
      color: var(--text-muted);
      font-size: 0.85rem;
      cursor: pointer;
      text-align: center;
    }
    .pill-btn.active {
      border-color: var(--color-cyan);
      background: rgba(0, 229, 255, 0.15);
    }
    .summary-card {
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      padding: 0.75rem;
      background: var(--bg-surface);
    }
    .summary-title {
      margin: 0;
      font-size: 0.95rem;
      color: var(--color-gold);
      font-family: var(--font-arcade), sans-serif;
    }
    .summary-item {
      font-size: 0.85rem;
    }
    .summary-val {
      color: var(--text-primary);
      font-weight: 600;
      text-align: right;
    }
    .error-msg {
      color: var(--color-red);
    }
    .modal-actions {
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle);
    }
    @media (max-width: 36rem) {
      .grid-2,
      .modality-pills,
      .creation-mode-toggle,
      .checkbox-grid {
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
  readonly inheritSettings = signal(true);
  readonly inheritProfessors = signal(true);
  readonly inheritSections = signal(true);
  readonly inheritRestrictions = signal(true);

  readonly modalTitle = computed(() => {
    if (this.title()) return this.title();
    if (this.creationMode() === 'CLONE') return 'Clonar Cohorte';
    return this.initialCohort() ? 'Editar Cohorte' : 'Crear Nueva Cohorte';
  });

  readonly steps: GenericStep[] = [
    { id: 'basics', label: '1. Curso y Docentes' },
    { id: 'schedule', label: '2. Período y Modalidad' },
    { id: 'enrollment', label: '3. Cupos y Confirmación' },
  ];

  readonly currentStep = signal(0);

  // Paso 0: Curso y Docentes
  readonly courseBaseId = signal('');
  readonly courseBaseSearch = signal('');
  readonly isCourseDropdownOpen = signal(false);
  readonly assignedProfessors = signal<ProfessorOption[]>([]);
  readonly professorSearch = signal('');
  readonly isProfDropdownOpen = signal(false);

  // Paso 1: Período y Modalidad
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly modality = signal<CohortModality>('VIRTUAL');
  readonly startTime = signal('');
  readonly endTime = signal('');
  readonly classroom = signal('');

  // Paso 2: Cupos y Matrícula
  readonly maxStudents = signal('');
  readonly enrollmentDeadline = signal('');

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
    if (this.inheritSettings()) items.push('Configuraciones');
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
      return 'Tenés que seleccionar una cohorte de origen para clonar.';
    }
    return '';
  });

  readonly courseBaseIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (this.creationMode() === 'NEW' && !this.courseBaseId()) {
      return 'Tenés que seleccionar un curso base.';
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
    const start = this.startDate().trim();
    if (start && deadline < start) {
      return 'La fecha límite no puede ser anterior al inicio de la cursada.';
    }
    return '';
  });

  constructor() {
    effect(() => {
      const cloneOrigin = this.cloneOriginCohort();
      if (cloneOrigin) {
        this.creationMode.set('CLONE');
        this.selectOriginCohort(cloneOrigin);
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

    const origName = this.getCohortDisplayName(cohort);

    if (!this.cohortName()) {
      this.cohortName.set(`Copia de ${origName}`);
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

  private isStep0Valid(): boolean {
    if (this.creationMode() === 'CLONE') {
      return Boolean(this.selectedOriginCohortId());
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
    this.currentStep.update(s => Math.min(s + 1, 2));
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
      if (this.startDateError() || this.endDateError()) {
        this.currentStep.set(1);
        return;
      }

      const assigned = this.assignedProfessors();
      const profsList =
        assigned.length > 0
          ? assigned.map(p => ({ professorId: p.id, role: 'PROFESSOR' as const }))
          : undefined;

      this.cloneSubmitted.emit({
        originCohortId: this.selectedOriginCohortId(),
        payload: {
          startDate: this.startDate().trim(),
          endDate: this.endDate().trim(),
          ...(this.cohortName().trim() ? { name: this.cohortName().trim() } : {}),
          inheritSettings: this.inheritSettings(),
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
    const classroomVal = this.classroom().trim() || undefined;
    const startT = this.startTime().trim() || undefined;
    const endT = this.endTime().trim() || undefined;
    const maxStudentsNum = this.maxStudents().trim()
      ? Number(this.maxStudents().trim())
      : undefined;
    const settingsPayload: Record<string, unknown> = {
      modality: this.modality(),
      ...(startT ? { startTime: startT } : {}),
      ...(endT ? { endTime: endT } : {}),
      ...(classroomVal ? { classroom: classroomVal } : {}),
      ...(maxStudentsNum ? { maxStudents: maxStudentsNum } : {}),
      ...(deadline ? { enrollmentDeadline: deadline } : {}),
    };

    this.submitted.emit({
      courseBaseId: this.courseBaseId(),
      startDate: this.startDate().trim(),
      endDate: this.endDate().trim(),
      ...(primaryProfId ? { professorId: primaryProfId } : {}),
      ...(allProfIds ? { professorIds: allProfIds } : {}),
      settings: settingsPayload,
    });
  }
}
