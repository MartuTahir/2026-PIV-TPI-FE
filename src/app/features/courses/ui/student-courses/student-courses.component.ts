import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBreadcrumb,
  GenericButton,
  GenericEmptyState,
  GenericSearchField,
  GenericSelect,
  GenericTabItem,
  GenericTabs,
  GenericText,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import {
  StudentCourse,
  StudentCourseSort,
  StudentCourseStatus,
  StudentCourseTab,
  filterStudentCourses,
} from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';

const TAB_SUBTITLES: Record<StudentCourseTab, string> = {
  active:
    'Tus asignaturas activas en curso de la Tecnicatura Universitaria en Programación (4to Cuatrimestre).',
  history: 'Materias de cuatrimestres anteriores e historial académico en modo consulta.',
  all: 'Todas las asignaturas registradas en tu plan de la Tecnicatura Universitaria en Programación.',
};

/**
 * Student "Mis Cursos" screen section.
 *
 * Presentational: owns only toolbar UI state (tab, pending filter, sort,
 * search, grid/list view) and renders the matching course cards
 * (`screen-cursos-alumno` mock). Emits the picked course code and uses the
 * router solely for breadcrumb navigation; anything else stays in the
 * container.
 */
@Component({
  selector: 'app-student-courses',
  standalone: true,
  imports: [
    RouterLink,
    GenericBreadcrumb,
    GenericButton,
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericTabs,
    GenericText,
    GenericTitle,
    GenericViewToggle,
    StudentCourseCardComponent,
  ],
  template: `
    <generic-breadcrumb
      [items]="trail"
      [showHome]="true"
      homeLabel="Inicio"
      navLabel="Miga de pan"
      (homeClick)="goHome()"
    />

    <div class="page-head">
      <div>
        <generic-title [level]="1">Mis Cursos</generic-title>
        <generic-text [muted]="true">{{ subtitle() }}</generic-text>
      </div>
      <div class="head-tools">
        <generic-button variant="primary" size="sm" routerLink="/challenges">
          Ir a Desafíos
        </generic-button>
      </div>
    </div>

    <nav class="tabs-nav" aria-label="Filtrar por ciclo de cursada">
      <generic-tabs [tabs]="tabs()" [activeId]="tab()" (activeIdChange)="onTabChange($event)" />
    </nav>

    <div class="toolbar">
      <generic-search-field
        label="Buscar materia"
        placeholder="Buscar materia..."
        clearLabel="Limpiar búsqueda"
        size="sm"
        [(value)]="search"
      />
      <generic-select
        label="Filtrar por estado de entrega"
        [options]="statusOptions"
        [value]="status()"
        (valueChange)="onStatusChange($event)"
      />
      <generic-select
        label="Ordenar cursos"
        [options]="sortOptions"
        [value]="sort()"
        (valueChange)="onSortChange($event)"
      />
      <generic-view-toggle
        groupLabel="Modo de visualización"
        cardsLabel="Tarjeta"
        cardsTitle="Vista de Tarjetas con Portada"
        listLabel="Filas"
        listTitle="Vista de Filas Compactas"
        [(mode)]="view"
      />
    </div>

    @if (visible().length === 0) {
      <generic-empty-state
        title="Sin materias"
        description="No se encontraron materias con el criterio ingresado."
      />
    } @else if (view() === 'list') {
      <div class="courses-rows" aria-live="polite">
        @for (course of visible(); track course.code) {
          <app-student-course-card
            [course]="course"
            [view]="view()"
            [enterLabel]="enterLabel()"
            (opened)="opened.emit($event)"
          />
        }
      </div>
    } @else {
      <div class="courses-grid" aria-live="polite">
        @for (course of visible(); track course.code) {
          <app-student-course-card
            [course]="course"
            [view]="view()"
            [enterLabel]="enterLabel()"
            (opened)="opened.emit($event)"
          />
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .page-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      flex-wrap: wrap;
      margin: 1rem 0 1.25rem;
    }

    .head-tools {
      display: flex;
      gap: 0.75rem;
    }

    .tabs-nav {
      margin-bottom: 1rem;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: flex-end;
      margin-bottom: 1.25rem;
    }

    .courses-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
      gap: 1.25rem;
    }

    .courses-rows {
      display: grid;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCoursesComponent {
  private readonly router = inject(Router);

  readonly courses = input.required<readonly StudentCourse[]>();
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();

  readonly tab = signal<StudentCourseTab>('active');
  readonly status = signal<StudentCourseStatus>('all');
  readonly sort = signal<StudentCourseSort>('recent');
  readonly search = signal('');
  readonly view = signal<ViewMode>('cards');

  readonly trail = [{ id: 'courses', label: 'Mis Cursos' }];

  readonly statusOptions = [
    { value: 'all', label: 'Todas las materias' },
    { value: 'pending', label: 'Con desafíos pendientes' },
  ];

  readonly sortOptions = [
    { value: 'recent', label: 'Ordenar por último acceso' },
    { value: 'name', label: 'Ordenar por nombre' },
    { value: 'progress', label: 'Ordenar por progreso' },
  ];

  readonly tabs = computed<GenericTabItem[]>(() => {
    const all = this.courses();
    return [
      { id: 'active', label: 'En curso', count: all.filter(course => course.active).length },
      {
        id: 'history',
        label: 'Historial / Anteriores',
        count: all.filter(course => !course.active).length,
      },
      { id: 'all', label: 'Todas', count: all.length },
    ];
  });

  readonly subtitle = computed<string>(() => TAB_SUBTITLES[this.tab()]);

  readonly visible = computed(() =>
    filterStudentCourses(this.courses(), this.tab(), this.status(), this.sort(), this.search()),
  );

  onTabChange(value: string): void {
    if (value === 'active' || value === 'history' || value === 'all') {
      this.tab.set(value);
    }
  }

  onStatusChange(value: string): void {
    if (value === 'all' || value === 'pending') {
      this.status.set(value);
    }
  }

  onSortChange(value: string): void {
    if (value === 'recent' || value === 'name' || value === 'progress') {
      this.sort.set(value);
    }
  }

  goHome(): void {
    void this.router.navigate(['/dashboard']);
  }
}
