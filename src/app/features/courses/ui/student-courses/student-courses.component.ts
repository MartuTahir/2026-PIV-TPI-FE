import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { Router } from '@angular/router';

import {
  GenericEmptyState,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSwitch,
  GenericTabItem,
  GenericTabs,
  GenericText,
  GenericTitle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { loadOpensAdventure, saveOpensAdventure } from '../../data-access/card-mode-preference';
import { getCourseAccessTimestamps } from '../../data-access/course-access.util';
import {
  StudentCourse,
  StudentCourseSort,
  StudentCourseTab,
  filterStudentCourses,
} from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from '../student-course-card/student-course-card.component';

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
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericSwitch,
    GenericTabs,
    GenericText,
    GenericTitle,
    GenericSegmented,
    HelpHintComponent,
    StudentCourseCardComponent,
    TPipe,
  ],
  template: `
    <div class="page-head">
      <div>
        <div class="title-row">
          <generic-title [level]="1">{{ 'courses.list.title' | t }}</generic-title>
          <app-help-hint [topic]="help.studentCourses" />
        </div>
        <generic-text [muted]="true">{{ 'courses.student.subtitles.' + tab() | t }}</generic-text>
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
          [clearLabel]="'courses.list.searchClear' | t"
          [(value)]="search"
        />
        <div class="toolbar-sort" role="group" [attr.aria-label]="'courses.list.sortAria' | t">
          <generic-select
            [options]="sortOptions()"
            [value]="sort()"
            (valueChange)="onSortChange($event)"
          />
        </div>
      </div>
      <div class="toolbar-actions">
        <generic-switch
          [label]="'courses.student.cardMode.label' | t"
          [hint]="'courses.student.cardMode.hint' | t"
          [checked]="opensAdventure()"
          (checkedChange)="onOpensAdventureChange($event)"
        />
        <generic-segmented
          size="sm"
          [label]="'courses.list.view.group' | t"
          [options]="viewOptions()"
          [value]="view()"
          (valueChange)="onViewChange($event)"
        />
      </div>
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
            [opensAdventure]="opensAdventure()"
            (opened)="opened.emit($event)"
            (chatOpened)="chatOpened.emit($event)"
            (openRoadmap)="openRoadmap.emit($event)"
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
            [opensAdventure]="opensAdventure()"
            (opened)="opened.emit($event)"
            (chatOpened)="chatOpened.emit($event)"
            (openRoadmap)="openRoadmap.emit($event)"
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

    .title-row {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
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

    .toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }

    /* The cards are square: auto-fill keeps empty tracks, so few courses never stretch them. */
    .courses-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
      gap: 1.5rem;
    }

    .courses-rows {
      display: grid;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCoursesComponent {
  protected readonly help = COURSES_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  readonly courses = input.required<readonly StudentCourse[]>();
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
  /** The student opens a course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  readonly tab = signal<StudentCourseTab>('active');
  readonly sort = signal<StudentCourseSort>('recent');
  readonly search = signal('');
  readonly view = signal<ViewMode>('cards');
  readonly opensAdventure = signal(loadOpensAdventure());

  onOpensAdventureChange(value: boolean): void {
    this.opensAdventure.set(value);
    saveOpensAdventure(value);
  }

  readonly viewOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'cards', label: this.i18n.t('courses.list.view.cards') },
      { value: 'list', label: this.i18n.t('courses.list.view.list') },
      { value: '3d', label: this.i18n.t('courses.list.view.threeD') },
    ];
  });

  onViewChange(value: string): void {
    if (value === '3d') {
      void this.router.navigate(['/harbor']);
      return;
    }
    if (value === 'cards' || value === 'list') {
      this.view.set(value);
    }
  }

  readonly sortOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'recent', label: this.i18n.t('courses.list.sortRecent') },
      { value: 'name', label: this.i18n.t('courses.list.sortName') },
    ];
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return (['active', 'history', 'all'] as const).map(id => ({
      id,
      label: this.i18n.t(`courses.student.tabs.${id}`),
    }));
  });

  readonly visible = computed(() =>
    filterStudentCourses(
      this.courses(),
      this.tab(),
      this.sort(),
      this.search(),
      getCourseAccessTimestamps(),
      this.i18n.locale(),
    ),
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
}
