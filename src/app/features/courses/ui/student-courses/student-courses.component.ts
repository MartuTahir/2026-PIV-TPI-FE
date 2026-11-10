import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import { Router } from '@angular/router';

import {
  GenericCourseCard,
  GenericEmptyState,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTabItem,
  GenericTabs,
  GenericText,
  GenericTitle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { DesktopViewportService } from '../../../../core/services/desktop-viewport.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { courseTermLabel } from '../../data-access/course-term';
import {
  getCourseAccessTimestamps,
  recordCourseAccess,
} from '../../data-access/course-access.util';
import {
  StudentCourse,
  StudentCourseSort,
  StudentCourseStatus,
  StudentCourseTab,
  courseCategoryOf,
  filterStudentCourses,
  hasXpMetrics,
  xpPercent,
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
    VisionColorPipe,
    GenericEmptyState,
    GenericSearchField,
    GenericTabs,
    GenericText,
    GenericTitle,
    GenericSegmented,
    HelpHintComponent,
    GenericCourseCard,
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
        <generic-segmented
          size="sm"
          [label]="'courses.student.statusAria' | t"
          [options]="statusOptions()"
          [value]="status()"
          (valueChange)="onStatusChange($event)"
        />
        <generic-segmented
          size="sm"
          [label]="'courses.list.sortAria' | t"
          [options]="sortOptions()"
          [value]="sort()"
          (valueChange)="onSortChange($event)"
        />
      </div>
      <div class="toolbar-actions">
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
            (opened)="opened.emit($event)"
            (chatOpened)="chatOpened.emit($event)"
            (openRoadmap)="openRoadmap.emit($event)"
          />
        }
      </div>
    } @else {
      <div class="courses-grid" aria-live="polite">
        @for (card of cards(); track card.course.id) {
          <!-- Same card as the home: the course colour, or a kit category fixed by the course id.
               ui-kit#425: level is required, so a course without stats shows level 0 until the
               card accepts null. -->
          <generic-course-card
            [style.--accent-primary-fill]="(card.course.color | visionColor) ?? card.fallbackColor"
            [headingLevel]="2"
            [title]="card.course.name"
            [dates]="periodOf(card.course.startDate, card.course.endDate)"
            [level]="card.course.stats?.level ?? 0"
            [progress]="card.progress"
            [progressLabel]="card.progressLabel"
            [lives]="card.course.stats?.lives ?? null"
            [maxLives]="card.course.stats?.maxLives ?? null"
            [href]="'/courses/' + card.course.id"
            [levelLabel]="'courses.student.card.level' | t"
            [progressAriaLabel]="
              'courses.student.card.progressAria' | t: { course: card.course.name }
            "
            [livesLabel]="'courses.courseCard.lives' | t"
            (opened)="openCard($event, card.course.id)"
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

    .toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }

    /* Kit grid for course cards; every row is as tall as its tallest card, so all match. */
    .courses-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(22rem, 100%), 1fr));
      grid-auto-rows: 1fr;
      gap: var(--space-4);
    }

    /* TODO(ui-kit#425): the grid host stretches the kit's inner card to the row height until the
       card fills its container itself. The level text takes the course colour too (public card
       tokens). */
    .courses-grid generic-course-card {
      --accent-primary-text: var(--accent-primary-fill);

      display: grid;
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
  private readonly desktopViewport = inject(DesktopViewportService);

  readonly courses = input.required<readonly StudentCourse[]>();
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
  /** The student opens a course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  readonly tab = model<StudentCourseTab>('active');
  readonly status = model<StudentCourseStatus>('all');
  readonly sort = model<StudentCourseSort>('recent');
  readonly search = model('');
  readonly view = model<ViewMode>('cards');

  readonly viewOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const options: GenericSegmentedOption[] = [
      { value: 'cards', label: this.i18n.t('courses.list.view.cards') },
      { value: 'list', label: this.i18n.t('courses.list.view.list') },
    ];
    // The 3D view is the harbor, which only opens on a desktop.
    return this.desktopViewport.isDesktop()
      ? [...options, { value: '3d', label: this.i18n.t('courses.list.view.threeD') }]
      : options;
  });

  readonly sortOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'recent', label: this.i18n.t('courses.list.sortRecent') },
      { value: 'name', label: this.i18n.t('courses.list.sortName') },
    ];
  });

  readonly statusOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'all', label: this.i18n.t('courses.student.filterAll') },
      { value: 'pending', label: this.i18n.t('courses.student.filterPending') },
    ];
  });

  onStatusChange(value: string): void {
    if (value === 'all' || value === 'pending') {
      this.status.set(value);
    }
  }

  onSortChange(value: string): void {
    if (value === 'recent' || value === 'name') {
      this.sort.set(value);
    }
  }

  onViewChange(value: string): void {
    if (value === '3d') {
      void this.router.navigate(['/harbor']);
      return;
    }
    if (value === 'cards' || value === 'list') {
      this.view.set(value);
    }
  }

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
      getCourseAccessTimestamps(),
      this.i18n.locale(),
      this.status(),
    ),
  );

  /** What each course card shows, worked out once per change of the list or the language. */
  protected readonly cards = computed(() =>
    this.visible().map(course => {
      const stats = course.stats;
      const metrics = stats && hasXpMetrics(stats) ? stats : null;
      return {
        course,
        fallbackColor: `var(--category-${courseCategoryOf(course.id)})`,
        progress: metrics ? xpPercent(metrics) : 0,
        progressLabel: metrics
          ? this.i18n.t('courses.student.card.progress', {
              percent: xpPercent(metrics),
              xp: Math.max(0, (metrics.levelXp ?? 0) - (metrics.currentXp ?? 0)),
            })
          : '',
      };
    }),
  );

  protected periodOf(startDate: string, endDate: string): string {
    return courseTermLabel(startDate, endDate, this.i18n);
  }

  protected openCard(event: MouseEvent, courseId: string): void {
    if (!this.isPlainClick(event)) {
      // A new tab still counts as a visit, so the "recent" order sees it.
      recordCourseAccess(courseId);
      return;
    }
    event.preventDefault();
    this.opened.emit(courseId);
  }

  /** A plain click stays in the app; a click with a modifier key keeps the browser behaviour. */
  private isPlainClick(event: MouseEvent): boolean {
    return !(
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    );
  }

  onTabChange(value: string): void {
    if (value === 'active' || value === 'history' || value === 'all') {
      this.tab.set(value);
    }
  }
}
