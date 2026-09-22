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
import {
  CohortModality,
  CourseBaseResponse,
  CreateCourseCohortRequest,
} from '../../data-access/course-base.models';
import { CourseCohortItem } from '../../data-access/course-cohort.models';

export interface ProfessorOption {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

export const DEFAULT_PROFESSORS: ProfessorOption[] = [
  {
    id: '2db91e4f-a408-4b4f-85ec-a68804984cad',
    name: 'Prof. Casamayor',
    email: 'casamayor@utn.edu.ar',
  },
  { id: '3fa85f64-5717-4562-b3fc-2c963f66afa6', name: 'Prof. Almada', email: 'almada@utn.edu.ar' },
];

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

        <!-- PASO 0: Curso Base y Docentes Asignados -->
        @if (currentStep() === 0) {
          <div class="step-content">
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
                      <div class="dropdown-empty">No se encontraron más profesores.</div>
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
                <div class="summary-item">
                  <span class="summary-key">Curso Base:</span>
                  <span class="summary-val">{{ selectedCourseName() || 'No seleccionado' }}</span>
                </div>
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
              [disabled]="submitting() || courseBases().length === 0"
            >
              {{ submitting() ? 'Creando cohorte...' : 'Confirmar y Crear Cohorte' }}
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
      border-bottom: 1px solid var(--border-subtle, #3a3b3e);
    }

    .modal-form {
      display: grid;
      gap: 1rem;
    }

    .step-content {
      display: grid;
      gap: 1rem;
      min-height: 17rem;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;
    }

    .field-label {
      display: block;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text-primary, #ffffff);
      margin-bottom: 0.35rem;
      font-family: var(--font-arcade), sans-serif;
    }

    .searchable-dropdown-wrapper {
      position: relative;
      display: grid;
      gap: 0.25rem;
    }

    .search-input-box {
      position: relative;
      display: flex;
      align-items: center;
    }

    .arcade-search-input {
      width: 100%;
      height: 2.5rem;
      padding: 0 2rem 0 0.75rem;
      background: var(--bg-surface, #1e1f22);
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: 4px;
      color: var(--text-primary, #ffffff);
      font-size: 0.9rem;
      font-family: inherit;
      outline: none;
      transition: border-color 0.15s ease;
    }

    .arcade-search-input:focus {
      border-color: var(--color-cyan, #00e5ff);
      box-shadow: 0 0 0 1px var(--color-cyan, #00e5ff);
    }

    .dropdown-arrow {
      position: absolute;
      right: 0.75rem;
      background: none;
      border: none;
      padding: 0;
      font-size: 0.7rem;
      color: var(--text-muted, #a0a0a0);
      cursor: pointer;
      user-select: none;
    }

    .dropdown-menu-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 50;
      max-height: 10rem;
      overflow-y: auto;
      background: var(--bg-surface, #1e1f22);
      border: 1px solid var(--color-cyan, #00e5ff);
      border-radius: 4px;
      box-shadow: 0 8px 16px rgba(0, 0, 0, 0.4);
      margin-top: 0.25rem;
    }

    .dropdown-menu-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.6rem 0.75rem;
      cursor: pointer;
      border-bottom: 1px solid var(--border-subtle, #2b2c30);
      transition: background 0.1s ease;
    }

    .dropdown-menu-item:hover,
    .dropdown-menu-item.selected {
      background: rgba(0, 229, 255, 0.12);
    }

    .dropdown-menu-item .item-name {
      font-size: 0.875rem;
      color: var(--text-primary, #ffffff);
    }

    .dropdown-menu-item .item-sub {
      font-size: 0.75rem;
      color: var(--text-muted, #a0a0a0);
    }

    .add-tag {
      font-size: 0.75rem;
      color: var(--color-cyan, #00e5ff);
      font-weight: 600;
    }

    .dropdown-empty {
      padding: 0.75rem;
      font-size: 0.85rem;
      color: var(--text-muted, #a0a0a0);
      text-align: center;
    }

    .professors-section {
      display: grid;
      gap: 0.5rem;
    }

    .section-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .quick-add-btn {
      background: none;
      border: none;
      color: var(--color-cyan, #00e5ff);
      font-size: 0.8rem;
      cursor: pointer;
      font-weight: 600;
      padding: 0;
    }

    .quick-add-btn:hover {
      text-decoration: underline;
    }

    .assigned-chips-container {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      min-height: 2rem;
      align-items: center;
    }

    .no-prof-hint {
      font-size: 0.8rem;
      color: var(--text-muted, #a0a0a0);
      font-style: italic;
    }

    .prof-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: rgba(0, 229, 255, 0.1);
      border: 1px solid var(--color-cyan, #00e5ff);
      border-radius: 4px;
      padding: 0.15rem 0.4rem;
    }

    .chip-remove {
      background: none;
      border: none;
      color: var(--color-cyan, #00e5ff);
      font-size: 0.75rem;
      cursor: pointer;
      padding: 0 0.15rem;
      font-weight: bold;
    }

    .modality-section {
      display: grid;
      gap: 0.35rem;
    }

    .modality-pills {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.5rem;
    }

    .pill-btn {
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: 4px;
      background: var(--bg-surface, #1e1f22);
      color: var(--text-muted, #a0a0a0);
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.15s ease;
      text-align: center;
    }

    .pill-btn.active {
      border-color: var(--color-cyan, #00e5ff);
      background: rgba(0, 229, 255, 0.15);
      color: var(--color-cyan, #00e5ff);
      font-weight: 600;
    }

    .summary-card {
      border: 1px solid var(--border-subtle, #3a3b3e);
      border-radius: 4px;
      padding: 1rem;
      background: var(--bg-surface, #1e1f22);
      display: grid;
      gap: 0.75rem;
    }

    .summary-title {
      margin: 0;
      font-size: 0.95rem;
      color: var(--color-gold, #ffd700);
      font-family: var(--font-arcade), sans-serif;
    }

    .summary-grid {
      display: grid;
      gap: 0.5rem;
    }

    .summary-item {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-size: 0.85rem;
    }

    .summary-key {
      color: var(--text-muted, #a0a0a0);
    }

    .summary-val {
      color: var(--text-primary, #ffffff);
      font-weight: 600;
      text-align: right;
    }

    .error-msg {
      font-size: 0.75rem;
      color: var(--color-red, #ff4444);
      margin-top: 0.2rem;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle, #3a3b3e);
    }

    @media (max-width: 36rem) {
      .grid-2,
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
  readonly courseBases = input<CourseBaseResponse[]>([]);
  readonly professors = input<ProfessorOption[]>(DEFAULT_PROFESSORS);
  readonly initialCourseBaseId = input<string>('');
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly submitted = output<CreateCourseCohortRequest>();
  readonly cancelled = output<void>();

  readonly modalTitle = computed(() => {
    if (this.title()) return this.title();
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
  readonly todayIso = new Date().toISOString().split('T')[0];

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
  readonly courseBaseIdError = computed(() => {
    if (!this.hasSubmitted() && this.currentStep() === 0) return '';
    if (!this.courseBaseId()) return 'Tenés que seleccionar un curso base.';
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
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id);
    const safeId = isUuid ? user.id : '2db91e4f-a408-4b4f-85ec-a68804984cad';
    this.addProfessor({
      id: safeId,
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Mi Usuario',
      email: user.email,
    });
  }

  removeProfessor(profId: string): void {
    this.assignedProfessors.update(list => list.filter(p => p.id !== profId));
  }

  private isStep0Valid(): boolean {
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
    const normalizeId = (id: string): string =>
      id === '1' ? '2db91e4f-a408-4b4f-85ec-a68804984cad' : id;

    const primaryProfId = assigned.length > 0 ? normalizeId(assigned[0].id) : undefined;
    const allProfIds = assigned.length > 0 ? assigned.map(p => normalizeId(p.id)) : undefined;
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
      ...(deadline ? { enrollmentDeadline: deadline } : {}),
      ...(maxStudentsNum ? { maxStudents: maxStudentsNum } : {}),
      ...(classroomVal ? { classroom: classroomVal } : {}),
      ...(startT ? { startTime: startT } : {}),
      ...(endT ? { endTime: endT } : {}),
      modality: this.modality(),
      settings: settingsPayload,
    });
  }
}
