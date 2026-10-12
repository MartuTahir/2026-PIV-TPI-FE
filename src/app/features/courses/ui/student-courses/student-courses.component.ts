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
import { I18nPort, TPipe } from '../../../../core/i18n';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';

const TAB_SUBTITLE_KEYS: Record<StudentCourseTab, string> = {
  active: 'courses.student.subtitleActive',
  history: 'courses.student.subtitleHistory',
  all: 'courses.student.subtitleAll',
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
    TPipe,
  ],
  template: `
    <generic-breadcrumb
      [items]="trail()"
      [showHome]="true"
      [homeLabel]="'courses.student.home' | t"
      [navLabel]="'courses.student.breadcrumbNav' | t"
      (homeClick)="goHome()"
    />

    <div class="page-head">
      <div>
        <generic-title [level]="1">{{ 'courses.student.title' | t }}</generic-title>
        <generic-text [muted]="true">{{ subtitle() }}</generic-text>
      </div>
      <div class="head-tools">
        <generic-button variant="primary" size="sm" routerLink="/challenges">
          {{ 'courses.student.goChallenges' | t }}
        </generic-button>
      </div>
    </div>

    <nav class="tabs-nav" [attr.aria-label]="'courses.student.tabsAria' | t">
      <generic-tabs [tabs]="tabs()" [activeId]="tab()" (activeIdChange)="onTabChange($event)" />
    </nav>

    <div class="toolbar">
      <div class="toolbar-left">
        <generic-search-field
          class="toolbar-search"
          [label]="'courses.student.searchLabel' | t"
          [placeholder]="'courses.student.searchPlaceholder' | t"
          [clearLabel]="'courses.student.clearSearch' | t"
          [(value)]="search"
        />
        <div class="toolbar-sort" role="group" [attr.aria-label]="'courses.student.sortAria' | t">
          <generic-select
            [options]="sortOptions()"
            [value]="sort()"
            (valueChange)="onSortChange($event)"
          />
        </div>
      </div>
      <generic-view-toggle
        [groupLabel]="'courses.student.viewGroup' | t"
        [cardsLabel]="'courses.student.viewCards' | t"
        [cardsTitle]="'courses.student.viewCardsTitle' | t"
        [listLabel]="'courses.student.viewList' | t"
        [listTitle]="'courses.student.viewListTitle' | t"
        [(mode)]="view"
      />
    </div>

    @if (visible().length === 0) {
      <generic-empty-state
        [title]="'courses.student.emptyTitle' | t"
        [description]="'courses.student.emptyDescription' | t"
      />
    } @else if (view() === 'list') {
      <div class="courses-rows" aria-live="polite">
        @for (course of visible(); track course.id) {
          <app-student-course-card
            [course]="course"
            [view]="view()"
            [enterLabel]="enterLabel()"
            (opened)="opened.emit($event)"
            (chatOpened)="chatOpened.emit($event)"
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
            (chatOpened)="chatOpened.emit($event)"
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
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      margin-bottom: 1.75rem;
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
      --courses-cols: 3;
      display: grid;
      grid-template-columns: repeat(var(--courses-cols), minmax(0, 1fr));
      gap: 1.25rem;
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
  private readonly i18n = inject(I18nPort);

  readonly courses = input.required<readonly StudentCourse[]>();
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();

  readonly tab = signal<StudentCourseTab>('active');
  readonly sort = signal<StudentCourseSort>('recent');
  readonly search = signal('');
  readonly view = signal<ViewMode>('cards');

  readonly trail = computed(() => {
    this.i18n.lang();
    return [{ id: 'courses', label: this.i18n.t('courses.student.title') }];
  });

  readonly sortOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'recent', label: this.i18n.t('courses.student.sortRecent') },
      { value: 'name', label: this.i18n.t('courses.student.sortName') },
    ];
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'active', label: this.i18n.t('courses.student.tabActive') },
      { id: 'history', label: this.i18n.t('courses.student.tabHistory') },
      { id: 'all', label: this.i18n.t('courses.student.tabAll') },
    ];
  });

  readonly subtitle = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t(TAB_SUBTITLE_KEYS[this.tab()]);
  });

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
