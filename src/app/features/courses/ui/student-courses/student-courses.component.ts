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
  StudentCourseTab,
  filterStudentCourses,
} from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';

const TAB_SUBTITLES: Record<StudentCourseTab, string> = {
  active: 'Tus asignaturas activas en curso de la Tecnicatura Universitaria en Programación.',
  history: 'Materias de cuatrimestres anteriores e historial académico en modo consulta.',
  all: 'Todas las asignaturas registradas en tu plan de la Tecnicatura Universitaria en Programación.',
};

/**
 * Student "Mis Cursos" screen section.
 *
 * Presentational: owns only toolbar UI state (tab, sort, search, grid/list
 * view) and renders the matching course cards (`screen-cursos-alumno`
 * mock). Emits the picked course cohort id and uses the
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
      <div class="toolbar-left">
        <generic-search-field
          class="toolbar-search"
          label="Buscar materia"
          placeholder="Buscar materia..."
          clearLabel="Limpiar búsqueda"
          [(value)]="search"
        />
        <div class="toolbar-sort" role="group" aria-label="Ordenar cursos">
          <generic-select
            [options]="sortOptions"
            [value]="sort()"
            (valueChange)="onSortChange($event)"
          />
        </div>
      </div>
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
        @for (course of visible(); track course.id) {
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
        @for (course of visible(); track course.id) {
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
      display: flex;
      justify-content: center;
      margin-bottom: 1rem;
      box-shadow: inset 0 calc(-1 * var(--border-width)) 0 var(--tpi-border);
    }

    .tabs-nav generic-tabs {
      max-width: 100%;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      margin-bottom: 1.25rem;
      background: var(--tpi-surface);
      border: var(--border-width) solid var(--tpi-border);
      border-radius: var(--radius-card);
    }

    .toolbar-left {
      display: flex;
      flex: 1 1 auto;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      min-width: 0;
    }

    .toolbar-search {
      flex: 1 1 15rem;
      max-width: 20rem;
    }

    .toolbar-sort {
      flex: 0 1 15rem;
    }

    .courses-grid {
      --courses-cols: 4;
      display: grid;
      grid-template-columns: repeat(var(--courses-cols), minmax(0, 1fr));
      gap: 1.25rem;
    }

    @media (width <= 1200px) {
      .courses-grid {
        --courses-cols: 3;
      }
    }

    @media (width <= 900px) {
      .courses-grid {
        --courses-cols: 2;
      }
    }

    @media (width <= 560px) {
      .courses-grid {
        --courses-cols: 1;
      }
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
  readonly sort = signal<StudentCourseSort>('recent');
  readonly search = signal('');
  readonly view = signal<ViewMode>('cards');

  readonly trail = [{ id: 'courses', label: 'Mis Cursos' }];

  readonly sortOptions = [
    { value: 'recent', label: 'Ordenar por último acceso' },
    { value: 'name', label: 'Ordenar por nombre' },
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
    filterStudentCourses(this.courses(), this.tab(), this.sort(), this.search()),
  );

  onTabChange(value: string): void {
    if (value === 'active' || value === 'history' || value === 'all') {
      this.tab.set(value);
    }
  }

  onSortChange(value: string): void {
    if (value === 'recent' || value === 'name') {
      this.sort.set(value);
    }
  }

  goHome(): void {
    void this.router.navigate(['/dashboard']);
  }
}
