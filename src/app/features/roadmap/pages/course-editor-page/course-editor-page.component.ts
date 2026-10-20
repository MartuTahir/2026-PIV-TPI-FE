import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericSkeleton,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { injectCourseName } from '../../data-access/course-name';
import {
  type CourseMentor,
  CourseMentorService,
  DEFAULT_COURSE_MENTOR,
} from '../../data-access/mentor/course-mentor.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapCourseStatusComponent } from '../../embeds/course-status/roadmap-course-status.component';
import { MentorEditorComponent } from '../../ui/mentor-editor/mentor-editor.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/** Tabs of the course editor (T-69.2). */
type EditorTab = 'nodes' | 'guide';

/** Value of `?tab=` that opens the guide tab. */
const GUIDE_TAB_PARAM = 'guia';

/**
 * Map of a course roadmap for the teacher (`teacher/course/:id/map`). The nodes of each unit are
 * edited inside its section, in the course content of Courses; this page draws the whole roadmap
 * as a tree and is reached from there («Ver mapa»). It opens the course and syncs it with Courses
 * like the course content does (`RoadmapCourseStatusComponent`), and leads back to the course.
 */
@Component({
  selector: 'app-course-editor-page',
  standalone: true,
  imports: [
    BackLinkComponent,
    GenericTitle,
    RouterLink,
    RouterOutlet,
    RoadmapCourseStatusComponent,
    MentorEditorComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericSkeleton,
    GenericTabs,
    TPipe,
  ],
  templateUrl: './course-editor-page.component.html',
  styleUrl: './course-editor-page.component.css',
})
export class CourseEditorPageComponent {
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);

  /** Course of the route; reading it as a signal keeps the page right if only `:id` changes. */
  readonly courseCohortId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  /** Name of the course from Courses: the roadmap itself only knows the course id. */
  readonly courseName = injectCourseName(this.courseCohortId);

  readonly counts = computed(() => {
    const sections = this.store.sections();
    return {
      sections: sections.length,
      nodes: sections.reduce((n, s) => n + s.activities.length, 0),
      prerequisites: this.store.connections().length,
    };
  });

  private readonly mentors = inject(CourseMentorService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);

  private readonly router = inject(Router);

  /** Tab of the page: the nodes map (default, as «Ver mapa» always opened) or the guide (T-69.2). */
  readonly activeTab = toSignal(
    this.route.queryParamMap.pipe(
      map((params): EditorTab => (params.get('tab') === GUIDE_TAB_PARAM ? 'guide' : 'nodes')),
    ),
    { initialValue: 'nodes' satisfies EditorTab },
  );

  readonly tabs = computed(() => [
    { id: 'nodes', label: this.i18n.t('courseEditor.tabNodes') },
    { id: 'guide', label: this.i18n.t('courseEditor.tabGuide') },
  ]);

  /**
   * Opens a tab. The guide's is kept in the address (`?tab=guia`), so a reload or a shared link
   * lands on it; the nodes one is the plain address.
   * @param id tab to open
   */
  selectTab(id: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: id === 'guide' ? GUIDE_TAB_PARAM : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** The guide is only asked for once its tab is opened. */
  private readonly guideOpened = computed(() => this.activeTab() === 'guide');

  /** The course's guide (T-69.2): name and look its teacher chose. */
  readonly mentorResource = rxResource({
    params: () => (this.guideOpened() && this.courseCohortId()) || undefined,
    stream: ({ params }) => this.mentors.fetch(params),
  });

  /** What the course has saved; Hernán's defaults if it cannot be read. */
  readonly mentor = computed<CourseMentor | null>(() => {
    if (this.mentorResource.isLoading()) return null;
    return this.mentorResource.hasValue() ? this.mentorResource.value() : DEFAULT_COURSE_MENTOR;
  });

  readonly mentorSaving = signal(false);
  readonly mentorError = signal('');

  /**
   * Saves the guide. Only the course's owner professor, ADMIN or GESTOR can: anyone else gets a
   * message instead of a silent failure.
   * @param mentor name and look to save
   */
  saveMentor(mentor: CourseMentor): void {
    const id = this.courseCohortId();
    if (!id || this.mentorSaving()) return;
    this.mentorSaving.set(true);
    this.mentorError.set('');
    this.mentors.save(id, mentor).subscribe({
      next: saved => {
        this.mentorResource.set(saved);
        this.mentorSaving.set(false);
        this.toast.success(this.i18n.t('mentorEditor.saved'));
      },
      error: (error: unknown) => {
        this.mentorSaving.set(false);
        const forbidden = error instanceof HttpErrorResponse && error.status === 403;
        this.mentorError.set(
          this.i18n.t(forbidden ? 'mentorEditor.errorForbidden' : 'mentorEditor.errorSave'),
        );
      },
    });
  }

  /** Course content in Courses, where the nodes of each unit are edited and the map is opened from. */
  courseLink(): string[] {
    return ['/courses', this.courseCohortId(), 'general'];
  }
}
